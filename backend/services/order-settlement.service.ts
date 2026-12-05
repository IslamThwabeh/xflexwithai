import type { D1Database } from "@cloudflare/workers-types";
import {
  validateSettlement,
  type SettlementDecision,
} from "../../shared/orderSettlement";
import {
  commercialAmount,
  reviewHash,
  type ReviewStatement,
} from "./order-approval-review.service";

export async function readFulfillmentAuthorization(
  client: D1Database,
  orderId: number
) {
  return client
    .prepare("SELECT * FROM order_fulfillment_authorizations WHERE order_id=?")
    .bind(orderId)
    .first<{ order_id: number; id: number; authorization_kind: string }>();
}
export async function readOrderSettlement(client: D1Database, orderId: number) {
  return client
    .prepare("SELECT * FROM order_settlements WHERE order_id=?")
    .bind(orderId)
    .first<any>();
}
export async function approveOrderSettlement(
  client: D1Database,
  input: {
    order: any;
    items: any[];
    decision: SettlementDecision;
    rationale: string;
    paidAt?: string;
    actorType: "admin" | "staff";
    actorId: number;
    approvalGuard?: ReviewStatement;
  }
) {
  const { order } = input;
  const decision = validateSettlement(
    commercialAmount(order, input.items),
    input.decision
  );
  const reason = decision.reason || input.rationale.trim();
  if (
    reason.length < 5 ||
    reason.length > 500 ||
    !Number.isSafeInteger(input.actorId) ||
    input.actorId <= 0
  )
    throw Error("An approval actor and documented reason are required.");
  const identity = await reviewHash(
    JSON.stringify({
      orderId: order.id,
      ...decision,
      reason,
      paidAt: decision.received ? input.paidAt : null,
    })
  );
  const prior = await readOrderSettlement(client, order.id);
  if (prior) {
    if (prior.decision_hash !== identity)
      throw Error(
        "This order already has a different immutable approval. Review its source correction workflow."
      );
    return { settlement: prior, idempotent: true };
  }
  if (!["pending", "awaiting_confirmation", "paid"].includes(order.status))
    throw Error(
      "Only a current uncompleted order can receive a new settlement approval."
    );
  if (
    decision.received &&
    (!input.paidAt || !Number.isFinite(Date.parse(input.paidAt)))
  )
    throw Error("The actual receiving date is required for a cash payment.");
  const now = new Date().toISOString();
  const statements = [];
  if (input.approvalGuard)
    statements.push(
      client
        .prepare(input.approvalGuard.sql)
        .bind(...input.approvalGuard.params)
    );
  statements.push(
    client
      .prepare(
        `INSERT INTO order_settlement_checks(id,valid) VALUES(?,CASE WHEN EXISTS(
  SELECT 1 FROM orders WHERE id=? AND userId=? AND status=? AND updatedAt=? AND totalAmount=? AND currency=?
  AND NOT EXISTS(SELECT 1 FROM order_payment_confirmations WHERE order_id=?)
  AND NOT EXISTS(SELECT 1 FROM order_settlements WHERE order_id=?)
 ) AND ((?='admin' AND EXISTS(SELECT 1 FROM finance_owner_assignments WHERE admin_id=? AND is_active=1))
   OR (?='staff' AND EXISTS(SELECT 1 FROM userRoles WHERE userId=? AND role='finance_manager')))
 THEN 1 ELSE 0 END)`
      )
      .bind(
        crypto.randomUUID(),
        order.id,
        order.userId,
        order.status,
        order.updatedAt,
        order.totalAmount,
        order.currency,
        order.id,
        order.id,
        input.actorType,
        input.actorId,
        input.actorType,
        input.actorId
      )
  );
  statements.push(
    client
      .prepare(
        "UPDATE orders SET status='completed',completedAt=?,updatedAt=? WHERE id=?"
      )
      .bind(now, now, order.id)
  );
  if (decision.received) {
    const sourceType = `order_payment_${order.transactionPurpose}`;
    statements.push(
      client
        .prepare(
          `INSERT INTO order_payment_confirmations(order_id,paid_at,payment_method,payment_reference,rationale,
   confirmed_by_type,confirmed_by_id,source_type,source_reference,transaction_purpose,created_at)
   VALUES(?,?,?,?,?,?,?,?,?,?,?)`
        )
        .bind(
          order.id,
          input.paidAt!,
          order.paymentMethod,
          order.paymentReference ?? null,
          reason,
          input.actorType,
          input.actorId,
          sourceType,
          `order:${order.id}`,
          order.transactionPurpose,
          now
        )
    );
    statements.push(
      client
        .prepare(
          `INSERT INTO financial_ledger_entries(entry_type,status,effective_at,reporting_month,amount_minor,currency,
   base_amount_ils_minor,order_id,source_type,source_reference,payment_method,payment_reference,description,reason,
   created_by_type,created_by_id,submitted_by_type,submitted_by_id,approved_by_type,approved_by_id,approved_at,transaction_purpose,created_at)
   VALUES('payment','approved',?,?,?,'ILS',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
        )
        .bind(
          input.paidAt!,
          input.paidAt!.slice(0, 7),
          decision.received,
          decision.received,
          order.id,
          sourceType,
          `order:${order.id}`,
          order.paymentMethod,
          order.paymentReference ?? null,
          `Actual received for order #${order.id}`,
          reason,
          input.actorType,
          input.actorId,
          input.actorType,
          input.actorId,
          input.actorType,
          input.actorId,
          now,
          order.transactionPurpose,
          now
        )
    );
  }
  statements.push(
    client
      .prepare(
        `INSERT INTO order_settlements(order_id,user_id,recipient_email,kind,quoted_ils_minor,received_ils_minor,waived_ils_minor,
  reason,actor_type,actor_id,approved_at,source_updated_at,decision_hash)
  SELECT o.id,o.userId,lower(trim(CASE WHEN o.isGift=1 THEN o.giftEmail ELSE u.email END)),?,?,?,?,?,?,?,?,?,?
  FROM orders o JOIN users u ON u.id=o.userId WHERE o.id=?`
      )
      .bind(
        decision.kind,
        decision.quote,
        decision.received,
        decision.waived,
        reason,
        input.actorType,
        input.actorId,
        now,
        order.updatedAt,
        identity,
        order.id
      )
  );
  statements.push(
    client
      .prepare(
        `INSERT INTO order_status_history(order_id,user_id,previous_status,new_status,actor_type,actor_id,reason,created_at)
    VALUES(?,?,?,'completed',?,?,?,?)`
      )
      .bind(
        order.id,
        order.userId,
        order.status,
        input.actorType,
        input.actorId,
        `اعتماد الطلب: المستلم ${(decision.received / 100).toFixed(2)} ₪، المتنازل عنه ${(decision.waived / 100).toFixed(2)} ₪ — ${reason}`,
        now
      )
  );
  try {
    await client.batch(statements);
  } catch (error) {
    const raced = await readOrderSettlement(client, order.id);
    if (raced?.decision_hash === identity)
      return { settlement: raced, idempotent: true };
    throw error;
  }
  return {
    settlement: await readOrderSettlement(client, order.id),
    idempotent: false,
  };
}
