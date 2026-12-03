import type { D1Database } from "@cloudflare/workers-types";
import {
  derivePendingServiceDays,
  validateRenewalPackageTransition,
} from "./package-key-lifecycle.service";
import { parseStoredUtcTimestamp } from "../../shared/utcTimestamp";
import { frozenRemainingMilliseconds } from "./subscription-freeze.service";

const DAY = 86_400_000;
type Row = Record<string, any>;
type Query = { sql: string; params: any[] };
const iso = (value: number) => new Date(value).toISOString();
function timestamp(value: string) {
  const parsed = parseStoredUtcTimestamp(value);
  if (!Number.isFinite(parsed))
    throw new Error("Subscription dates require review");
  return parsed;
}

/** Adds only the newly paid time. The old balance is carried once, whether
 * running, waiting for activation, or frozen. No usage counters are changed. */
export function planServiceGrant(input: {
  current: Row | null;
  now: string;
  days: number;
  deadline: string;
  anchor: string;
  ready: boolean;
  kind: string;
  hasHistory: boolean;
  hasPendingHistory?: boolean;
}) {
  const { current: s, days } = input,
    n = timestamp(input.now),
    deadline = timestamp(input.deadline);
  if (s?.isPaused) {
    if (s.isPendingActivation)
      throw new Error("Pending frozen services require review");
    if (!s.pausedAt) throw new Error("Saved freeze duration requires review");
    const remaining = frozenRemainingMilliseconds(
      s as {
        endDate: string;
        pausedAt: string | null;
        pausedRemainingDays: number | null;
      }
    );
    return {
      endDate: iso(timestamp(s.pausedAt) + remaining + days * DAY),
      pausedRemainingDays: Math.ceil((remaining + days * DAY) / DAY),
      updatedAt: input.now,
    };
  }
  if (s?.isPendingActivation) {
    const oldDays =
      s.pendingDurationDays ??
      derivePendingServiceDays({
        activationAnchorDate: s.startDate,
        maxActivationDate: s.maxActivationDate,
        placeholderEndDate: s.endDate,
        fallbackDays: days,
      });
    if (!Number.isInteger(oldDays) || oldDays < 1)
      throw new Error("Pending balance requires review");
    if (!input.ready && deadline > n)
      return {
        endDate: iso(timestamp(s.startDate) + (oldDays + days) * DAY),
        pendingDurationDays: oldDays + days,
        updatedAt: input.now,
      };
    const effective = deadline <= n && !input.ready ? deadline : n;
    return {
      isPendingActivation: 0,
      pendingDurationDays: null,
      startDate: iso(effective),
      studentActivatedAt: iso(effective),
      maxActivationDate: null,
      endDate: iso(Math.max(effective + oldDays * DAY, n) + days * DAY),
      activationReason:
        deadline <= n && !input.ready ? "protection_expired" : "renewal",
      activationProcessedAt: input.now,
      updatedAt: input.now,
    };
  }
  if (s)
    return {
      endDate: iso(Math.max(timestamp(s.endDate), n) + days * DAY),
      updatedAt: input.now,
      paymentStatus: "completed",
    };
  const immediate =
    input.ready ||
    input.hasHistory ||
    deadline <= n ||
    (input.kind === "renewal" && !input.hasPendingHistory);
  const start =
    immediate || input.kind === "upgrade" ? n : timestamp(input.anchor);
  return {
    isActive: 1,
    isPaused: 0,
    isPendingActivation: immediate ? 0 : 1,
    pendingDurationDays: immediate ? null : days,
    startDate: iso(start),
    endDate: iso(start + days * DAY),
    studentActivatedAt: immediate ? iso(start) : null,
    maxActivationDate: immediate ? null : input.deadline,
    activationReason: immediate
      ? input.kind === "fresh"
        ? "requirements_completed"
        : "renewal"
      : null,
    activationProcessedAt: immediate ? input.now : null,
    paymentStatus: "completed",
    paymentAmount: 0,
    paymentCurrency: "USD",
    updatedAt: input.now,
  };
}

