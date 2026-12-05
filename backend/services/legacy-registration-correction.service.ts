import type { D1Database } from "@cloudflare/workers-types";
import {
  orderSnapshotExpression,
  readSnapshot,
  reviewHash,
} from "./order-approval-review.service";
/** Owner-only, no cash movement. Preserve originals and append their exact reversal. */
export async function correctLegacyRegistration(
  client: D1Database,
  input: {
    orderId: number;
    ledgerId: number;
    adminId: number;
    reason: string;
    lockedPeriodAcknowledged: boolean;
  }
) {
  const prior = await client
    .prepare("SELECT * FROM order_settlements WHERE order_id=?")
    .bind(input.orderId)
    .first<any>();
  if (prior) {
    if (prior.kind !== "legacy_registration")
      throw Error("A different settlement already exists");
    return { idempotent: true };
  }
  if (input.reason.trim().length < 5)
    throw Error("Document the owner-confirmed no-payment correction.");
  const root = await client
    .prepare(
      "SELECT * FROM financial_ledger_entries WHERE id=? AND order_id=? AND entry_type='payment' AND status='approved'"
    )
    .bind(input.ledgerId, input.orderId)
    .first<any>();
  if (!root || root.base_amount_ils_minor <= 0)
    throw Error("The approved original receipt could not be verified");
  const expression = orderSnapshotExpression(input.orderId),
    snapshot = await readSnapshot(client, expression),
    facts = JSON.parse(snapshot);
  const access =
    typeof facts.access === "string" ? JSON.parse(facts.access) : facts.access;
  if (
    facts.ledger.length !== 1 ||
    facts.refunds ||
    facts.retired ||
    facts.linkedCorrections ||
    access.some((n: number) => n > 0) ||
    facts.keys.some((k: any[]) => k[3] != null)
  )
    throw Error(
      "This source has conflicting cash or access history; use its dedicated correction review"
    );
  const locked = await client
    .prepare("SELECT month FROM financial_period_locks WHERE month=?")
    .bind(root.reporting_month)
    .first();
  if (locked && !input.lockedPeriodAcknowledged)
    throw Error(
      "The owner must explicitly acknowledge the original locked period"
    );
  const now = new Date().toISOString(),
    reason = input.reason.trim(),
    hash = await reviewHash(snapshot);
  await client.batch([
    client
      .prepare(
        `INSERT INTO order_settlement_checks(id,valid) VALUES(?,CASE WHEN (${expression})=?
   AND EXISTS(SELECT 1 FROM finance_owner_assignments WHERE admin_id=? AND is_active=1)
   AND EXISTS(SELECT 1 FROM financial_period_locks WHERE month=?)=? THEN 1 ELSE 0 END)`
      )
      .bind(
        crypto.randomUUID(),
        snapshot,
        input.adminId,
        root.reporting_month,
        Number(!!locked)
      ),
    client
      .prepare(
        `INSERT INTO financial_ledger_entries(entry_type,status,effective_at,reporting_month,amount_minor,currency,base_amount_ils_minor,
   order_id,source_type,source_reference,description,reason,created_by_type,created_by_id,submitted_by_type,submitted_by_id,
   approved_by_type,approved_by_id,approved_at,reversal_of_entry_id,audit_metadata,transaction_purpose,created_at)
   SELECT 'reversal','approved',effective_at,reporting_month,-amount_minor,currency,-base_amount_ils_minor,order_id,
   'financial_reversal',?,'Nonfinancial legacy registration correction',?,'admin',?,'admin',?,'admin',?,?,id,?,transaction_purpose,?
   FROM financial_ledger_entries WHERE id=?`
      )
      .bind(
        `ledger:${root.id}:reversal`,
        reason,
        input.adminId,
        input.adminId,
        input.adminId,
        now,
        JSON.stringify({
          workflowVersion: 1,
          ownerAuthorizedLockedPeriod: !!locked,
          originalLedgerEntryId: root.id,
        }),
        now,
        root.id
      ),
    client
      .prepare(
        "UPDATE registrationKeys SET isActive=0 WHERE orderId=? AND activatedAt IS NULL"
      )
      .bind(input.orderId),
    client
      .prepare(
        `INSERT INTO order_settlements(order_id,user_id,recipient_email,kind,quoted_ils_minor,received_ils_minor,waived_ils_minor,reason,
   actor_type,actor_id,approved_at,source_updated_at,decision_hash,reversal_ledger_id)
   SELECT o.id,o.userId,lower(trim(CASE WHEN o.isGift=1 THEN o.giftEmail ELSE u.email END)),'legacy_registration',?,0,?,?,'admin',?,?,o.updatedAt,?,
   (SELECT id FROM financial_ledger_entries WHERE reversal_of_entry_id=?) FROM orders o JOIN users u ON u.id=o.userId WHERE o.id=?`
      )
      .bind(
        root.base_amount_ils_minor,
        root.base_amount_ils_minor,
        reason,
        input.adminId,
        now,
        hash,
        root.id,
        input.orderId
      ),
    client
      .prepare(
        `INSERT INTO order_status_history(order_id,user_id,previous_status,new_status,actor_type,actor_id,reason,created_at)
   SELECT id,userId,status,status,'admin',?,?,? FROM orders WHERE id=?`
      )
      .bind(input.adminId, reason, now, input.orderId),
  ]);
  return { idempotent: false };
}
