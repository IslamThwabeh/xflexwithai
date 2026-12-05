import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeSnapshot, serviceState } from "./analyze.mjs";
import {
  projections,
  ROW_CAP,
  assertProjectionShape,
  sanitizeAdministrativeEvidence,
} from "./projections.mjs";

const NOW = "2026-12-04T12:00:00.000Z",
  BEFORE = "2026-12-04T11:00:00.000Z",
  DAY = 86_400_000;
const at = value => new Date(Date.parse(NOW) + value * DAY).toISOString();
const service = (patch = {}) => ({
  id: 1,
  userId: 42,
  isActive: 1,
  isPaused: 0,
  isPendingActivation: 0,
  pendingDurationDays: null,
  startDate: at(-20),
  endDate: at(10),
  studentActivatedAt: at(-20),
  maxActivationDate: null,
  pausedAt: null,
  pausedRemainingDays: null,
  frozenUntil: null,
  activationReason: "requirements_completed",
  activationProcessedAt: at(-20),
  ...patch,
});
function snapshot(capturedAt = NOW) {
  const tables = Object.fromEntries(projections.map(p => [p.name, []]));
  tables.users = [{ id: 42, name: "Synthetic account", isStaff: 0 }];
  tables.packages = [
    {
      id: 2,
      packageType: "standard",
      includesLexai: 1,
      includesRecommendations: 0,
    },
  ];
  tables.migrations = [
    { id: 150, name: "150_standard_package_entitlement_operations.sql" },
  ];
  return {
    formatVersion: 1,
    capturedAt,
    source: {
      databaseId: "synthetic-only",
      operationsRequiredSince: "2026-12-03T00:00:00Z",
    },
    tables,
  };
}
const review = (s, previous = null) =>
  analyzeSnapshot(s, previous, { now: new Date(NOW) });
const codes = r => r.findings.map(f => f.code);
function operation(before, after, patch = {}) {
  return {
    keyId: 7,
    userId: 42,
    packageId: 2,
    kind: "renewal",
    entitlementDays: 30,
    status: "applied",
    claimedAt: NOW,
    appliedAt: NOW,
    resultJson: JSON.stringify({
      services: [{ table: "lexaiSubscriptions", before, after }],
    }),
    ...patch,
  };
}
function addKey(s, patch = {}) {
  s.tables.keys = [
    {
      id: 7,
      userId: 42,
      packageId: 2,
      activatedAt: NOW,
      isActive: 1,
      entitlementDays: 30,
      ...patch,
    },
  ];
  s.tables.lexai = [service()];
}

