import type { D1Database } from "@cloudflare/workers-types";
import { TRPCError } from "@trpc/server";
import {
  balance,
  commercialQuote,
  offerStart,
  offerEnd,
  balanceDeadline,
} from "../../shared/comprehensiveOffer";
import { getCheckoutInvoiceAmounts } from "../../shared/checkoutPricing";
import {
  readOrderApprovalReview,
  approvalReviewGuard,
  type ReviewStatement,
} from "./order-approval-review.service";

type Actor = { actorType: "admin" | "staff"; actorId: number };
type Deposit = {
  amount: number;
  paidAt: string;
  bankRef: string;
  reason: string;
  actor: string;
  proof: string | null;
};
type Decision = {
  approved: number;
  reason: string;
  actor: string;
  createdAt: string;
};
function reject(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}
export function currentPackage<T extends { slug: string }>(pkg: T) {
  if (pkg.slug !== "comprehensive" || new Date().toISOString() < offerStart)
    return pkg;
  return {
    ...pkg,
    price: commercialQuote(false).amount,
    upgradePrice: commercialQuote(true).amount,
    renewalPrice: 35000,
    currency: "ILS",
  } as T;
}
export async function booking(client: D1Database, id: number, userId?: number) {
  const row = await client
    .prepare(
      `SELECT o.id,o.userId,o.updatedAt,o.paymentProofUrl,o.isUpgrade,o.status,
 (SELECT count(*) FROM financial_ledger_entries l WHERE l.order_id=o.id AND l.status='approved' AND (l.entry_type<>'payment' OR substr(l.source_reference,1,8)<>'deposit:')) AS corrections
 FROM orders o JOIN orderItems i ON i.orderId=o.id JOIN packages p ON p.id=i.packageId
 WHERE o.id=? AND p.slug='comprehensive' AND o.transactionPurpose=CASE WHEN o.isUpgrade=1 THEN 'upgrade' ELSE 'new_sale' END
 AND o.status IN ('pending','awaiting_confirmation','paid') AND o.paymentMethod='bank_transfer'
 AND (SELECT count(*) FROM orderItems WHERE orderId=o.id)=1`
    )
    .bind(id)
    .first<{
      id: number;
      userId: number;
      isUpgrade: number;
      updatedAt: string;
      paymentProofUrl: string | null;
      corrections: number;
    }>();
  if (!row || (userId != null && row.userId !== userId)) return null;
  if (row.corrections)
    reject("Payment corrections must be reconciled before continuing.");
  const [ds, ex] = await client.batch([
    client
      .prepare(
        "SELECT amount,paid_at paidAt,bank_ref bankRef,reason,actor_type||':'||actor_id actor,proof FROM comprehensive_deposits WHERE order_id=? ORDER BY paid_at,id"
      )
      .bind(id),
    client
      .prepare(
        "SELECT approved,reason,actor_type||':'||actor_id actor,created_at createdAt FROM comprehensive_exceptions WHERE order_id=?"
      )
      .bind(id),
  ]);
  const entries = ds.results as Deposit[],
    decision = (ex.results as Decision[])[0] ?? null;
  return {
    row,
    entries,
    decision,
    ...balance(!!row.isUpgrade, entries, !!decision?.approved),
  };
}
type Booking = NonNullable<Awaited<ReturnType<typeof booking>>>;
function protection(b: Booking): ReviewStatement {
  return {
    sql: `INSERT INTO comprehensive_checks(id,ok) SELECT ?,EXISTS(SELECT 1 FROM orders o WHERE o.id=? AND o.updatedAt IS ? AND o.status IN ('pending','awaiting_confirmation','paid')
 AND (SELECT count(*) FROM comprehensive_deposits WHERE order_id=o.id)=?
 AND (SELECT count(*) FROM financial_ledger_entries WHERE order_id=o.id AND status='approved')=?
 AND (SELECT approved FROM comprehensive_exceptions WHERE order_id=o.id) IS ?
 AND NOT EXISTS(SELECT 1 FROM order_payment_confirmations WHERE order_id=o.id))`,
    params: [
      crypto.randomUUID(),
      b.row.id,
      b.row.updatedAt,
      b.entries.length,
      b.entries.length,
      b.decision?.approved ?? null,
    ],
  };
}
export async function recordBooking(
  client: D1Database,
  input: {
    id: number;
    reason: string;
    approved?: boolean;
    amount?: number;
    paidAt?: string;
    bankRef?: string;
    reviewVersion?: string;
  },
  actor: Actor
) {
  const b = await booking(client, input.id);
  if (!b) reject("Refresh the pending Comprehensive order.");
  const { actorType, actorId } = actor,
    guard = protection(b),
    stmts = [client.prepare(guard.sql).bind(...guard.params)];
  if (input.approved !== undefined) {
    if (
      b.decision ||
      !b.decemberPaid ||
      b.decemberPaid >= b.minimum ||
      b.now >= balanceDeadline
    )
      reject("This exception is not available.");
    stmts.push(
      client
        .prepare(
          "INSERT INTO comprehensive_exceptions(order_id,amount,approved,reason,actor_type,actor_id,created_at) VALUES(?,?,?,?,?,?,?)"
        )
        .bind(
          input.id,
          b.decemberPaid,
          +input.approved,
          input.reason,
          actorType,
          actorId,
          b.now
        )
    );
  } else {
    const { amount, paidAt, bankRef } = input;
    if (!amount || !paidAt || !bankRef || paidAt < offerStart || paidAt > b.now)
      reject("Check the deposit time.");
    if (b.entries.some(e => e.paidAt === paidAt && e.amount === amount))
      reject("This transfer is already recorded.");
    const next = balance(
      !!b.row.isUpgrade,
      [...b.entries, { paidAt, amount }],
      !!b.decision?.approved,
      b.now
    );
    if (next.remaining <= 0)
      reject("Use full payment approval for the final transfer.");
    const state = await readOrderApprovalReview(client, input.id);
    if (
      state.review.blocked.length ||
      input.reviewVersion !== state.review.version
    )
      reject("Review the latest duplicate-order checks.");
    const review = approvalReviewGuard(
      {
        orderId: input.id,
        ...actor,
        version: state.review.version,
        comment: input.reason,
      },
      state
    );
    stmts.push(
      client.prepare(review.sql).bind(...review.params),
      client
        .prepare(
          `INSERT INTO comprehensive_deposits(order_id,amount,paid_at,bank_ref,proof,reason,actor_type,actor_id,created_at)
 VALUES(?,?,?,?,?,?,?,?,?)`
        )
        .bind(
          input.id,
          amount,
          paidAt,
          bankRef,
          b.row.paymentProofUrl,
          input.reason,
          actorType,
          actorId,
          b.now
        )
    );
  }
  await client.batch(stmts);
}
export async function finalTransfer(
  client: D1Database,
  order: { id: number; totalAmount: number; currency: string },
  amount: number,
  paidAt: string
) {
  const b = await booking(client, order.id);
  if (!b || !amount || paidAt > b.now || !Number.isSafeInteger(amount))
    reject("Verify the actual bank transfer time and amount.");
  if (paidAt < offerStart)
    reject("Pre-December transfers require historical reconciliation.");
  if (b.entries.some(e => e.paidAt === paidAt && e.amount === amount))
    reject(
      "The same amount and transfer time are already recorded. Verify the bank evidence."
    );
  const q = balance(
    !!b.row.isUpgrade,
    [...b.entries, { amount, paidAt }],
    !!b.decision?.approved,
    b.now
  );
  if (q.remaining !== 0)
    reject(
      "Final transfer must be ₪" +
        ((q.due - b.paid) / 100).toFixed(2) +
        ". Record partial transfers separately."
    );
  const { subtotal, vatRate, vatAmount, totalAmount, discountAmount } =
    getCheckoutInvoiceAmounts(q.due, 0);
  const statements: ReviewStatement[] = [
    protection(b),
    {
      sql: "INSERT INTO comprehensive_settled_prices VALUES(?,?,?,?,?,?,?)",
      params: [
        order.id,
        q.due,
        +q.reserved,
        b.paid,
        order.totalAmount,
        order.currency,
        b.now,
      ],
    },
    {
      sql: "UPDATE orderItems SET currency='ILS',priceAtPurchase=? WHERE orderId=?",
      params: [q.due, order.id],
    },
  ];
  return {
    invoice: {
      currency: "ILS",
      subtotal,
      discountAmount,
      vatRate,
      vatAmount,
      totalAmount,
    },
    statements,
    paidAt: [paidAt, ...b.entries.map(d => d.paidAt)].sort().at(-1)!,
    transferAt: paidAt,
  };
}

