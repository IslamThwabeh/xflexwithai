import { assertProjectionShape } from "./projections.mjs";
import { parseStoredUtcTimestamp } from "../../shared/utcTimestamp.ts";
const time = value =>
  typeof value === "string" ? parseStoredUtcTimestamp(value) : NaN;
const DAY = 86_400_000;
const fields = [
  "startDate",
  "endDate",
  "isActive",
  "isPaused",
  "isPendingActivation",
  "pendingDurationDays",
  "studentActivatedAt",
  "maxActivationDate",
  "pausedAt",
  "pausedRemainingDays",
  "frozenUntil",
  "activationReason",
  "activationProcessedAt",
];
const dateFields = new Set([
  "startDate",
  "endDate",
  "studentActivatedAt",
  "maxActivationDate",
  "pausedAt",
  "frozenUntil",
  "activationProcessedAt",
]);
const truth = value => value === true || value === 1;
const json = value => {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};
const near = (a, b) =>
  Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1;
const valueAt = (row, field) =>
  dateFields.has(field) && row?.[field]
    ? time(row[field])
    : (row?.[field] ?? null);
const same = (a, b, columns = fields) =>
  columns.every(field => Object.is(valueAt(a, field), valueAt(b, field)));
const index = (rows, key = "id") => new Map(rows.map(row => [row[key], row]));
export function serviceState(row, asOf) {
  if (!truth(row.isActive)) return "inactive";
  if (truth(row.isPaused)) return "frozen";
  if (truth(row.isPendingActivation)) return "pending";
  const end = time(row.endDate);
  return Number.isFinite(end) ? (end > asOf ? "active" : "expired") : "invalid";
}
function receiptExplanation(table, before, after, operations) {
  let state = before ? { ...before } : null;
  const candidates = operations.flatMap(op => {
    const body = json(op.resultJson);
    return (Array.isArray(body?.services) ? body.services : [])
      .filter(s => s.table === table && s.after)
      .map(s => ({ op, step: s }));
  });
  const used = [];
  while (candidates.length) {
    const at = candidates.findIndex(({ step }) =>
      step.before === null
        ? state === null
        : state && step.before.id === state.id && same(step.before, state)
    );
    if (at < 0) break;
    const [{ op, step }] = candidates.splice(at, 1);
    state = {
      ...(state ?? {}),
      ...step.after,
      id: after.id,
      userId: after.userId,
    };
    used.push(op.keyId);
    if (same(state, after)) return { kind: "operation_receipts", keyIds: used };
  }
  return null;
}
function manualExplanation(table, before, after, actions) {
  for (const action of actions) {
    const detail = json(action.details);
    const scope = String(
      detail?.table ?? detail?.service ?? action.action
    ).toLowerCase();
    if (
      table === "lexaiSubscriptions"
        ? !scope.includes("lexai")
        : !scope.includes("recommendation")
    )
      continue;
    if (detail?.subscriptionId !== after.id || !detail.before || !detail.after)
      continue;
    if (
      !Object.keys(detail.before).every(
        field =>
          !fields.includes(field) ||
          Object.is(valueAt(detail.before, field), valueAt(before, field))
      )
    )
      continue;
    if (same({ ...before, ...detail.after }, after))
      return { kind: "exact_administrative_before_after", auditId: action.id };
  }
  return null;
}
export function analyzeSnapshot(
  snapshot,
  previous = null,
  { now = new Date(), freshnessMinutes = 30, settlementMinutes = 15 } = {}
) {
  assertProjectionShape(snapshot);
  if (previous) assertProjectionShape(previous);
  const at = time(snapshot.capturedAt),
    nowAt = now instanceof Date ? now.getTime() : time(now);
  if (!Number.isFinite(at) || !Number.isFinite(nowAt))
    throw Error("Invalid snapshot timestamp");
  if (previous && snapshot.source.databaseId !== previous.source.databaseId)
    throw Error("Refusing to compare different databases");
  if (previous && time(previous.capturedAt) >= at)
    throw Error(
      "The comparison snapshot must be newer than the previous snapshot"
    );
  const tables = snapshot.tables,
    users = index(tables.users),
    packages = index(tables.packages),
    keys = index(tables.keys),
    orders = index(tables.orders),
    operations = index(tables.operations, "keyId");
  const findings = [],
    coverage = [],
    changes = [],
    watch = [];
  const add = (severity, code, scope, id, message, extra = {}) =>
    findings.push({ severity, code, scope, id, message, ...extra });
  const ageMinutes = (nowAt - at) / 60_000;
  if (ageMinutes > freshnessMinutes)
    add(
      "high",
      "stale_snapshot",
      "snapshot",
      null,
      "This snapshot cannot establish the current account state.",
      { ageMinutes: Math.round(ageMinutes) }
    );
  if (ageMinutes < -1)
    add(
      "high",
      "future_snapshot_clock",
      "snapshot",
      null,
      "The snapshot clock is ahead of the review clock."
    );
  if (!previous)
    coverage.push(
      "First baseline: historical changes cannot be confirmed by a prior snapshot comparison."
    );
  const grace = settlementMinutes * 60_000;
  const allServices = [
    ...tables.lexai.map(row => ({
      service: "lexai",
      table: "lexaiSubscriptions",
      row,
    })),
    ...tables.recommendations.map(row => ({
      service: "recommendations",
      table: "recommendationSubscriptions",
      row,
    })),
  ];
  const groups = new Map();
  for (const { service, row } of allServices) {
    const user = users.get(row.userId),
      state = serviceState(row, at);
    if (!user) {
      add(
        state === "active" || state === "pending" || state === "frozen"
          ? "high"
          : "info",
        "missing_account",
        service,
        row.id,
        "The subscription account reference is missing.",
        { userId: row.userId }
      );
      continue;
    }
    for (const field of ["startDate", "endDate"])
      if (!Number.isFinite(time(row[field] ?? "")))
        add(
          "high",
          "invalid_service_date",
          service,
          row.id,
          `Invalid ${field}.`,
          { userId: row.userId }
        );
    if (
      Number.isFinite(time(row.endDate)) &&
      time(row.endDate) < time(row.startDate)
    ) {
      const cancellation =
        state === "inactive" &&
        tables.adminActions.find(
          a =>
            a.userId === row.userId &&
            a.action === "timed_services_cancelled" &&
            json(a.details)?.[service === "lexai" ? "lexSubId" : "recSubId"] ===
              row.id
        );
      if (cancellation)
        add(
          "info",
          "documented_inactive_historical_window",
          service,
          row.id,
          "The historical window is reversed on an inactive record with a matching cancellation audit; preserve the cancellation and learning access.",
          { userId: row.userId, auditId: cancellation.id }
        );
      else
        add(
          state === "inactive" ? "review" : "high",
          "negative_service_window",
          service,
          row.id,
          state === "inactive"
            ? "An inactive historical record has expiry before its saved start; retain it for an evidence-based decision, without reviving it."
            : "Expiry precedes the saved start.",
          { userId: row.userId }
        );
    }
    if (
      truth(row.isPendingActivation) &&
      row.pendingDurationDays !== null &&
      row.pendingDurationDays !== undefined &&
      (!Number.isInteger(row.pendingDurationDays) ||
        row.pendingDurationDays < 1)
    )
      add(
        "high",
        "invalid_pending_balance",
        service,
        row.id,
        "The explicit pending balance is invalid.",
        { userId: row.userId }
      );
    if (state === "pending") {
      if (
        !row.maxActivationDate ||
        !Number.isFinite(time(row.maxActivationDate))
      )
        add(
          "review",
          "missing_pending_deadline",
          service,
          row.id,
          "The pending service has no usable protection deadline.",
          { userId: row.userId }
        );
      else if (time(row.maxActivationDate) < at - grace)
        add(
          "review",
          "overdue_pending_activation",
          service,
          row.id,
          "The protection deadline passed; check delayed processing or an intentional hold.",
          { userId: row.userId }
        );
      if (row.pendingDurationDays === null)
        coverage.push(
          `Legacy pending duration is inferred, not explicit: ${service} #${row.id}.`
        );
    }
    if (state === "frozen") {
      if (truth(row.isPendingActivation))
        add(
          "review",
          "pending_and_frozen",
          service,
          row.id,
          "A legacy pending/frozen combination needs a documented decision.",
          { userId: row.userId }
        );
      const saved = row.pausedRemainingDays,
        exact = row.pausedAt ? time(row.endDate) - time(row.pausedAt) : NaN;
      if (
        !(Number.isInteger(saved) && saved >= 0) &&
        !(Number.isFinite(exact) && exact >= 0)
      )
        add(
          "review",
          "unknown_frozen_balance",
          service,
          row.id,
          "Neither an exact nor a documented saved freeze balance is usable.",
          { userId: row.userId }
        );
      if (row.frozenUntil && time(row.frozenUntil) < at - grace)
        add(
          "review",
          "overdue_freeze_resume",
          service,
          row.id,
          "The selected freeze deadline passed; verify the resume decision.",
          { userId: row.userId }
        );
    }
    if (state === "inactive" && truth(row.isPaused))
      coverage.push(
        `Inactive frozen metadata stays inactive: ${service} #${row.id}.`
      );
    if (["active", "pending", "frozen"].includes(state)) {
      const groupKey = service + ":" + row.userId;
      groups.set(groupKey, [...(groups.get(groupKey) ?? []), row.id]);
    }
    if (
      !truth(user.isStaff) &&
      state === "active" &&
      time(row.endDate) <= at + 7 * DAY
    )
      watch.push({
        service,
        subscriptionId: row.id,
        userId: row.userId,
        name: user.name,
        endDate: row.endDate,
        hoursRemaining: Math.max(0, (time(row.endDate) - at) / 3_600_000),
      });
  }
  for (const [group, ids] of groups)
    if (ids.length > 1) {
      const [service, userId] = group.split(":");
      add(
        "review",
        "multiple_current_balances",
        service,
        ids.join(","),
        "More than one current balance exists; do not automatically merge or remove time.",
        { userId: Number(userId) }
      );
    }
  for (const row of tables.ownership)
    if (!users.has(row.userId) || !packages.has(row.packageId))
      add(
        "review",
        "ownership_reference_gap",
        "ownership",
        row.id,
        "Ownership references a missing account or package.",
        { userId: row.userId }
      );
  const cutover = time(snapshot.source.operationsRequiredSince ?? "");
  const settlements = snapshot.tables.settlements ?? [];
  if (
    snapshot.tables.settlements &&
    !tables.migrations.some(m => m.name === "151_order_settlements.sql")
  )
    add(
      "review",
      "settlement_schema_not_registered",
      "snapshot",
      null,
      "Settlement schema exists without its completed migration ledger; review rollout state."
    );
  for (const settlement of settlements) {
    if (
      !orders.has(settlement.orderId) ||
      !users.has(settlement.userId) ||
      !settlement.reason?.trim() ||
      settlement.receivedIlsMinor + settlement.waivedIlsMinor !==
        settlement.quotedIlsMinor ||
      settlement.receivedIlsMinor < 0
    )
      add(
        "high",
        "invalid_settlement_evidence",
        "orders",
        settlement.orderId,
        "Approval identity, amount or reason does not reconcile."
      );
    if (
      settlement.kind === "complimentary" &&
      (settlement.receivedIlsMinor !== 0 ||
        tables.paymentConfirmations.some(p => p.orderId === settlement.orderId))
    )
      add(
        "high",
        "complimentary_cash_conflict",
        "orders",
        settlement.orderId,
        "A complimentary authorization conflicts with recorded cash evidence."
      );
  }
  for (const key of tables.keys) {
    if (!key.packageId || packages.get(key.packageId)?.packageType === "live")
      continue;
    if (
      truth(key.isUpgrade) &&
      truth(key.isRenewal) &&
      truth(key.isActive) &&
      !key.activatedAt
    )
      add(
        "review",
        "contradictory_key_kind",
        "keys",
        key.id,
        "An unused key is classified as both upgrade and renewal.",
        { userId: key.userId }
      );
    if (
      key.activatedAt &&
      Number.isFinite(cutover) &&
      time(key.activatedAt) >= cutover &&
      !operations.has(key.id)
    )
      add(
        "high",
        "new_redemption_without_operation",
        "keys",
        key.id,
        "A post-release standard redemption has no durable operation.",
        { userId: key.userId }
      );
    if (
      !key.activatedAt &&
      truth(key.isActive) &&
      key.expiresAt &&
      !Number.isFinite(time(key.expiresAt))
    )
      add(
        "review",
        "invalid_key_redemption_deadline",
        "keys",
        key.id,
        "The unused key redemption deadline is invalid.",
        { userId: key.userId }
      );
    // Used-key redemption expiry is NOT a service expiry.
    if (
      !key.activatedAt &&
      truth(key.isActive) &&
      key.expiresAt &&
      time(key.expiresAt) < at &&
      key.orderId &&
      tables.paymentConfirmations.some(p => p.orderId === key.orderId)
    )
      add(
        "review",
        "expired_unused_paid_key",
        "keys",
        key.id,
        "A recorded paid order has an unused expired key. Review its authorization; do not discard the paid entitlement automatically.",
        { userId: key.userId, orderId: key.orderId }
      );
  }
  for (const op of tables.operations) {
    const key = keys.get(op.keyId),
      pkg = packages.get(op.packageId);
    if (!key || !pkg || !users.has(op.userId)) {
      add(
        "high",
        "operation_reference_gap",
        "operations",
        op.keyId,
        "The durable operation is missing an account, package or key reference.",
        { userId: op.userId }
      );
      continue;
    }
    if (
      key.packageId !== op.packageId ||
      (key.userId != null && key.userId !== op.userId) ||
      !key.activatedAt ||
      !Number.isInteger(op.entitlementDays) ||
      op.entitlementDays < 1 ||
      (Number.isInteger(key.entitlementDays) &&
        key.entitlementDays > 0 &&
        key.entitlementDays !== op.entitlementDays)
    )
      add(
        "high",
        "operation_identity_mismatch",
        "operations",
        op.keyId,
        "The operation and redeemed key do not agree.",
        { userId: op.userId }
      );
    if (
      key.activationPolicy === "order_required" &&
      (!orders.has(key.orderId) ||
        !["paid", "completed"].includes(orders.get(key.orderId)?.status))
    )
      add(
        "high",
        "operation_order_not_approved",
        "operations",
        op.keyId,
        "The operation key does not have the required approved order.",
        { userId: op.userId }
      );
    if (op.status === "pending") {
      if (time(op.claimedAt) < at - grace)
        add(
          "review",
          "stuck_operation",
          "operations",
          op.keyId,
          "A saved redemption is still awaiting complete fulfillment.",
          { userId: op.userId }
        );
      else
        coverage.push(
          `Operation #${op.keyId} is in flight within the ${settlementMinutes}-minute settling window.`
        );
      continue;
    }
    if (
      op.status !== "applied" ||
      !Number.isFinite(time(op.appliedAt)) ||
      !Array.isArray(json(op.resultJson)?.services)
    ) {
      add(
        "high",
        "missing_applied_evidence",
        "operations",
        op.keyId,
        "The applied operation lacks readable completion evidence.",
        { userId: op.userId }
      );
      continue;
    }
    for (const step of json(op.resultJson).services) {
      if (
        !["lexaiSubscriptions", "recommendationSubscriptions"].includes(
          step.table
        ) ||
        !step.after ||
        (step.before && step.before.userId !== op.userId)
      ) {
        add(
          "high",
          "invalid_receipt_service",
          "operations",
          op.keyId,
          "The completion evidence has an unknown or mismatched service shape."
        );
        continue;
      }
      const before = step.before,
        after = { ...(before ?? {}), ...step.after };
      const history =
        step.table === "lexaiSubscriptions"
          ? tables.lexai
          : tables.recommendations;
      if (!history.some(row => row.userId === op.userId))
        add(
          "high",
          "applied_service_missing",
          "operations",
          op.keyId,
          "A receipt records an applied service but the account has no record of that service.",
          { userId: op.userId }
        );
      if (truth(after.isPendingActivation)) {
        if (
          !Number.isInteger(after.pendingDurationDays) ||
          after.pendingDurationDays < op.entitlementDays
        )
          add(
            "high",
            "receipt_pending_time_shortfall",
            "operations",
            op.keyId,
            "The explicit pending balance is smaller than the newly paid time.",
            { userId: op.userId }
          );
        if (
          before?.pendingDurationDays != null &&
          after.pendingDurationDays !==
            before.pendingDurationDays + op.entitlementDays
        )
          add(
            "high",
            "receipt_pending_math",
            "operations",
            op.keyId,
            "Pending time was not added exactly once.",
            { userId: op.userId }
          );
      } else if (truth(before?.isPaused)) {
        if (
          !truth(after.isPaused) ||
          after.pausedRemainingDays <
            (before.pausedRemainingDays ?? 0) + op.entitlementDays
        )
          add(
            "high",
            "receipt_freeze_balance",
            "operations",
            op.keyId,
            "Renewal consumed the freeze or lost saved days.",
            { userId: op.userId }
          );
      } else if (!before || !truth(before.isPendingActivation)) {
        const expected =
          (before
            ? Math.max(time(before.endDate), time(op.appliedAt))
            : time(after.startDate)) +
          op.entitlementDays * DAY;
        if (!near(time(after.endDate), expected))
          add(
            "high",
            "receipt_active_math",
            "operations",
            op.keyId,
            "The grant expiry does not equal the old usable balance plus exactly the new key time.",
            { userId: op.userId }
          );
      } else if (
        time(after.endDate) <
        time(op.appliedAt) + op.entitlementDays * DAY - 1
      )
        add(
          "high",
          "receipt_late_pending_shortfall",
          "operations",
          op.keyId,
          "Newly paid time was consumed before processing.",
          { userId: op.userId }
        );
    }
  }
  if (!tables.operations.length)
    coverage.push(
      "No new durable standard-key operations exist in this snapshot; live receipt arithmetic has no rows to assess."
    );
  for (const order of tables.orders) {
    if (!["paid", "completed"].includes(order.status)) continue;
    const packageIds = tables.orderItems
      .filter(
        i =>
          i.orderId === order.id &&
          i.itemType === "package" &&
          packages.get(i.packageId)?.packageType !== "live"
      )
      .map(i => i.packageId);
    if (!packageIds.length) continue;
    const newlyApproved =
      Number.isFinite(cutover) &&
      time(order.completedAt ?? order.createdAt) >= cutover;
    if (!newlyApproved) continue; // Legacy completion is not relabelled as unpaid.
    if (
      !tables.paymentConfirmations.some(p => p.orderId === order.id) &&
      !settlements.some(
        s => s.orderId === order.id && s.kind === "complimentary"
      )
    )
      add(
        "review",
        "recent_order_confirmation_gap",
        "orders",
        order.id,
        "A newly completed package order has no recorded payment confirmation.",
        { userId: order.userId }
      );
    if (
      time(order.completedAt ?? order.updatedAt) < at - grace &&
      packageIds.some(
        id =>
          !tables.keys.some(k => k.orderId === order.id && k.packageId === id)
      )
    )
      add(
        "review",
        "recent_order_key_gap",
        "orders",
        order.id,
        "Payment/order completion needs key-issuance review; do not confirm payment again.",
        { userId: order.userId }
      );
  }
  if (previous) {
    const old = tables => index(tables);
    const previousKeys = old(previous.tables.keys),
      newOps = tables.operations.filter(
        op =>
          op.status === "applied" &&
          !previous.tables.operations.some(
            p => p.keyId === op.keyId && p.status === "applied"
          )
      );
    const newAudits = tables.adminActions.filter(
      a => !previous.tables.adminActions.some(p => p.id === a.id)
    );
    for (const [name, table] of [
      ["lexai", "lexaiSubscriptions"],
      ["recommendations", "recommendationSubscriptions"],
    ]) {
      const prior = old(previous.tables[name]),
        current = old(tables[name]);
      for (const row of tables[name]) {
        const before = prior.get(row.id);
        if (before && same(before, row)) continue;
        const operationsForUser = newOps.filter(op => op.userId === row.userId);
        const explanation =
          receiptExplanation(table, before ?? null, row, operationsForUser) ||
          (before &&
            manualExplanation(
              table,
              before,
              row,
              newAudits.filter(a => a.userId === row.userId)
            ));
        const change = {
          service: name,
          subscriptionId: row.id,
          userId: row.userId,
          kind: before ? "changed" : "new",
          fields: fields.filter(
            f => !before || !Object.is(valueAt(before, f), valueAt(row, f))
          ),
          before: before ?? null,
          after: row,
          explanation: explanation ?? null,
        };
        changes.push(change);
        if (!explanation)
          add(
            "review",
            "unexplained_subscription_change",
            name,
            row.id,
            "The paid-time/status change has not been reconciled to exact operation or administrative before/after evidence.",
            { userId: row.userId, changedFields: change.fields }
          );
      }
      for (const row of previous.tables[name])
        if (!current.has(row.id))
          add(
            "high",
            "subscription_record_removed",
            name,
            row.id,
            "A historical subscription record disappeared since the prior snapshot.",
            { userId: row.userId }
          );
    }
    for (const key of tables.keys)
      if (
        key.activatedAt &&
        !previousKeys.get(key.id)?.activatedAt &&
        packages.get(key.packageId)?.packageType === "standard" &&
        !operations.has(key.id)
      )
        add(
          "high",
          "redemption_since_prior_without_operation",
          "keys",
          key.id,
          "A new standard redemption since the prior review lacks its operation.",
          { userId: key.userId }
        );
    for (const op of previous.tables.operations)
      if (!operations.has(op.keyId))
        add(
          "high",
          "operation_evidence_removed",
          "operations",
          op.keyId,
          "Previously observed durable operation evidence disappeared.",
          { userId: op.userId }
        );
    if (
      JSON.stringify(previous.tables.migrations.map(m => m.name)) !==
      JSON.stringify(tables.migrations.map(m => m.name))
    )
      add(
        "review",
        "schema_ledger_changed",
        "snapshot",
        null,
        "The deployed schema changed; review whether the saved audit rules still cover the new behavior."
      );
  }
  const customers = tables.users.filter(u => !truth(u.isStaff)),
    customerIds = new Set(customers.map(u => u.id));
  const states = { lexai: {}, recommendations: {} };
  for (const { service, row } of allServices)
    if (customerIds.has(row.userId)) {
      const state = serviceState(row, at);
      states[service][state] = (states[service][state] ?? 0) + 1;
    }
  const high = findings.filter(f => f.severity === "high").length,
    review = findings.filter(f => f.severity === "review").length;
  return {
    formatVersion: 1,
    generatedAt: new Date(nowAt).toISOString(),
    capturedAt: snapshot.capturedAt,
    previousCapturedAt: previous?.capturedAt ?? null,
    status: high
      ? "discrepancies_detected"
      : review
        ? "review_required"
        : "no_discrepancies_detected",
    highPriority: high,
    reviewRequired: review,
    conclusionScope:
      "Logical account/expiry/renewal checks on the captured data; not independent payment evidence or a guarantee that every historical decision is correct.",
    customers: customers.length,
    serviceRecords: {
      lexai: tables.lexai.length,
      recommendations: tables.recommendations.length,
    },
    states,
    watch: watch.sort((a, b) => time(a.endDate) - time(b.endDate)),
    findings,
    changes,
    coverage: [...new Set(coverage)],
    datasetProfile: projectionsProfile(tables),
    source: snapshot.source,
  };
}
function projectionsProfile(tables) {
  return Object.fromEntries(
    Object.entries(tables).map(([name, rows]) => [
      name,
      { rows: rows.length, columns: rows.length ? Object.keys(rows[0]) : [] },
    ])
  );
}
