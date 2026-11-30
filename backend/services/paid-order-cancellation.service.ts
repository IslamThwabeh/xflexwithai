import type { D1Database } from "@cloudflare/workers-types";
import { normalizeFinancialPostingDate } from "./financial-control.service";
import {
  OrderReviewError,
  orderIdLiteral,
  orderSnapshotExpression,
  readReviewOrder,
  readSnapshot,
  reviewHash,
  commercialAmount,
  liveOrderQuote,
  type ReviewStatement,
} from "./order-approval-review.service";

export type PaidCancellationInput = {
  orderId: number;
  linkedOrderId: number;
  mode: "duplicate" | "transfer";
  actualPaidMinor: number;
  effectiveDate: string;
  paidAt?: string;
  comment: string;
};
export type CancellationActor = { adminId: number; financeOwner: boolean };
const checkComment = (comment: string) => {
  if (comment.trim().length < 5 || comment.length > 1000)
    throw new OrderReviewError(
      "BAD_REQUEST",
      "Enter a cancellation comment of 5–1000 characters."
    );
};
export async function readPaidCancellation(
  client: D1Database,
  input: PaidCancellationInput,
  actor: CancellationActor
) {
  orderIdLiteral(input.orderId);
  orderIdLiteral(input.linkedOrderId);
  checkComment(input.comment);
  if (input.orderId === input.linkedOrderId)
    throw new OrderReviewError(
      "BAD_REQUEST",
      "Choose a different linked order."
    );
  if (
    !Number.isSafeInteger(input.actualPaidMinor) ||
    input.actualPaidMinor < 0 ||
    input.actualPaidMinor > 1_000_000_000
  )
    throw new OrderReviewError(
      "BAD_REQUEST",
      "Enter a valid actual paid amount."
    );
  const effectiveAt = normalizeFinancialPostingDate(input.effectiveDate);
  if (
    input.paidAt &&
    (!/^\d{4}-\d{2}-\d{2}T/.test(input.paidAt) ||
      !Number.isFinite(Date.parse(input.paidAt)))
  )
    throw new OrderReviewError(
      "BAD_REQUEST",
      "Enter a valid existing payment date/time."
    );
  const baseExpression = `json_array(json(${orderSnapshotExpression(input.orderId)}),json(${orderSnapshotExpression(input.linkedOrderId)}),
    (SELECT count(*) FROM live_package_entitlements WHERE userId=(SELECT userId FROM orders WHERE id=${input.linkedOrderId})),
    (SELECT count(*) FROM finance_owner_assignments WHERE admin_id=${orderIdLiteral(actor.adminId)} AND is_active=1))`;
  const before = await readSnapshot(client, baseExpression);
  if (Boolean(JSON.parse(before)[3]) !== actor.financeOwner)
    throw new OrderReviewError(
      "CONFLICT",
      "Admin finance authority changed. Refresh access."
    );
  const source = await readReviewOrder(client, input.orderId),
    target = await readReviewOrder(client, input.linkedOrderId);
  const [keys, receipts, ledger, access, applied] = await Promise.all([
    client
      .prepare(
        "SELECT id,isActive,activatedAt,packageId FROM registrationKeys WHERE orderId=? ORDER BY id LIMIT 11"
      )
      .bind(input.orderId)
      .all<any>(),
    client
      .prepare(
        "SELECT id,paid_at FROM order_payment_confirmations WHERE order_id=?"
      )
      .bind(input.orderId)
      .all<any>(),
    client
      .prepare(
        "SELECT * FROM financial_ledger_entries WHERE order_id=? ORDER BY id LIMIT 21"
      )
      .bind(input.orderId)
      .all<any>(),
    readSnapshot(client, orderSnapshotExpression(input.orderId)),
    client
      .prepare(
        "SELECT order_id FROM order_paid_cancellations WHERE order_id=? OR (mode='transfer' AND linked_order_id=?) LIMIT 2"
      )
      .bind(input.orderId, input.linkedOrderId)
      .all<any>(),
  ]);
  const blocked: string[] = [];
  if (![keys, receipts, ledger, applied].every(row => row.success))
    throw new OrderReviewError(
      "CONFLICT",
      "Cancellation sources could not be verified."
    );
  const facts = JSON.parse(access),
    accessCounts =
      typeof facts.access === "string"
        ? JSON.parse(facts.access)
        : facts.access;
  if (
    !["paid", "completed"].includes(source.order.status) ||
    receipts.results.length !== 1
  )
    blocked.push("Only a confirmed paid order can use paid cancellation.");
  if (source.items.length !== 1 || source.items[0].itemType !== "package")
    blocked.push(
      "Mixed, course-only or copier orders need their dedicated source review."
    );
  if (keys.results.length > 10 || keys.results.some(row => row.activatedAt))
    blocked.push("A used key cannot be cancelled through this workflow.");
  if (accessCounts.some((count: number) => count > 0))
    blocked.push(
      "This order has service or learning access history; use its dedicated access/refund review."
    );
  const targetFacts = JSON.parse(before)[1];
  if (
    facts.retired ||
    facts.refunds ||
    facts.linkedCorrections ||
    targetFacts.retired ||
    targetFacts.refunds ||
    targetFacts.linkedCorrections ||
    applied.results.length
  )
    blocked.push(
      "A refund, correction, cancellation or payment allocation already exists for these orders."
    );
  if (
    ledger.results.length !== 1 ||
    ledger.results[0]?.entry_type !== "payment" ||
    ledger.results[0]?.status !== "approved"
  )
    blocked.push(
      "The source must have exactly one approved payment and no prior financial corrections."
    );
  const payment = ledger.results[0];
  if (
    !Number.isSafeInteger(payment?.base_amount_ils_minor) ||
    payment.base_amount_ils_minor <= 0
  )
    blocked.push("The original payment amount needs finance review.");
  if (input.actualPaidMinor > (payment?.base_amount_ils_minor ?? 0))
    blocked.push("Cancellation cannot invent an additional payment.");
  if (
    source.order.userId !== target.order.userId ||
    !source.order.recipient ||
    source.order.recipient !== target.order.recipient
  )
    blocked.push(
      "The source and linked order must belong to the same customer and recipient."
    );
  if (target.items.length !== 1 || target.items[0].itemType !== "package")
    blocked.push("Choose a single-package linked order.");
  const targetCash = await client
    .prepare(
      "SELECT * FROM financial_ledger_entries WHERE order_id=? ORDER BY id LIMIT 21"
    )
    .bind(input.linkedOrderId)
    .all<any>();
  const targetConfirmation = await client
    .prepare(
      "SELECT id,paid_at FROM order_payment_confirmations WHERE order_id=?"
    )
    .bind(input.linkedOrderId)
    .first<any>();
  if (!targetCash.success)
    throw new OrderReviewError(
      "CONFLICT",
      "The linked payment could not be checked."
    );
  const targetConfirmed = !!targetConfirmation;
  if (input.mode === "duplicate") {
    if (input.actualPaidMinor !== 0)
      blocked.push(
        "A duplicate cash entry must have no separate payment; use transfer for real funds."
      );
    if (
      target.order.status !== "completed" ||
      !targetConfirmed ||
      targetCash.results.length !== 1 ||
      targetCash.results[0]?.entry_type !== "payment" ||
      targetCash.results[0]?.status !== "approved" ||
      target.items[0]?.packageId !== source.items[0]?.packageId
    )
      blocked.push(
        "The retained duplicate order must be a completed matching package with one verified payment."
      );
  } else {
    if (
      input.actualPaidMinor <= 0 ||
      target.items[0]?.packageType !== "live" ||
      source.order.isGift ||
      target.order.isGift
    )
      blocked.push(
        "Transfer requires real funds and a matching customer Live upgrade order."
      );
    if (
      !["pending", "awaiting_confirmation", "paid", "completed"].includes(
        target.order.status
      )
    )
      blocked.push("The replacement order is closed.");
    if (!target.order.termsAcceptedAt || !target.order.termsAcceptedVersion)
      blocked.push(
        "The customer must accept the replacement order terms first."
      );
    const quote = await liveOrderQuote(client, target.order, input.orderId);
    if (
      commercialAmount(target.order, target.items) !== input.actualPaidMinor ||
      quote.price !== input.actualPaidMinor ||
      !target.order.isUpgrade ||
      target.order.upgradeFromPackageId !== quote.upgradeFromPackageId
    )
      blocked.push(
        "The replacement upgrade price or eligibility does not match the reviewed payment."
      );
    if (targetConfirmed) {
      if (
        target.order.status !== "completed" ||
        targetCash.results.length !== 1 ||
        targetCash.results[0]?.entry_type !== "payment" ||
        targetCash.results[0]?.status !== "approved" ||
        targetCash.results[0]?.base_amount_ils_minor !== input.actualPaidMinor
      )
        blocked.push(
          "The already-confirmed replacement payment needs finance review."
        );
    } else {
      if (
        targetCash.results.length ||
        (await client
          .prepare("SELECT id FROM registrationKeys WHERE orderId=? LIMIT 1")
          .bind(input.linkedOrderId)
          .first())
      )
        blocked.push(
          "An unconfirmed replacement must not already have keys or ledger history."
        );
      if (
        !input.paidAt ||
        !Number.isFinite(Date.parse(input.paidAt)) ||
        Date.parse(input.paidAt) > Date.now()
      )
        blocked.push(
          "Enter the actual existing payment date/time, not a new payment date."
        );
      const existingLive = await client
        .prepare(
          `SELECT id FROM live_package_entitlements WHERE userId=(SELECT id FROM users WHERE lower(trim(email))=?) LIMIT 1`
        )
        .bind(target.order.recipient)
        .first();
      if (existingLive)
        blocked.push(
          "The replacement recipient already has Live entitlement history."
        );
    }
  }
  const paidAt = targetConfirmed
    ? targetConfirmation.paid_at
    : input.paidAt
      ? new Date(input.paidAt).toISOString()
      : effectiveAt;
  if (!Number.isFinite(Date.parse(paidAt)))
    throw new OrderReviewError(
      "CONFLICT",
      "The linked payment date needs review."
    );
  const months = [
    effectiveAt.slice(0, 7),
    new Date(paidAt).toISOString().slice(0, 7),
  ];
  const locks = await client
    .prepare(
      "SELECT month FROM financial_period_locks WHERE month IN (?,?) ORDER BY month"
    )
    .bind(...months)
    .all<{ month: string }>();
  if (!locks.success)
    throw new OrderReviewError(
      "CONFLICT",
      "Financial period locks could not be checked."
    );
  if (locks.results.length && !actor.financeOwner)
    blocked.push(
      "Only the finance owner can authorize a correction affecting a locked month."
    );
  if (
    input.mode === "transfer" &&
    !targetConfirmed &&
    locks.results.some(row => row.month === months[1])
  )
    blocked.push(
      "The existing payment month is locked. The finance owner must review and unlock it before a new payment allocation."
    );
  const lockSql = `(SELECT json_group_array(month) FROM (SELECT month FROM financial_period_locks WHERE month IN ('${months[0]}','${months[1]}') ORDER BY month))`;
  const expression = `json_array(json(${baseExpression}),json(${lockSql}),
    (SELECT count(*) FROM order_paid_cancellations WHERE order_id=${input.orderId} OR (mode='transfer' AND linked_order_id=${input.linkedOrderId})),
    (SELECT count(*) FROM order_paid_cancellations WHERE order_id=${input.linkedOrderId}))`;
  const snapshot = await readSnapshot(client, expression);
  if (
    JSON.stringify(JSON.parse(snapshot)[0]) !==
    JSON.stringify(JSON.parse(before))
  )
    throw new OrderReviewError(
      "CONFLICT",
      "The orders changed during review. Refresh the preview."
    );
  return {
    review: {
      orderId: input.orderId,
      linkedOrderId: input.linkedOrderId,
      version: await reviewHash(snapshot),
      blocked,
      sourceAmountMinor: payment?.base_amount_ils_minor ?? 0,
      actualPaidMinor: input.actualPaidMinor,
      ledgerDeltaMinor:
        -(payment?.base_amount_ils_minor ?? 0) +
        (input.mode === "transfer" && !targetConfirmed
          ? input.actualPaidMinor
          : 0),
      keyIds: keys.results.map(row => row.id),
      targetConfirmed,
      lockedMonths: locks.results.map(row => row.month),
      sourcePackage: source.items[0]?.nameEn ?? "",
      targetPackage: target.items[0]?.nameEn ?? "",
      sourcePackageAr: source.items[0]?.nameAr ?? "",
      targetPackageAr: target.items[0]?.nameAr ?? "",
    },
    expression,
    snapshot,
    source,
    target,
    payment,
    effectiveAt,
    paidAt,
    targetConfirmed,
  };
}