// Fulfill the recipient only. An existing subscription or a suspended account must not be replaced.
export const grantCopierSql = `INSERT INTO trade_copier_subscriptions(user_id,order_id,status,service_key,amount_ils_minor,access_days,created_by_type,created_by_id,created_at,updated_at)
 SELECT u.id,o.id,'awaiting_external_link',CASE WHEN coalesce(s.reserved,c.paid_at<?) THEN 'december_gift' ELSE 'comprehensive' END,
 0,365,'system',o.id,?,? FROM orders o JOIN order_payment_confirmations c ON c.order_id=o.id
 JOIN orderItems i ON i.orderId=o.id JOIN packages p ON p.id=i.packageId
 JOIN users u ON (coalesce(o.isGift,0)=0 AND u.id=o.userId) OR (o.isGift=1 AND lower(trim(u.email))=lower(trim(o.giftEmail)))
 LEFT JOIN comprehensive_settled_prices s ON s.order_id=o.id
 WHERE o.id=? AND p.slug='comprehensive' AND o.status='completed' AND o.transactionPurpose IN ('new_sale','upgrade')
 AND c.paid_at>=? AND c.paid_at<=?
 AND NOT EXISTS(SELECT 1 FROM account_refunds WHERE order_id=o.id)
 AND NOT EXISTS(SELECT 1 FROM order_settlements WHERE order_id=o.id)
 AND (SELECT sum(l.base_amount_ils_minor) FROM financial_ledger_entries l WHERE l.order_id=o.id AND l.status='approved')=
 coalesce(s.total,CASE WHEN o.isUpgrade=1 THEN 100000 ELSE 170000 END)
 AND (s.total IS NOT NULL OR c.paid_at<?)
 AND NOT EXISTS(SELECT 1 FROM trade_copier_subscriptions t WHERE t.order_id=o.id OR (t.user_id=u.id AND t.status IN ('pending_payment','active','suspended','awaiting_external_link'))) AND (o.isGift IS NOT 1 OR (SELECT count(*) FROM users WHERE lower(trim(email))=lower(trim(o.giftEmail)))=1)
 LIMIT 1`;
