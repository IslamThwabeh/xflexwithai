import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/d1";
import {
  commercialQuote,
  balance,
  transferInstant,
  offerStart,
  offerEnd,
  balanceDeadline,
} from "../shared/comprehensiveOffer";
import {
  retryIncludedCopiers,
  booking,
  recordBooking,
  finalTransfer,
  renewCopiers,
  grantCopier,
} from "../backend/services/comprehensive.service";
import {
  readOrderApprovalReview,
  approvalReviewGuard,
} from "../backend/services/order-approval-review.service";
import { paidOrderReviewDatabase } from "./fixtures/paidOrderReviewDatabase";
import { confirmOrderPayment } from "../backend/db";
const dec = "2026-12-31T21:59:59.000Z",
  jan = "2027-01-31T21:59:59.000Z",
  feb = "2027-02-02T00:00:00.000Z";
const actor = { actorType: "admin" as const, actorId: 1 };
afterEach(() => {
  vi.useRealTimers();
});
describe("Comprehensive reservations", () => {
  it("uses Palestine calendar boundaries, not device dates", () => {
    expect(transferInstant("2026-12-01T00:00")).toBe(offerStart);
    expect(transferInstant("2027-01-01T00:00")).toBe(offerEnd);
    expect(transferInstant("2027-02-01T00:00")).toBe(balanceDeadline);
    expect(commercialQuote(false, dec).amount).toBe(170000);
    expect(commercialQuote(true, offerEnd).amount).toBe(180000);
    expect(commercialQuote(false, offerEnd).amount).toBe(250000);
  });
  for (const up of [false, true])
    it("half, exception, delayed approvals and expiry " + up, () => {
      const half = up ? 50000 : 85000,
        rows = [{ paidAt: dec, amount: half - 1 }];
      expect(balance(up, rows, false, jan).reserved).toBe(false);
      expect(balance(up, rows, true, jan).reserved).toBe(true);
      rows.push({ paidAt: dec, amount: 1 });
      expect(balance(up, rows, false, jan).remaining).toBe(half);
      expect(balance(up, rows, false, balanceDeadline).remaining).toBe(
        half + 80000
      );
      expect(
        balance(up, [...rows, { paidAt: jan, amount: half }], false, feb)
          .remaining
      ).toBe(0);
      expect(
        balance(up, [{ paidAt: offerEnd, amount: half }], true, jan).reserved
      ).toBe(false);
      expect(() => balance(up, rows, false, offerStart)).toThrow();
    });
  async function setup() {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(jan));
    const c = await paidOrderReviewDatabase();
    const migration = (name: string) =>
      readFileSync("database/migrations/" + name, "utf8");
    const copier = migration("129_trade_copier_service.sql");
    await c.exec(`DROP TABLE trade_copier_subscriptions;
  ${copier.slice(copier.indexOf("CREATE TABLE IF NOT EXISTS trade_copier_subscriptions"), copier.lastIndexOf("INSERT OR IGNORE INTO schema_migrations"))}
  ALTER TABLE account_refunds ADD COLUMN created_at TEXT;
  ALTER TABLE orders ADD COLUMN subtotal INTEGER;
  ALTER TABLE orders ADD COLUMN discountAmount INTEGER;
  ALTER TABLE orders ADD COLUMN vatAmount INTEGER;
  ALTER TABLE orders ADD COLUMN vatRate INTEGER;
  UPDATE orders SET userId=8,isUpgrade=0,isGift=0,paymentMethod='bank_transfer',status='pending',transactionPurpose='new_sale',currency='ILS',totalAmount=170000 WHERE id=53;
  UPDATE orderItems SET packageId=1,transactionPurpose='new_sale' WHERE orderId=53;
  ${migration("153_comprehensive_transfers.sql")}
  ${migration("154_copier_inclusion.sql")}`);
    return c;
  }
  it("reprices unpaid December orders, protects credits, and blocks erroneous or unpaid access", async () => {
    const c = await setup();
    const order = await c
      .prepare("SELECT * FROM orders WHERE id=53")
      .first<any>();
    await expect(finalTransfer(c, order, 170000, jan)).rejects.toThrow();
    expect(
      (await finalTransfer(c, order, 250000, jan)).invoice.totalAmount
    ).toBe(250000);
    expect(
      (await finalTransfer(c, order, 170000, dec)).invoice.totalAmount
    ).toBe(170000);
    expect(await booking(c, 53, 7)).toBeNull();
    await grantCopier(c, 53).run();
    await grantCopier(c, 51).run();
    expect(
      await c
        .prepare("SELECT count(*) FROM trade_copier_subscriptions")
        .first("count(*)")
    ).toBe(0);
    const state = await readOrderApprovalReview(c, 53);
    await recordBooking(
      c,
      {
        id: 53,
        amount: 85000,
        reason: "bank transfer",
        bankRef: "BANK-001",
        paidAt: dec,
        reviewVersion: state.review.version,
      },
      actor
    );
    await expect(
      recordBooking(c, { id: 53, reason: "not needed", approved: true }, actor)
    ).rejects.toThrow();
    vi.setSystemTime(new Date(feb));
    expect((await booking(c, 53))?.remaining).toBe(165000);
    expect(
      (await finalTransfer(c, order, 85000, jan)).invoice.totalAmount
    ).toBe(170000);
    await expect(finalTransfer(c, order, 85000, feb)).rejects.toThrow();
    expect(
      (await finalTransfer(c, order, 165000, feb)).invoice.totalAmount
    ).toBe(250000);
  });
  it("posts deposits once, guards finance, settles the balance and renews without another receipt", async () => {
    const c = await setup();
    const state = await readOrderApprovalReview(c, 53);
    const deposit = {
      id: 53,
      amount: 40000,
      reason: "bank transfer",
      bankRef: "BANK-001",
      paidAt: dec,
      reviewVersion: state.review.version,
    };
    await recordBooking(c, deposit, actor);
    await expect(recordBooking(c, deposit, actor)).rejects.toThrow();
    expect((await booking(c, 53))?.reserved).toBe(false);
    expect(
      await c
        .prepare(
          "SELECT count(*) n FROM order_fulfillment_authorizations WHERE order_id=53"
        )
        .first("n")
    ).toBe(0);
    await recordBooking(
      c,
      { id: 53, reason: "support approval", approved: true },
      { actorId: 2, actorType: "staff" }
    );
    expect((await booking(c, 53))?.reserved).toBe(true);
    const order = await c
      .prepare("SELECT * FROM orders WHERE id=53")
      .first<any>();
    await expect(finalTransfer(c, order, 129999, jan)).rejects.toThrow();
    const comprehensive = await finalTransfer(c, order, 130000, jan);
    const check = await readOrderApprovalReview(c, 53);
    await confirmOrderPayment(
      {
        order,
        ...actor,
        comprehensive,
        paidAt: jan,
        baseAmountIlsMinor: 130000,
        rationale: "verified balance",
        approvalGuard: approvalReviewGuard(
          {
            ...actor,
            version: check.review.version,
            comment: "verified",
            orderId: 53,
          },
          check
        ),
      },
      drizzle(c)
    );
    await grantCopier(c, 53).run();
    await retryIncludedCopiers(c);
    expect(
      await c
        .prepare("SELECT count(*) FROM copier_pending_grants")
        .first("count(*)")
    ).toBe(0);
    expect(
      await c
        .prepare(
          "SELECT sum(amount_minor) paid,count(*) n FROM financial_ledger_entries WHERE order_id=53"
        )
        .first()
    ).toMatchObject({ paid: 170000, n: 2 });
    expect(
      await c
        .prepare(
          "SELECT service_key,amount_ils_minor,status FROM trade_copier_subscriptions WHERE order_id=53"
        )
        .first()
    ).toMatchObject({
      service_key: "december_gift",
      amount_ils_minor: 0,
      status: "awaiting_external_link",
    });
    await c.exec(
      "UPDATE trade_copier_subscriptions SET status='active',external_linked_at='2026-01-01',ends_at='2027-01-01T00:00:00.000Z';INSERT INTO copier_renewal_policy VALUES(0,0,'today','admin')"
    );
    await renewCopiers(c, jan);
    expect(
      await c
        .prepare("SELECT count(*) FROM copier_term_events")
        .first("count(*)")
    ).toBe(0);
    await c.exec("UPDATE copier_renewal_policy SET enabled=1");
    await renewCopiers(c, jan);
    await renewCopiers(c, jan);
    expect(
      await c
        .prepare("SELECT count(*) FROM copier_term_events")
        .first("count(*)")
    ).toBe(1);
    expect(
      await c
        .prepare(
          "SELECT count(*) FROM financial_ledger_entries WHERE order_id=53"
        )
        .first("count(*)")
    ).toBe(2);
  });
});