export async function claimStandardPackageKey(
  client: D1Database,
  input: {
    keyId: number;
    userId: number;
    packageId: number;
    email: string;
    activatedAt: string;
    days: number;
    kind: "fresh" | "upgrade" | "renewal";
  }
) {
  if (!Number.isInteger(input.days) || input.days < 1)
    throw new Error("Invalid entitlement duration");
  const results = await client.batch([
    client
      .prepare(
        `UPDATE registrationKeys SET email=?,activatedAt=?,isActive=1 WHERE id=? AND packageId=? AND isActive=1 AND activatedAt IS NULL AND lower(trim(email))=?
   AND EXISTS(SELECT 1 FROM users WHERE id=? AND lower(trim(email))=? AND login_blocked_at IS NULL) RETURNING id`
      )
      .bind(
        input.email,
        input.activatedAt,
        input.keyId,
        input.packageId,
        input.email,
        input.userId,
        input.email
      ),
    client
      .prepare(
        `INSERT INTO standard_package_entitlement_operations(key_id,user_id,package_id,operation_kind,entitlement_days,claimed_at)
   SELECT id,?,?,?,?,? FROM registrationKeys WHERE changes()=1 AND id=? AND activatedAt=? AND lower(trim(email))=?
   AND NOT EXISTS(SELECT 1 FROM standard_package_entitlement_operations WHERE key_id=?)`
      )
      .bind(
        input.userId,
        input.packageId,
        input.kind,
        input.days,
        input.activatedAt,
        input.keyId,
        input.activatedAt,
        input.email,
        input.keyId
      ),
  ]);
  return results[0].results?.[0] ?? null;
}