export function grantCopier(client: D1Database, id: number) {
  const now = new Date().toISOString();
  return client
    .prepare(grantCopierSql)
    .bind(offerEnd, now, now, id, offerStart, now, offerEnd);
}
export async function retryIncludedCopiers(client: D1Database) {
  const pending = await client
    .prepare(
      "SELECT order_id FROM copier_pending_grants ORDER BY checked_at,order_id LIMIT 10"
    )
    .all<{ order_id: number }>();
  for (const { order_id: id } of pending.results) {
    await client.batch([
      grantCopier(client, id),
      client
        .prepare(
          `DELETE FROM copier_pending_grants WHERE order_id=? AND EXISTS(
      SELECT 1 FROM orders o LEFT JOIN users u ON u.id=o.userId WHERE o.id=? AND (o.status IN ('cancelled','refunded')
       OR EXISTS(SELECT 1 FROM trade_copier_subscriptions t JOIN users r ON r.id=t.user_id WHERE t.status IN ('active','suspended','awaiting_external_link')
       AND (t.user_id=o.userId AND coalesce(o.isGift,0)=0 OR o.isGift=1 AND lower(trim(o.giftEmail))=lower(trim(r.email))))))`
        )
        .bind(id, id),
      client
        .prepare(
          "UPDATE copier_pending_grants SET checked_at=? WHERE order_id=?"
        )
        .bind(new Date().toISOString(), id),
    ]);
  }
}
export async function renewCopiers(
  client: D1Database,
  now = new Date().toISOString()
) {
  const rows = await client
    .prepare(
      `SELECT t.id,t.ends_at FROM trade_copier_subscriptions t JOIN orders o ON o.id=t.order_id
 WHERE t.status='active' AND t.ends_at<=? AND o.status='completed' AND t.external_linked_at IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM account_refunds WHERE order_id=o.id)
 AND NOT EXISTS(SELECT 1 FROM copier_renewal_policy WHERE subscription_id IN (0,t.id) AND enabled=0)
 ORDER BY t.ends_at LIMIT 40`
    )
    .bind(now)
    .all<{ id: number; ends_at: string }>();
  for (const row of rows.results) {
    const end = new Date(
      Date.parse(row.ends_at) + 365 * 86400000
    ).toISOString();
    await client.batch([
      client
        .prepare(
          `UPDATE trade_copier_subscriptions SET ends_at=?,updated_at=? WHERE id=? AND status='active' AND ends_at=?
 AND NOT EXISTS(SELECT 1 FROM copier_renewal_policy WHERE subscription_id IN (0,?) AND enabled=0)
 AND EXISTS(SELECT 1 FROM orders o WHERE o.id=trade_copier_subscriptions.order_id AND o.status='completed' AND NOT EXISTS(SELECT 1 FROM account_refunds WHERE order_id=o.id))`
        )
        .bind(end, now, row.id, row.ends_at, row.id),
      client
        .prepare(
          "INSERT INTO copier_term_events(subscription_id,action,actor,previous_end,new_end,created_at) SELECT ?,'renew','system',?,?,? WHERE changes()=1"
        )
        .bind(row.id, row.ends_at, end, now),
    ]);
  }
}