test("clean first baseline is scoped and explicitly lacks historical comparison", () => {
  const s = snapshot();
  s.tables.lexai = [service()];
  const r = review(s);
  assert.equal(r.status, "no_discrepancies_detected");
  assert.match(r.coverage.join(" "), /First baseline/);
  assert.equal(r.watch.length, 0);
});
test('a deployed, documented free approval is not mistaken for a missing cash receipt',()=>{
 const s=snapshot();s.tables.migrations.push({id:151,name:'151_order_settlements.sql'});
 s.tables.orders=[{id:8,userId:42,status:'completed',completedAt:BEFORE,createdAt:BEFORE,updatedAt:BEFORE}];
 s.tables.orderItems=[{id:1,orderId:8,itemType:'package',packageId:2}];
 s.tables.keys=[{id:7,userId:42,packageId:2,orderId:8,isActive:1,activatedAt:null,expiresAt:at(30)}];
 s.tables.settlements=[{orderId:8,userId:42,kind:'complimentary',quotedIlsMinor:35000,receivedIlsMinor:0,waivedIlsMinor:35000,reason:'Approved gift'}];
 assert.ok(!codes(review(s)).includes('recent_order_confirmation_gap'));
 s.tables.paymentConfirmations=[{id:1,orderId:8}];assert.ok(codes(review(s)).includes('complimentary_cash_conflict'));
});
test("frozen and pending placeholders are not counted as expired access", () => {
  const s = snapshot();
  s.tables.lexai = [
    service({
      endDate: at(-1),
      isPaused: 1,
      pausedAt: at(-3),
      pausedRemainingDays: 2,
    }),
  ];
  s.tables.recommendations = [
    service({
      id: 2,
      endDate: at(-1),
      startDate: at(-31),
      isPendingActivation: 1,
      maxActivationDate: at(2),
      pendingDurationDays: 30,
    }),
  ];
  assert.equal(serviceState(s.tables.lexai[0], Date.parse(NOW)), "frozen");
  assert.equal(
    serviceState(s.tables.recommendations[0], Date.parse(NOW)),
    "pending"
  );
  assert.deepEqual(codes(review(s)), []);
});
test("inactive frozen anomaly is historical review, never active revival", () => {
  const s = snapshot();
  s.tables.lexai = [service({ isActive: 0, isPaused: 1, endDate: at(-21) })];
  const r = review(s);
  assert.equal(r.highPriority, 0);
  assert.equal(r.reviewRequired, 1);
  assert.equal(serviceState(s.tables.lexai[0], Date.parse(NOW)), "inactive");
});
test("matching documented cancellation explains only that inactive historical service", () => {
  const s = snapshot();
  s.tables.recommendations = [
    service({ isActive: 0, isPaused: 1, endDate: at(-21) }),
  ];
  s.tables.adminActions = [
    {
      id: 80,
      userId: 42,
      action: "timed_services_cancelled",
      details: '{"recSubId":1,"learningAccessPreserved":true}',
    },
  ];
  let r = review(s);
  assert.equal(r.reviewRequired, 0);
  assert.ok(codes(r).includes("documented_inactive_historical_window"));
  s.tables.adminActions[0].userId = 43;
  assert.equal(review(s).reviewRequired, 1);
});
test("two expired active flags do not count as duplicate current balances", () => {
  const s = snapshot();
  s.tables.lexai = [
    service({ endDate: at(-1) }),
    service({ id: 2, endDate: at(-1) }),
  ];
  assert.deepEqual(codes(review(s)), []);
  s.tables.lexai.forEach(r => (r.endDate = at(1)));
  assert.ok(codes(review(s)).includes("multiple_current_balances"));
});
test("used key deadline is not a service expiry; expired unused paid key needs review", () => {
  const s = snapshot();
  addKey(s, {
    activatedAt: "2026-12-02T00:00:00Z",
    expiresAt: at(-1),
    orderId: 8,
  });
  s.tables.paymentConfirmations = [{ id: 1, orderId: 8 }];
  assert.deepEqual(codes(review(s)), []);
  s.tables.keys[0].activatedAt = null;
  assert.ok(codes(review(s)).includes("expired_unused_paid_key"));
});
test("post-release redeemed key requires durable evidence", () => {
  const s = snapshot();
  addKey(s);
  assert.ok(codes(review(s)).includes("new_redemption_without_operation"));
});
test("settling window distinguishes in-flight from stuck operations", () => {
  const s = snapshot();
  addKey(s);
  s.tables.operations = [operation(null, {}, { status: "pending" })];
  assert.deepEqual(codes(review(s)), []);
  s.tables.operations[0].claimedAt = BEFORE;
  assert.ok(codes(review(s)).includes("stuck_operation"));
});
test("independent receipt arithmetic catches double-counted or lost running time", () => {
  const s = snapshot();
  addKey(s);
  const before = service(),
    after = { endDate: at(40) };
  s.tables.operations = [operation(before, after)];
  assert.deepEqual(codes(review(s)), []);
  s.tables.operations[0] = operation(before, { endDate: at(70) });
  assert.ok(codes(review(s)).includes("receipt_active_math"));
});
test("pending renewal must add exactly once to explicit saved balance", () => {
  const s = snapshot();
  addKey(s);
  const before = service({
    isPendingActivation: 1,
    pendingDurationDays: 15,
    maxActivationDate: at(2),
  });
  s.tables.operations = [
    operation(before, { pendingDurationDays: 45, endDate: at(25) }),
  ];
  assert.deepEqual(codes(review(s)), []);
  s.tables.operations[0] = operation(before, { pendingDurationDays: 30 });
  assert.ok(codes(review(s)).includes("receipt_pending_math"));
});
test("frozen renewal preserves the freeze and saved days", () => {
  const s = snapshot();
  addKey(s);
  const before = service({
    isPaused: 1,
    pausedRemainingDays: 5,
    pausedAt: at(-5),
  });
  s.tables.operations = [
    operation(before, {
      isPaused: 1,
      pausedRemainingDays: 35,
      endDate: at(30),
    }),
  ];
  assert.deepEqual(codes(review(s)), []);
  s.tables.operations[0] = operation(before, {
    isPaused: 0,
    pausedRemainingDays: 35,
  });
  assert.ok(codes(review(s)).includes("receipt_freeze_balance"));
});
test("malformed completion evidence fails closed without crashing", () => {
  const s = snapshot();
  addKey(s);
  s.tables.operations = [
    operation(null, {}, { resultJson: '{"services":{}}' }),
  ];
  assert.ok(codes(review(s)).includes("missing_applied_evidence"));
});
test("receipt reconciles actual before/after; unrelated receipt cannot bless changed expiry", () => {
  const previous = snapshot(BEFORE);
  previous.tables.lexai = [service()];
  const s = snapshot();
  addKey(s);
  s.tables.lexai = [service({ endDate: at(40) })];
  s.tables.operations = [
    operation(previous.tables.lexai[0], { endDate: at(40) }),
  ];
  let r = review(s, previous);
  assert.equal(r.changes[0].explanation.kind, "operation_receipts");
  assert.ok(!codes(r).includes("unexplained_subscription_change"));
  s.tables.lexai[0].endDate = at(50);
  assert.ok(
    codes(review(s, previous)).includes("unexplained_subscription_change")
  );
});
test("exact admin audit requires account, subscription and correct service family", () => {
  const previous = snapshot(BEFORE);
  previous.tables.lexai = [service()];
  const s = snapshot();
  s.tables.lexai = [service({ endDate: at(11) })];
  s.tables.adminActions = [
    {
      id: 1,
      userId: 42,
      action: "owner_authorized_lexai_correction",
      details: JSON.stringify({
        subscriptionId: 1,
        before: { endDate: at(10) },
        after: { endDate: at(11) },
      }),
    },
  ];
  assert.ok(
    !codes(review(s, previous)).includes("unexplained_subscription_change")
  );
  s.tables.adminActions[0].action = "recommendation_subscription_correction";
  assert.ok(
    codes(review(s, previous)).includes("unexplained_subscription_change")
  );
});
test("time passing and equivalent UTC representations are not subscription rewrites", () => {
  const previous = snapshot(BEFORE);
  previous.tables.lexai = [service({ endDate: "2026-12-04 11:30:00" })];
  const s = snapshot();
  s.tables.lexai = [service({ endDate: "2026-12-04T11:30:00.000Z" })];
  assert.equal(review(s, previous).changes.length, 0);
  assert.deepEqual(codes(review(s, previous)), []);
});
test("stale data, database mismatch and nonchronological comparisons cannot produce assurance", () => {
  const s = snapshot(BEFORE);
  assert.ok(codes(review(s)).includes("stale_snapshot"));
  const previous = snapshot(BEFORE),
    current = snapshot();
  previous.source.databaseId = "another";
  assert.throws(() => review(current, previous), /different databases/);
  assert.throws(() => review(current, current), /newer/);
});
test("removed service and operation evidence are detected", () => {
  const previous = snapshot(BEFORE);
  previous.tables.lexai = [service()];
  previous.tables.operations = [operation(null, {})];
  const c = codes(review(snapshot(), previous));
  assert.ok(c.includes("subscription_record_removed"));
  assert.ok(c.includes("operation_evidence_removed"));
});
test("truncation, duplicate identities and missing migration are rejected", () => {
  const s = snapshot();
  s.tables.users = Array.from({ length: ROW_CAP + 1 }, (_, id) => ({ id }));
  assert.throws(() => assertProjectionShape(s), /row cap/);
  s.tables.users = [{ id: 1 }, { id: 1 }];
  assert.throws(() => assertProjectionShape(s), /duplicated/);
  s.tables.users = [];
  s.tables.migrations = [];
  assert.throws(() => assertProjectionShape(s), /migration/);
});
test("arbitrary audit prose, key codes and payment fields are excluded from saved evidence", () => {
  const s = snapshot();
  s.tables.adminActions = [
    {
      id: 1,
      details: JSON.stringify({
        subscriptionId: 1,
        keyCode: "synthetic-secret",
        reason: "private prose",
        before: { endDate: at(1), email: "private@example.invalid" },
        after: { endDate: at(2) },
      }),
    },
  ];
  s.tables.operations = [
    operation(
      {
        id: 1,
        userId: 42,
        startDate: at(-20),
        paymentReference: "private-ref",
      },
      { endDate: at(40) }
    ),
  ];
  const cleaned = JSON.stringify(sanitizeAdministrativeEvidence(s));
  assert.ok(!cleaned.includes("synthetic-secret"));
  assert.ok(!cleaned.includes("private prose"));
  assert.ok(!cleaned.includes("private-ref"));
  assert.ok(!cleaned.includes("private@example"));
});
