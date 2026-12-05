// Curated review data. Full backup files remain separate and private.
// No passwords, activation codes, OTPs, bank references, IPs or support bodies.
export const ROW_CAP = 20_000;
export const settlementProjection={name:'settlements',key:'orderId',grain:'one immutable settlement approval',sql:`SELECT order_id AS orderId,user_id AS userId,kind,quoted_ils_minor AS quotedIlsMinor,received_ils_minor AS receivedIlsMinor,waived_ils_minor AS waivedIlsMinor,reason,actor_type AS actorType,actor_id AS actorId,approved_at AS approvedAt,reversal_ledger_id AS reversalLedgerId FROM order_settlements ORDER BY order_id LIMIT 20001`};
const bounded = sql => `${sql} LIMIT ${ROW_CAP + 1}`;
export const projections = [
  {
    name: "users",
    key: "id",
    grain: "one account",
    sql: bounded(`SELECT id,name,isStaff,brokerOnboardingComplete,firstPackageActivatedAt,login_blocked_at AS loginBlockedAt,createdAt,
 CASE WHEN email=lower(trim(email)) THEN 1 ELSE 0 END AS canonicalEmail FROM users ORDER BY id`),
  },
  {
    name: "packages",
    key: "id",
    grain: "one package",
    sql: bounded(
      "SELECT id,slug,packageType,includesLexai,includesRecommendations,renewalPeriodDays,durationDays FROM packages ORDER BY id"
    ),
  },
  {
    name: "lexai",
    key: "id",
    grain: "one LexAI subscription record",
    sql: bounded(`SELECT id,userId,isActive,isPaused,isPendingActivation,pendingDurationDays,startDate,endDate,studentActivatedAt,maxActivationDate,
 activationReason,activationProcessedAt,courseWaivedByPolicy,brokerWaivedByPolicy,pausedAt,pausedRemainingDays,frozenUntil,messagesUsed,messagesLimit,createdAt,updatedAt FROM lexaiSubscriptions ORDER BY id`),
  },
  {
    name: "recommendations",
    key: "id",
    grain: "one Recommendations subscription record",
    sql: bounded(`SELECT id,userId,registrationKeyId,isActive,isPaused,isPendingActivation,pendingDurationDays,startDate,endDate,studentActivatedAt,maxActivationDate,
 activationReason,activationProcessedAt,courseWaivedByPolicy,brokerWaivedByPolicy,pausedAt,pausedRemainingDays,frozenUntil,createdAt,updatedAt FROM recommendationSubscriptions ORDER BY id`),
  },
  {
    name: "ownership",
    key: "id",
    grain: "one package ownership record; courses may be permanent",
    sql: bounded(
      "SELECT id,userId,packageId,orderId,isActive,startDate,endDate,createdAt,updatedAt FROM packageSubscriptions ORDER BY id"
    ),
  },
  {
    name: "keys",
    key: "id",
    grain: "one authorization key; key code excluded",
    sql: bounded(`SELECT k.id,u.id AS userId,k.courseId,k.packageId,k.orderId,k.isActive,k.isUpgrade,k.isRenewal,k.activatedAt,k.entitlementDays,k.expiresAt,
 k.issuanceType,k.issuancePurpose,k.activationPolicy,k.transactionPurpose,k.createdAt,
 CASE WHEN k.email IS NULL OR trim(k.email)='' THEN 'unassigned' WHEN u.id IS NULL THEN 'no_current_account_match' ELSE 'matched' END AS accountBinding
 FROM registrationKeys k LEFT JOIN users u ON u.email=lower(trim(k.email)) ORDER BY k.id`),
  },
  {
    name: "orders",
    key: "id",
    grain: "one order; completion is not proof of redemption",
    sql: bounded(`SELECT o.id,o.userId,o.status,o.isUpgrade,o.upgradeFromPackageId,o.transactionPurpose,o.isGift,
 CASE WHEN o.isGift=1 THEN g.id ELSE o.userId END AS recipientUserId,o.createdAt,o.updatedAt,o.completedAt
 FROM orders o LEFT JOIN users g ON g.email=lower(trim(o.giftEmail)) ORDER BY o.id`),
  },
  {
    name: "orderItems",
    key: "id",
    grain: "one ordered item",
    sql: bounded(
      "SELECT id,orderId,itemType,packageId,courseId,transactionPurpose FROM orderItems ORDER BY id"
    ),
  },
  {
    name: "paymentConfirmations",
    key: "id",
    grain: "one recorded confirmation; not independent bank reconciliation",
    sql: bounded(
      "SELECT id,order_id AS orderId,paid_at AS paidAt,created_at AS createdAt FROM order_payment_confirmations ORDER BY id"
    ),
  },
  {
    name: "renewals",
    key: "orderId",
    grain:
      "one renewal checkout promise; projected expiry is not actual redemption expiry",
    sql: bounded(`SELECT order_id AS orderId,user_id AS userId,package_id AS packageId,entitlement_days AS entitlementDays,
 recommendations_current_end_at AS recommendationsCurrentEndAt,lexai_current_end_at AS lexaiCurrentEndAt,
 recommendations_projected_end_at AS recommendationsProjectedEndAt,lexai_projected_end_at AS lexaiProjectedEndAt,created_at AS createdAt FROM order_renewal_details ORDER BY order_id`),
  },
  {
    name: "operations",
    key: "keyId",
    grain: "one durable standard-key operation",
    sql: bounded(`SELECT key_id AS keyId,user_id AS userId,package_id AS packageId,operation_kind AS kind,entitlement_days AS entitlementDays,
 status,claimed_at AS claimedAt,applied_at AS appliedAt,result_json AS resultJson FROM standard_package_entitlement_operations ORDER BY key_id`),
  },
  {
    name: "enrollments",
    key: "id",
    grain: "one course enrollment",
    sql: bounded(
      "SELECT id,userId,courseId,isSubscriptionActive,isAdminSkipped,progressPercentage,completedAt FROM enrollments ORDER BY id"
    ),
  },
  {
    name: "courseLinks",
    key: "id",
    grain: "one package/course link",
    sql: bounded(
      "SELECT id,packageId,courseId FROM packageCourses ORDER BY id"
    ),
  },
  {
    name: "courses",
    key: "id",
    grain: "one course",
    sql: bounded("SELECT id,isPublished FROM courses ORDER BY id"),
  },
  {
    name: "adminActions",
    key: "id",
    grain: "one relevant administrative event",
    sql: bounded(`SELECT id,userId,action,details,createdAt FROM admin_actions WHERE lower(action) LIKE '%subscription%' OR lower(action) LIKE '%lexai%'
 OR lower(action) LIKE '%freeze%' OR lower(action) LIKE '%renew%' OR lower(action) LIKE '%entitlement%' OR lower(action) LIKE '%timed_services%' ORDER BY id`),
  },
  {
    name: "accessActions",
    key: "id",
    grain: "one account access decision",
    sql: bounded(
      "SELECT id,user_id AS userId,action,services_deactivated AS servicesDeactivated,created_at AS createdAt FROM account_access_audit_logs ORDER BY id"
    ),
  },
  {
    name: "migrations",
    key: "id",
    grain: "one schema migration ledger row",
    sql: bounded(
      "SELECT id,migration_name AS name,applied_at AS appliedAt FROM schema_migrations ORDER BY id"
    ),
  },
];
// Arbitrary administrative prose can contain activation codes. Persist only
// the identifiers and service state needed to reconcile an account decision.
export function sanitizeAdministrativeEvidence(snapshot) {
  const stateFields = [
    "id",
    "userId",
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
  const pick = (object, allowed) =>
    Object.fromEntries(
      allowed
        .filter(key => Object.hasOwn(object, key))
        .map(key => [key, object[key]])
    );
  for (const action of snapshot.tables.adminActions) {
    let raw;
    try {
      raw = JSON.parse(action.details);
    } catch {
      action.details = null;
      continue;
    }
    if (!raw || typeof raw !== "object") {
      action.details = null;
      continue;
    }
    const safe = pick(raw, [
      "subscriptionId",
      "table",
      "service",
      "recSubId",
      "lexSubId",
      "learningAccessPreserved",
    ]);
    for (const side of ["before", "after"])
      if (raw[side] && typeof raw[side] === "object")
        safe[side] = pick(raw[side], stateFields);
    action.details = JSON.stringify(safe);
  }
  for (const operation of snapshot.tables.operations) {
    let raw;
    try {
      raw = JSON.parse(operation.resultJson);
    } catch {
      continue;
    }
    if (!Array.isArray(raw?.services)) continue;
    operation.resultJson = JSON.stringify({
      entitlementDays: raw.entitlementDays,
      services: raw.services.map(step => ({
        table: step.table,
        before:
          step.before === null
            ? null
            : step.before && pick(step.before, stateFields),
        after: step.after && pick(step.after, stateFields),
      })),
    });
  }
  return snapshot;
}
export function assertProjectionShape(snapshot) {
  if (snapshot.formatVersion !== 1 || !snapshot.tables)
    throw Error("Unsupported review snapshot format");
  const requiresSettlements=snapshot.tables.migrations?.some(m=>m.name==='151_order_settlements.sql');
  for (const projection of [...projections,...(requiresSettlements||snapshot.tables.settlements?[settlementProjection]:[])]) {
    const rows = snapshot.tables[projection.name];
    if (!Array.isArray(rows))
      throw Error(`Missing required dataset: ${projection.name}`);
    if (rows.length > ROW_CAP)
      throw Error(
        `Dataset exceeds the explicit review row cap: ${projection.name}`
      );
    const ids = new Set();
    for (const row of rows) {
      if (
        row[projection.key] === null ||
        row[projection.key] === undefined ||
        ids.has(row[projection.key])
      )
        throw Error(`Invalid or duplicated primary key in ${projection.name}`);
      ids.add(row[projection.key]);
    }
  }
  if (
    !snapshot.tables.migrations.some(
      m => m.name === "150_standard_package_entitlement_operations.sql"
    )
  )
    throw Error("The required operation schema migration is missing");
}