export async function applyPaidCancellation(
  client: D1Database,
  input: PaidCancellationInput & {
    version: string;
    confirmed: true;
    lockedPeriodConfirmed?: boolean;
  },
  actor: CancellationActor
) {
  orderIdLiteral(actor.adminId);
  checkComment(input.comment);
  if (input.confirmed !== true)
    throw new OrderReviewError(
      "BAD_REQUEST",
      "Confirm the reviewed cancellation."
    );
  const requestHash = await reviewHash(
    JSON.stringify({
      orderId: input.orderId,
      linkedOrderId: input.linkedOrderId,
      mode: input.mode,
      actualPaidMinor: input.actualPaidMinor,
      effectiveDate: input.effectiveDate,
      paidAt: input.paidAt ?? null,
      comment: input.comment.trim(),
    })
  );
  const prior = await client
    .prepare(
      "SELECT request_hash,linked_order_id FROM order_paid_cancellations WHERE order_id=?"
    )
    .bind(input.orderId)
    .first<any>();
  if (prior) {
    if (prior.request_hash !== requestHash)
      throw new OrderReviewError(
        "CONFLICT",
        "This order was cancelled using different terms."
      );
    return {
      orderId: input.orderId,
      linkedOrderId: prior.linked_order_id,
      idempotent: true,
    };
  }
  const state = await readPaidCancellation(client, input, actor);
  if (state.review.blocked.length)
    throw new OrderReviewError("CONFLICT", state.review.blocked.join(" "));
  if (input.version !== state.review.version)
    throw new OrderReviewError(
      "CONFLICT",
      "The orders changed. Refresh the cancellation preview."
    );
  if (state.review.lockedMonths.length && input.lockedPeriodConfirmed !== true)
    throw new OrderReviewError(
      "BAD_REQUEST",
      "Explicitly confirm the reviewed locked periods."
    );
  const now = new Date().toISOString(),
    comment = input.comment.trim(),
    payment = state.payment;
  const audit = JSON.stringify({
    workflowVersion: 1,
    ownerAuthorizedLockedPeriod:
      actor.financeOwner && state.review.lockedMonths.length > 0,
    sourceOrderId: input.orderId,
    linkedOrderId: input.linkedOrderId,
    actualPaidMinor: input.actualPaidMinor,
    existingFunds: true,
  });
  const statements: ReviewStatement[] = [
    {
      sql: `INSERT INTO order_review_checks(id,order_id,kind,actor_type,actor_id,review_hash,comment,created_at,valid)
      VALUES(?,?,'paid_cancellation','admin',?,?,?,?,CASE WHEN (${state.expression})=? THEN 1 ELSE 0 END)`,
      params: [
        crypto.randomUUID(),
        input.orderId,
        actor.adminId,
        input.version,
        comment,
        now,
        state.snapshot,
      ],
    },
    {
      sql: `INSERT INTO order_paid_cancellations(order_id,linked_order_id,mode,actual_paid_minor,source_ledger_id,comment,actor_admin_id,request_hash,created_at) VALUES(?,?,?,?,?,?,?,?,?)`,
      params: [
        input.orderId,
        input.linkedOrderId,
        input.mode,
        input.actualPaidMinor,
        payment.id,
        comment,
        actor.adminId,
        requestHash,
        now,
      ],
    },
    {
      sql: `INSERT INTO financial_ledger_entries(entry_type,status,effective_at,reporting_month,amount_minor,currency,base_amount_ils_minor,order_id,
      source_type,source_reference,description,reason,created_by_type,created_by_id,approved_by_type,approved_by_id,approved_at,reversal_of_entry_id,audit_metadata,transaction_purpose,created_at,exchange_rate,exchange_rate_source)
      VALUES('reversal','approved',?,?,?,?,?,?,'financial_reversal',?,?,?,'admin',?,'admin',?,?,?,?,?,?,?,?)`,
      params: [
        state.effectiveAt,
        state.effectiveAt.slice(0, 7),
        -payment.amount_minor,
        payment.currency,
        -payment.base_amount_ils_minor,
        input.orderId,
        `ledger:${payment.id}:reversal`,
        "Cancelled duplicate order allocation",
        comment,
        actor.adminId,
        actor.adminId,
        now,
        payment.id,
        audit,
        payment.transaction_purpose,
        now,
        payment.exchange_rate,
        payment.exchange_rate_source,
      ],
    },
  ];
  if (input.mode === "transfer" && !state.targetConfirmed) {
    statements.push(
      {
        sql: `INSERT INTO order_payment_confirmations(order_id,paid_at,payment_method,rationale,evidence_metadata,confirmed_by_type,confirmed_by_id,source_type,source_reference,transaction_purpose,created_at)
      VALUES(?,?,?,?,?,'admin',?,'order_payment_upgrade',?,'upgrade',?)`,
        params: [
          input.linkedOrderId,
          state.paidAt,
          state.target.order.paymentMethod,
          comment,
          JSON.stringify({
            allocationFromOrderId: input.orderId,
            existingFunds: true,
          }),
          actor.adminId,
          `order:${input.linkedOrderId}`,
          now,
        ],
      },
      {
        sql: `INSERT INTO financial_ledger_entries(entry_type,status,effective_at,reporting_month,amount_minor,currency,base_amount_ils_minor,order_id,
      source_type,source_reference,description,reason,created_by_type,created_by_id,approved_by_type,approved_by_id,approved_at,audit_metadata,transaction_purpose,created_at)
      VALUES('payment','approved',?,?,?,'ILS',?,?,'order_payment_upgrade',?,?,?,'admin',?,'admin',?,?,?,'upgrade',?)`,
        params: [
          state.paidAt,
          state.paidAt.slice(0, 7),
          input.actualPaidMinor,
          input.actualPaidMinor,
          input.linkedOrderId,
          `order:${input.linkedOrderId}`,
          "Existing upgrade payment allocated from cancelled order",
          comment,
          actor.adminId,
          actor.adminId,
          now,
          audit,
          now,
        ],
      },
      {
        sql: "UPDATE orders SET status='completed',completedAt=?,updatedAt=? WHERE id=?",
        params: [now, now, input.linkedOrderId],
      },
      {
        sql: `INSERT INTO order_status_history(order_id,user_id,previous_status,new_status,actor_type,actor_id,reason,created_at) VALUES(?,?,?,'completed','admin',?,?,?)`,
        params: [
          input.linkedOrderId,
          state.target.order.userId,
          state.target.order.status,
          actor.adminId,
          comment,
          now,
        ],
      }
    );
  }
  // This is intentionally scoped to this order and unused credentials. Never use
  // the generic customer/package cascade, which can revoke an unrelated purchase.
  statements.push(
    {
      sql: "UPDATE registrationKeys SET isActive=0,notes=coalesce(notes,'')||? WHERE orderId=? AND activatedAt IS NULL",
      params: [
        `\n[Cancelled order #${input.orderId}: ${comment}]`,
        input.orderId,
      ],
    },
    {
      sql: "UPDATE orders SET status='cancelled',updatedAt=? WHERE id=?",
      params: [now, input.orderId],
    },
    {
      sql: `INSERT INTO order_status_history(order_id,user_id,previous_status,new_status,actor_type,actor_id,reason,created_at) VALUES(?,?,?,'cancelled','admin',?,?,?)`,
      params: [
        input.orderId,
        state.source.order.userId,
        state.source.order.status,
        actor.adminId,
        comment,
        now,
      ],
    },
    {
      sql: "UPDATE order_cancellation_requests SET status='applied',resolved_at=? WHERE order_id=? AND status='pending'",
      params: [now, input.orderId],
    }
  );
  try {
    await client.batch(
      statements.map(row => client.prepare(row.sql).bind(...row.params))
    );
  } catch {
    const raced = await client
      .prepare(
        "SELECT request_hash FROM order_paid_cancellations WHERE order_id=?"
      )
      .bind(input.orderId)
      .first<any>();
    if (raced?.request_hash === requestHash)
      return {
        orderId: input.orderId,
        linkedOrderId: input.linkedOrderId,
        idempotent: true,
      };
    throw new OrderReviewError(
      "CONFLICT",
      "Cancellation was not applied. Refresh the orders, keys, payments and period locks before retrying."
    );
  }
  return {
    orderId: input.orderId,
    linkedOrderId: input.linkedOrderId,
    idempotent: false,
  };
}

export async function requestPaidCancellation(
  client: D1Database,
  orderId: number,
  comment: string,
  actor: { type: "admin" | "staff"; id: number }
) {
  orderIdLiteral(orderId);
  checkComment(comment);
  const now = new Date().toISOString();
  await client
    .prepare(
      `INSERT OR IGNORE INTO order_cancellation_requests(order_id,comment,actor_type,actor_id,created_at)
    SELECT id,?,?,?,? FROM orders WHERE id=? AND status IN ('paid','completed') AND NOT EXISTS(SELECT 1 FROM order_paid_cancellations WHERE order_id=?)`
    )
    .bind(comment.trim(), actor.type, actor.id, now, orderId, orderId)
    .run();
  const request = await client
    .prepare(
      "SELECT id,order_id,comment,status FROM order_cancellation_requests WHERE order_id=? AND status='pending'"
    )
    .bind(orderId)
    .first();
  if (!request)
    throw new OrderReviewError(
      "CONFLICT",
      "This order no longer accepts a cancellation request."
    );
  if ((request as any).comment !== comment.trim())
    throw new OrderReviewError(
      "CONFLICT",
      "A pending cancellation request already exists. Review its saved comment."
    );
  return request;
}