export async function applyStandardPackageOperation(
  client: D1Database,
  keyId: number,
  userId: number,
  now = new Date()
): Promise<boolean> {
  const all = async (sql: string, params: any[] = []) =>
    (
      await client
        .prepare(sql)
        .bind(...params)
        .all<Row>()
    ).results;
  const op = (
    await all(
      "SELECT * FROM standard_package_entitlement_operations WHERE key_id=? AND user_id=?",
      [keyId, userId]
    )
  )[0];
  if (!op) return false; // Historical keys retain the existing, conservative path.
  if (op.status === "applied") return true;
  for (let attempt = 0; attempt < 3; attempt++) {
    const user = (
      await all(
        "SELECT id,email,firstPackageActivatedAt,brokerOnboardingComplete,login_blocked_at FROM users WHERE id=?",
        [userId]
      )
    )[0];
    const key = (
      await all(
        "SELECT id,email,packageId,activatedAt,isActive FROM registrationKeys WHERE id=?",
        [keyId]
      )
    )[0];
    const pkg = (
      await all("SELECT * FROM packages WHERE id=?", [op.package_id])
    )[0];
    if (
      !user ||
      user.login_blocked_at ||
      !key?.isActive ||
      !key.activatedAt ||
      key.packageId !== op.package_id ||
      key.email.trim().toLowerCase() !== user.email.trim().toLowerCase() ||
      !pkg ||
      pkg.packageType === "live"
    )
      throw new Error("Package authorization requires review");
    const settings = (
      await all(
        "SELECT settingValue FROM admin_settings WHERE settingKey='study_period_days' LIMIT 1"
      )
    )[0];
    const study = Number(settings?.settingValue) || 14;
    if (!Number.isInteger(study) || study < 1 || study > 60)
      throw new Error("Invalid protection period");
    const anchor = user.firstPackageActivatedAt || key.activatedAt;
    const deadline = iso(timestamp(anchor) + study * DAY);
    const assigned = await all(
      "SELECT courseId FROM packageCourses WHERE packageId=? ORDER BY courseId",
      [pkg.id]
    );
    const courseIds = assigned.length
      ? assigned.map(r => r.courseId)
      : (
          await all("SELECT id FROM courses WHERE isPublished=1 ORDER BY id")
        ).map(r => r.id);
    const enrollments = await all(
      "SELECT * FROM enrollments WHERE userId=? ORDER BY id",
      [userId]
    );
    const ready =
      !!user.brokerOnboardingComplete &&
      courseIds.every(id =>
        enrollments.some(
          e =>
            e.courseId === id &&
            (e.isAdminSkipped || e.completedAt || e.progressPercentage >= 100)
        )
      );
    const currentRows = async (table: string) => {
      const eligible = await all(
        `SELECT * FROM ${table} WHERE userId=? AND isActive=1 AND (isPaused=1 OR isPendingActivation=1 OR julianday(endDate)>julianday(?)) ORDER BY julianday(endDate) DESC,id DESC LIMIT 2`,
        [userId, now.toISOString()]
      );
      return eligible.length
        ? eligible
        : all(
            `SELECT * FROM ${table} WHERE userId=? AND isActive=1 ORDER BY julianday(endDate) DESC,id DESC LIMIT 1`,
            [userId]
          );
    };
    const lexRows = await currentRows("lexaiSubscriptions");
    const recRows = await currentRows("recommendationSubscriptions");
    if (
      (pkg.includesLexai && lexRows.length > 1) ||
      (pkg.includesRecommendations && recRows.length > 1)
    )
      throw new Error("Duplicate active subscriptions require review");
    const owned = await all(
      "SELECT * FROM packageSubscriptions WHERE userId=? ORDER BY id",
      [userId]
    );
    if (owned.some(p => p.packageId === pkg.id && !p.isActive))
      throw new Error("Revoked package ownership requires review");
    const currentPackage = owned.find(
      p => p.packageId === pkg.id && p.isActive
    );
    if (
      op.operation_kind === "fresh" &&
      (owned.length || lexRows.length || recRows.length)
    )
      throw new Error(
        "Existing student history requires the correct renewal or upgrade key"
      );
    if (op.operation_kind === "upgrade" && currentPackage) {
      if (
        (
          await all(
            "SELECT status FROM standard_package_entitlement_operations WHERE key_id=?",
            [keyId]
          )
        )[0]?.status === "applied"
      )
        return true;
      throw new Error(
        "This package is already owned; the upgrade requires review"
      );
    }
    if (op.operation_kind === "renewal") {
      const ownedPackages = await all(
        "SELECT p.slug FROM packages p JOIN packageSubscriptions s ON s.packageId=p.id WHERE s.userId=? AND s.isActive=1",
        [userId]
      );
      const lex = lexRows[0];
      const activeLex =
        !!lex &&
        (!!lex.isPendingActivation ||
          (lex.isPaused
            ? !!lex.pausedAt && timestamp(lex.endDate) > timestamp(lex.pausedAt)
            : timestamp(lex.endDate) > now.getTime()));
      if (
        !validateRenewalPackageTransition({
          targetPackageSlug: pkg.slug,
          activePackageSlugs: ownedPackages.map(p => p.slug),
          hasActiveLexai: activeLex,
        }).allowed
      )
        throw new Error(
          "Renewal package does not match the current entitlement"
        );
    }
    const token = crypto.randomUUID(),
      nowIso = now.toISOString();
    const plans: Array<{ table: string; current: Row | null; patch: Row }> = [];
    const hasHistory =
      lexRows.some(s => !s.isPendingActivation) ||
      recRows.some(s => !s.isPendingActivation);
    const hasPendingHistory =
      lexRows.some(s => s.isPendingActivation) ||
      recRows.some(s => s.isPendingActivation);
    for (const [table, enabled, current] of [
      ["lexaiSubscriptions", pkg.includesLexai, lexRows[0]],
      ["recommendationSubscriptions", pkg.includesRecommendations, recRows[0]],
    ] as const) {
      if (enabled)
        plans.push({
          table,
          current: current ?? null,
          patch: planServiceGrant({
            current: current ?? null,
            now: nowIso,
            days: op.entitlement_days,
            deadline: current?.maxActivationDate ?? deadline,
            anchor,
            ready,
            kind: op.operation_kind,
            hasHistory,
            hasPendingHistory,
          }),
        });
    }
    const guards: string[] = [],
      params: any[] = [];
    for (const { table, current } of plans) {
      if (!current) {
        guards.push(
          `NOT EXISTS(SELECT 1 FROM ${table} WHERE userId=? AND isActive=1)`
        );
        params.push(userId);
      } else {
        const fields = [
          "startDate",
          "endDate",
          "isActive",
          "isPaused",
          "isPendingActivation",
          "pausedAt",
          "pausedRemainingDays",
          "maxActivationDate",
          "pendingDurationDays",
        ];
        guards.push(
          `EXISTS(SELECT 1 FROM ${table} WHERE id=? AND ${fields.map(f => `${f} IS ?`).join(" AND ")})`
        );
        params.push(current.id, ...fields.map(f => current[f] ?? null));
        guards.push(
          `NOT EXISTS(SELECT 1 FROM ${table} WHERE userId=? AND isActive=1 AND id<>? AND (isPaused=1 OR isPendingActivation=1 OR julianday(endDate)>julianday(?)))`
        );
        params.push(userId, current.id, nowIso);
      }
    }
    // Compact snapshots avoid a parameter per course and detect simultaneous
    // course/broker/ownership changes before any time is granted.
    const enrollmentState = JSON.stringify(
      enrollments.map(e => [
        e.id,
        e.courseId,
        e.progressPercentage,
        e.completedAt,
        e.isAdminSkipped,
      ])
    );
    const ownedState = JSON.stringify(
      owned.map(p => [p.id, p.packageId, p.isActive])
    );
    guards.push(
      `(SELECT json_group_array(json_array(id,courseId,progressPercentage,completedAt,isAdminSkipped)) FROM (SELECT * FROM enrollments WHERE userId=? ORDER BY id))=?`
    );
    params.push(userId, enrollmentState);
    guards.push(
      `(SELECT json_group_array(json_array(id,packageId,isActive)) FROM (SELECT * FROM packageSubscriptions WHERE userId=? ORDER BY id))=?`
    );
    params.push(userId, ownedState);
    guards.push(
      `EXISTS(SELECT 1 FROM users WHERE id=? AND login_blocked_at IS NULL AND brokerOnboardingComplete IS ? AND firstPackageActivatedAt IS ? AND lower(trim(email))=?)`
    );
    params.push(
      userId,
      user.brokerOnboardingComplete,
      user.firstPackageActivatedAt,
      user.email.trim().toLowerCase()
    );
    guards.push(
      `EXISTS(SELECT 1 FROM registrationKeys WHERE id=? AND isActive=1 AND activatedAt=? AND lower(trim(email))=?)`
    );
    params.push(keyId, key.activatedAt, user.email.trim().toLowerCase());
    const gate =
      "EXISTS(SELECT 1 FROM standard_package_entitlement_operations WHERE key_id=? AND apply_token=?)";
    const mutations: Query[] = [
      {
        sql: `UPDATE standard_package_entitlement_operations SET status='applied',applied_at=?,apply_token=?,result_json=? WHERE key_id=? AND user_id=? AND status='pending' AND ${guards.join(" AND ")} RETURNING key_id`,
        params: [
          nowIso,
          token,
          JSON.stringify({
            services: plans.map(p => ({
              table: p.table,
              before: p.current,
              after: p.patch,
            })),
            entitlementDays: op.entitlement_days,
          }),
          keyId,
          userId,
          ...params,
        ],
      },
    ];
    if (!user.firstPackageActivatedAt)
      mutations.push({
        sql: `UPDATE users SET firstPackageActivatedAt=?,updatedAt=? WHERE id=? AND firstPackageActivatedAt IS NULL AND ${gate}`,
        params: [anchor, nowIso, userId, keyId, token],
      });
    if (!currentPackage)
      mutations.push({
        sql: `INSERT INTO packageSubscriptions(userId,packageId,orderId,isActive,startDate) SELECT ?,?,?,1,? WHERE ${gate}`,
        params: [
          userId,
          pkg.id,
          (
            await all("SELECT orderId FROM registrationKeys WHERE id=?", [
              keyId,
            ])
          )[0].orderId,
          nowIso,
          keyId,
          token,
        ],
      });
    for (const courseId of courseIds) {
      mutations.push({
        sql: `INSERT INTO enrollments(userId,courseId,paymentStatus,isSubscriptionActive,registrationKeyId,activatedViaKey) SELECT ?,?,'completed',1,?,1 WHERE ${gate} AND NOT EXISTS(SELECT 1 FROM enrollments WHERE userId=? AND courseId=?)`,
        params: [userId, courseId, keyId, keyId, token, userId, courseId],
      });
    }
    for (const { table, current, patch } of plans) {
      const fields = Object.keys(patch),
        values = Object.values(patch);
      if (current)
        mutations.push({
          sql: `UPDATE ${table} SET ${fields.map(f => `${f}=?`).join(",")} WHERE id=? AND ${gate}`,
          params: [...values, current.id, keyId, token],
        });
      else {
        if (table === "recommendationSubscriptions") {
          fields.push("registrationKeyId");
          values.push(keyId);
        }
        mutations.push({
          sql: `INSERT INTO ${table}(userId,${fields.join(",")}) SELECT ?,${fields.map(() => "?").join(",")} WHERE ${gate}`,
          params: [userId, ...values, keyId, token],
        });
      }
    }
    if (mutations.some(s => s.params.length > 100))
      throw new Error("Entitlement statement exceeds the D1 parameter budget");
    const results = await client.batch(
      mutations.map(s => client.prepare(s.sql).bind(...s.params))
    );
    if (results[0].results?.length) return true;
    const latest = (
      await all(
        "SELECT status FROM standard_package_entitlement_operations WHERE key_id=?",
        [keyId]
      )
    )[0];
    if (latest?.status === "applied") return true;
  }
  throw new Error(
    "Subscription state changed; retry the saved package activation"
  );
}
