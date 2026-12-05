import type { D1Database } from "@cloudflare/workers-types";
import { getOrderDisplayTotalIls } from "../../shared/orderPricing";
import { getLivePackagePurchaseTierForLatestPackage } from "./live-package.service";

export class OrderReviewError extends Error {
  constructor(
    public readonly code:
      | "BAD_REQUEST"
      | "CONFLICT"
      | "FORBIDDEN"
      | "NOT_FOUND",
    message: string
  ) {
    super(message);
  }
}
export type ReviewStatement = {
  sql: string;
  params: (string | number | null)[];
};
export const orderIdLiteral = (id: number) => {
  if (!Number.isSafeInteger(id) || id <= 0)
    throw new OrderReviewError("BAD_REQUEST", "Use a valid order number.");
  return String(id);
};
export async function reviewHash(value: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
    )
  )
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}
// Used both for the read preview and the transaction's CHECK guard. No secret key
// values are selected, persisted in the audit, or returned to the client.
export function orderSnapshotExpression(orderId: number): string {
  const id = orderIdLiteral(orderId);
  return `json_object('order',(SELECT json_array(id,userId,status,updatedAt,paymentProofUrl,paymentReference,totalAmount,currency,
    isGift,giftEmail,isUpgrade,upgradeFromPackageId,transactionPurpose,termsAcceptedAt,termsAcceptedVersion,createdAt) FROM orders WHERE id=${id}),
    'items',(SELECT json_group_array(json_array(i.id,i.itemType,i.packageId,i.courseId,i.priceAtPurchase,i.currency,i.transactionPurpose,p.slug,p.packageType)) FROM orderItems i LEFT JOIN packages p ON p.id=i.packageId WHERE i.orderId=${id} ORDER BY i.id),
    'keys',(SELECT json_group_array(json_array(id,packageId,isActive,activatedAt,email,entitlementDays,expiresAt)) FROM (SELECT * FROM registrationKeys WHERE orderId=${id} ORDER BY id)),
    'authorizations',(SELECT json_group_array(json_array(id,authorization_kind)) FROM order_fulfillment_authorizations WHERE order_id=${id}),
    'payments',(SELECT json_group_array(json_array(id,paid_at,payment_reference,transaction_purpose)) FROM (SELECT * FROM order_payment_confirmations WHERE order_id=${id} ORDER BY id)),
    'ledger',(SELECT json_group_array(json_array(id,entry_type,status,amount_minor,currency,base_amount_ils_minor,effective_at,transaction_purpose,reversal_of_entry_id)) FROM (SELECT * FROM financial_ledger_entries WHERE order_id=${id} ORDER BY id)),
    'access',json_array((SELECT count(*) FROM packageSubscriptions WHERE orderId=${id}),(SELECT count(*) FROM live_package_entitlements WHERE orderId=${id}),
      (SELECT count(*) FROM trade_copier_subscriptions WHERE order_id=${id}),
      (SELECT count(*) FROM enrollments WHERE registrationKeyId IN (SELECT id FROM registrationKeys WHERE orderId=${id})),
      (SELECT count(*) FROM recommendationSubscriptions WHERE registrationKeyId IN (SELECT id FROM registrationKeys WHERE orderId=${id}))),
    'refunds',(SELECT count(*) FROM account_refunds WHERE order_id=${id} OR registration_key_id IN (SELECT id FROM registrationKeys WHERE orderId=${id})),
    'linkedCorrections',(SELECT count(*) FROM financial_ledger_entries child JOIN financial_ledger_entries parent ON parent.order_id=${id}
      AND (child.reversal_of_entry_id=parent.id OR child.source_reference LIKE 'ledger:'||parent.id||':%')),
    'recipient',(SELECT json_array(u.email,o.giftEmail,o.isGift) FROM orders o JOIN users u ON u.id=o.userId WHERE o.id=${id}),
    'retired',(SELECT count(*) FROM order_retirements WHERE order_id=${id}))`;
}
export async function readSnapshot(client: D1Database, expression: string) {
  const row = await client
    .prepare(`SELECT ${expression} AS snapshot`)
    .first<{ snapshot: string }>();
  if (!row)
    throw new OrderReviewError(
      "CONFLICT",
      "Order review could not be completed. Refresh and retry."
    );
  return row.snapshot;
}
export async function readReviewOrder(client: D1Database, id: number) {
  orderIdLiteral(id);
  const order = await client
    .prepare(
      `SELECT o.*,lower(trim(CASE WHEN o.isGift=1 THEN o.giftEmail ELSE u.email END)) AS recipient
    FROM orders o JOIN users u ON u.id=o.userId WHERE o.id=?`
    )
    .bind(id)
    .first<any>();
  if (!order) throw new OrderReviewError("NOT_FOUND", "Order not found.");
  const items = await client
    .prepare(
      `SELECT i.*,p.slug,p.packageType,p.nameEn,p.nameAr FROM orderItems i
    LEFT JOIN packages p ON p.id=i.packageId WHERE i.orderId=? ORDER BY i.id LIMIT 11`
    )
    .bind(id)
    .all<any>();
  if (!items.success || items.results.length > 10)
    throw new OrderReviewError(
      "CONFLICT",
      "The complete order items need review."
    );
  return { order, items: items.results };
}
export async function liveOrderQuote(
  client: D1Database,
  order: any,
  excludedOrderId = 0
) {
  const latest = await client
    .prepare(
      `SELECT p.id,p.slug FROM orders o JOIN orderItems i ON i.orderId=o.id JOIN packages p ON p.id=i.packageId
    WHERE o.userId=? AND o.id<>? AND coalesce(o.isGift,0)=0 AND o.status IN ('paid','completed') AND p.slug IN ('basic','comprehensive')
      AND coalesce(o.completedAt,o.updatedAt,o.createdAt)<=? ORDER BY coalesce(o.completedAt,o.updatedAt,o.createdAt) DESC,o.id DESC,i.id DESC LIMIT 1`
    )
    .bind(order.userId, excludedOrderId, order.createdAt)
    .first<{ id: number; slug: "basic" | "comprehensive" }>();
  return {
    ...getLivePackagePurchaseTierForLatestPackage(latest?.slug),
    upgradeFromPackageId: latest?.id ?? null,
  };
}
export function commercialAmount(order: any, items: any[]) {
  return Math.round(
    getOrderDisplayTotalIls({
      totalAmount: order.totalAmount,
      currency: order.currency,
      packageSlug: items.length === 1 ? items[0].slug : null,
      isUpgrade: !!order.isUpgrade,
    }) * 100
  );
}
function approvalContextExpression(
  orderId: number,
  userId: number,
  recipient: string
) {
  const id = orderIdLiteral(orderId),
    uid = orderIdLiteral(userId);
  // The normalized recipient is returned by SQLite, never supplied by the browser.
  const email = "'" + recipient.replace(/'/g, "''") + "'";
  const owner = `((coalesce(o.isGift,0)=0 AND o.userId IN (SELECT id FROM users WHERE lower(trim(email))=${email})) OR (o.isGift=1 AND lower(trim(o.giftEmail))=${email}))`;
  return `json_object('source',json(${orderSnapshotExpression(orderId)}),'candidates',
    (SELECT json_group_array(json_array(id,status,updatedAt,createdAt,completedAt,totalAmount,currency,isUpgrade,upgradeFromPackageId,transactionPurpose,isGift,giftEmail,paymentProofUrl,paymentReference))
      FROM (SELECT o.* FROM orders o WHERE o.id<>${id} AND ${owner} AND o.status IN ('pending','awaiting_confirmation','paid','completed') ORDER BY o.id DESC LIMIT 201)),
    'candidateItems',(SELECT json_group_array(json_array(id,orderId,packageId,itemType,transactionPurpose,slug,packageType)) FROM (SELECT i.*,p.slug,p.packageType FROM orderItems i
      JOIN orders o ON o.id=i.orderId LEFT JOIN packages p ON p.id=i.packageId WHERE o.id<>${id} AND ${owner} AND o.status IN ('pending','awaiting_confirmation','paid','completed') ORDER BY i.id DESC LIMIT 2001)),
    'history',json_array((SELECT count(*) FROM registrationKeys WHERE lower(trim(email))=${email} AND packageId IS NOT NULL AND activatedAt IS NOT NULL),
      (SELECT count(*) FROM packageSubscriptions s JOIN users u ON u.id=s.userId WHERE lower(trim(u.email))=${email}),
      (SELECT count(*) FROM lexaiSubscriptions s JOIN users u ON u.id=s.userId WHERE lower(trim(u.email))=${email}),
      (SELECT count(*) FROM recommendationSubscriptions s JOIN users u ON u.id=s.userId WHERE lower(trim(u.email))=${email}),
      (SELECT count(*) FROM live_package_entitlements s JOIN users u ON u.id=s.userId WHERE lower(trim(u.email))=${email})))`;
}
export async function readOrderApprovalReview(
  client: D1Database,
  orderId: number
) {
  const before = await readSnapshot(client, orderSnapshotExpression(orderId));
  const { order, items } = await readReviewOrder(client, orderId);
  if (!order.recipient)
    throw new OrderReviewError(
      "CONFLICT",
      "The activation recipient must be corrected first."
    );
  const expression = approvalContextExpression(
    orderId,
    order.userId,
    order.recipient
  );
  const snapshot = await readSnapshot(client, expression),
    context = JSON.parse(snapshot);
  const source =
      typeof context.source === "string"
        ? JSON.parse(context.source)
        : context.source,
    history = context.history;
  if (JSON.stringify(source) !== JSON.stringify(JSON.parse(before)))
    throw new OrderReviewError(
      "CONFLICT",
      "The order changed during review. Refresh and retry."
    );
  const recovery =
    (source.authorizations?.length ?? 0) > 0 && order.status === "completed";
  const candidates = await client
    .prepare(
      `SELECT o.id,o.status,o.createdAt,o.completedAt,o.transactionPurpose,
    (SELECT group_concat(p.nameEn,' / ') FROM orderItems i JOIN packages p ON p.id=i.packageId WHERE i.orderId=o.id) AS packageName,
    EXISTS(SELECT 1 FROM orderItems i JOIN orderItems src ON src.orderId=? AND src.packageId=i.packageId WHERE i.orderId=o.id) AS samePackage,
    (length(trim(coalesce(o.paymentProofUrl,'')))>0 AND o.paymentProofUrl=(SELECT paymentProofUrl FROM orders WHERE id=?)) AS sameProof,
    (length(trim(coalesce(o.paymentReference,'')))>0 AND trim(o.paymentReference)=trim((SELECT paymentReference FROM orders WHERE id=?))) AS sameReference
    FROM orders o WHERE o.id<>? AND o.status IN ('pending','awaiting_confirmation','paid','completed') AND
      ((coalesce(o.isGift,0)=0 AND o.userId IN (SELECT id FROM users WHERE lower(trim(email))=?)) OR (o.isGift=1 AND lower(trim(o.giftEmail))=?))
    ORDER BY sameReference DESC,sameProof DESC,samePackage DESC,o.id DESC LIMIT 21`
    )
    .bind(orderId, orderId, orderId, orderId, order.recipient, order.recipient)
    .all<any>();
  if (!candidates.success)
    throw new OrderReviewError(
      "CONFLICT",
      "Related orders could not be verified."
    );
  const blocked: string[] = [];
  if (context.candidates.length > 200 || context.candidateItems.length > 2000)
    blocked.push(
      "The complete related order history requires a separate review."
    );
  if (!recovery) {
    if (!["pending", "awaiting_confirmation", "paid"].includes(order.status))
      blocked.push("This order is not awaiting approval.");
    if (
      items.some(i => i.packageType !== "live") &&
      order.transactionPurpose === "new_sale" &&
      !order.isUpgrade &&
      history.slice(0, 4).some((count: number) => count > 0)
    )
      blocked.push(
        "This recipient already has package or service history. A fresh package key would be blocked. Review renewal or upgrade instead."
      );
    if (items.some(i => i.packageType === "live") && history[4] > 0)
      blocked.push(
        "This recipient already has Live Package history for the cohort."
      );
    if (items.some(i => i.packageType === "live")) {
      const quote = await liveOrderQuote(client, order);
      if (
        order.isGift ||
        commercialAmount(order, items) !== quote.price ||
        !!order.isUpgrade !== (quote.tier !== "newSubscriber") ||
        (order.isUpgrade &&
          order.upgradeFromPackageId !== quote.upgradeFromPackageId)
      )
        blocked.push(
          "The Live upgrade eligibility or recorded quote needs correction."
        );
    }
  }
  const warnings = candidates.results
    .slice(0, 20)
    .filter(row => row.samePackage || row.sameProof || row.sameReference);
  if ((await readSnapshot(client, expression)) !== snapshot)
    throw new OrderReviewError(
      "CONFLICT",
      "Related orders changed during review. Refresh and retry."
    );
  return {
    review: {
      orderId,
      version: await reviewHash(snapshot),
      recovery,
      blocked,
      warnings,
      hasMore: candidates.results.length > 20,
      expectedAmountIlsMinor: commercialAmount(order, items),
    },
    expression,
    snapshot,
  };
}
export function approvalReviewGuard(
  input: {
    orderId: number;
    actorType: "admin" | "staff";
    actorId: number;
    version: string;
    comment: string;
  },
  state: { expression: string; snapshot: string }
): ReviewStatement {
  return {
    sql: `INSERT INTO order_review_checks(id,order_id,kind,actor_type,actor_id,review_hash,comment,created_at,valid)
    VALUES(?,?,'approval',?,?,?,?,?,CASE WHEN (${state.expression})=? THEN 1 ELSE 0 END)`,
    params: [
      crypto.randomUUID(),
      input.orderId,
      input.actorType,
      input.actorId,
      input.version,
      input.comment,
      new Date().toISOString(),
      state.snapshot,
    ],
  };
}
