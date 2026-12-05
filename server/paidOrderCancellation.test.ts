import { afterEach, describe, it, expect } from "vitest";
import { paidOrderReviewDatabase } from "./fixtures/paidOrderReviewDatabase";
import {
  applyPaidCancellation,
  readPaidCancellation,
  requestPaidCancellation,
} from "../backend/services/paid-order-cancellation.service";
import {
  readOrderApprovalReview,
  approvalReviewGuard,
} from "../backend/services/order-approval-review.service";
import { loadFinancialReport } from "../backend/services/financial-report-engine";
import { buildClientPaymentSummaries } from "../backend/services/client-payment-summary.service";
import { confirmOrderPayment } from "../backend/db";
import { drizzle } from "drizzle-orm/d1";
const actor = { adminId: 2, financeOwner: false };
const input = {
  orderId: 52,
  linkedOrderId: 53,
  mode: "transfer" as const,
  actualPaidMinor: 35000,
  effectiveDate: "2026-11-29",
  paidAt: "2026-11-21T10:00:00.000Z",
  comment: "Verified existing upgrade payment and corrected allocation",
};
const clients: any[] = [];
async function setup() {
  const client = await paidOrderReviewDatabase();
  clients.push(client);
  return client;
}
afterEach(() => {
  for (const client of clients.splice(0)) client.close();
});
async function apply(
  client: any,
  overrides: Partial<typeof input> = {},
  who = actor
) {
  const values = { ...input, ...overrides };
  const state = await readPaidCancellation(client, values, who);
  return applyPaidCancellation(
    client,
    { ...values, version: state.review.version, confirmed: true },
    who
  );
}
describe("paid cancellation and existing funds", () => {
  it("preserves the original purchase and services, reverses only the wrong cash and recognizes the real upgrade once", async () => {
    const client = await setup();
    await requestPaidCancellation(
      client,
      52,
      "Support reviewed the duplicate",
      { type: "staff", id: 9 }
    );
    const review = await readPaidCancellation(client, input, actor);
    expect(review.review.blocked).toEqual([]);
    expect(review.review.ledgerDeltaMinor).toBe(-135000);
    const result = await apply(client);
    expect(result.idempotent).toBe(false);
    expect(
      await client
        .prepare(
          "SELECT sum(base_amount_ils_minor) AS total FROM financial_ledger_entries"
        )
        .first("total")
    ).toBe(205000);
    const report = await loadFinancialReport(client, {
      from: "2026-11-01",
      to: "2026-11-30",
      grouping: "month",
      includeLedger: true,
    });
    expect(report.totals.confirmedIncomeMinor).toBe(205000);
    expect(report.totals.newSalesMinor).toBe(170000);
    expect(report.totals.upgradesMinor).toBe(35000);
    const sources = {
      orders: (await client.prepare("SELECT * FROM orders").all()).results,
      ledger: (
        await client
          .prepare(
            `SELECT id,entry_type AS entryType,status,base_amount_ils_minor AS amountMinor,order_id AS orderId,refund_id AS refundId,registration_key_id AS keyId,source_type AS sourceType,source_reference AS sourceReference,reversal_of_entry_id AS reversalOfEntryId FROM financial_ledger_entries`
          )
          .all()
      ).results,
      confirmations: (
        await client
          .prepare(
            "SELECT id,order_id AS orderId FROM order_payment_confirmations"
          )
          .all()
      ).results,
      keys: [],
      refunds: [],
      reconciliations: [],
    };
    expect(
      buildClientPaymentSummaries(
        [{ id: 7, email: "student@example.test" }],
        sources as any
      ).summaries.get(7)?.netPaidMinor
    ).toBe(205000);
    expect(
      (await client.prepare("SELECT status FROM orders WHERE id=52").first())
        ?.status
    ).toBe("cancelled");
    expect(
      (await client.prepare("SELECT status FROM orders WHERE id=53").first())
        ?.status
    ).toBe("completed");
    expect(
      (
        await client
          .prepare("SELECT isActive FROM registrationKeys WHERE id=70")
          .first()
      )?.isActive
    ).toBe(1);
    expect(
      (
        await client
          .prepare("SELECT isActive FROM registrationKeys WHERE id=71")
          .first()
      )?.isActive
    ).toBe(0);
    for (const table of [
      "packageSubscriptions",
      "lexaiSubscriptions",
      "recommendationSubscriptions",
    ])
      expect(
        await client
          .prepare(`SELECT isActive FROM ${table} WHERE id=1`)
          .first("isActive")
      ).toBe(1);
    expect(
      await client
        .prepare("SELECT count(*) FROM order_payment_confirmations")
        .first("count(*)")
    ).toBe(3);
    expect(
      await client
        .prepare("SELECT status FROM order_cancellation_requests")
        .first("status")
    ).toBe("applied");
    expect((await apply(client)).idempotent).toBe(true);
    await expect(
      apply(client, { comment: "Different cancellation instruction" })
    ).rejects.toThrow("different terms");
    await expect(
      client.prepare("UPDATE registrationKeys SET isActive=1 WHERE id=71").run()
    ).rejects.toThrow("closed");
    await expect(
      client.prepare("UPDATE orders SET status='completed' WHERE id=52").run()
    ).rejects.toThrow("closed");
    await expect(
      client
        .prepare(
          "INSERT INTO registrationKeys(id,orderId,packageId,isActive) VALUES(99,52,1,1)"
        )
        .run()
    ).rejects.toThrow("closed");
  });
  it("can reverse a duplicate entry without inventing an upgrade receipt", async () => {
    const client = await setup();
    await apply(client, {
      mode: "duplicate" as any,
      linkedOrderId: 51,
      actualPaidMinor: 0,
    });
    expect(
      await client
        .prepare(
          "SELECT sum(base_amount_ils_minor) AS total FROM financial_ledger_entries"
        )
        .first("total")
    ).toBe(170000);
  });
  it("does not count an already confirmed replacement payment twice", async () => {
    const client = await setup();
    await client.exec(`UPDATE orders SET status='completed' WHERE id=53;
  INSERT INTO order_payment_confirmations(order_id,paid_at,rationale,confirmed_by_type,source_type) VALUES(53,'2026-11-21T10:00:00Z','Existing receipt','admin','order_payment_upgrade');
  INSERT INTO financial_ledger_entries(entry_type,status,effective_at,reporting_month,amount_minor,currency,base_amount_ils_minor,order_id,source_type,source_reference,created_by_type,approved_by_type,approved_at)
  VALUES('payment','approved','2026-11-21T10:00:00Z','2026-11',35000,'ILS',35000,53,'order_payment_upgrade','order:53','admin','admin','2026-11-21T10:00:00Z');`);
    await apply(client);
    expect(
      await client
        .prepare(
          "SELECT sum(base_amount_ils_minor) AS total FROM financial_ledger_entries"
        )
        .first("total")
    ).toBe(205000);
  });
  it.each([
    "UPDATE registrationKeys SET activatedAt='2026-11-22T10:00:00Z' WHERE id=71",
    "INSERT INTO packageSubscriptions VALUES(2,7,52,1)",
    "INSERT INTO account_refunds(id,order_id,registration_key_id) VALUES(1,52,71)",
    "UPDATE orders SET userId=8 WHERE id=53",
    "UPDATE orders SET status='cancelled' WHERE id=53",
    "UPDATE orders SET termsAcceptedAt=NULL WHERE id=53",
    "UPDATE orders SET totalAmount=200000 WHERE id=53",
    "UPDATE orders SET isGift=1,giftEmail='other@example.test' WHERE id=53",
    "INSERT INTO live_package_entitlements VALUES(1,7,51,1)",
  ])("blocks unsafe source or target: %s", async sql => {
    const client = await setup();
    await client.exec(sql);
    const state = await readPaidCancellation(client, input, actor);
    expect(state.review.blocked.length).toBeGreaterThan(0);
    await expect(apply(client)).rejects.toThrow();
    expect(
      await client
        .prepare("SELECT count(*) FROM order_paid_cancellations")
        .first("count(*)")
    ).toBe(0);
  });
  it("requires a comment and a real valid payment date", async () => {
    const client = await setup();
    await expect(
      readPaidCancellation(client, { ...input, comment: "" }, actor)
    ).rejects.toThrow("comment");
    await expect(
      readPaidCancellation(
        client,
        { ...input, paidAt: "bad'); DROP TABLE orders;--" },
        actor
      )
    ).rejects.toThrow("date");
  });
  it("rejects stale previews", async () => {
    const client = await setup();
    const state = await readPaidCancellation(client, input, actor);
    await client.exec("UPDATE orders SET updatedAt='2026-11-28' WHERE id=53");
    await expect(
      applyPaidCancellation(
        client,
        { ...input, version: state.review.version, confirmed: true },
        actor
      )
    ).rejects.toThrow("changed");
  });
  it("rolls back every write on a redemption between validation and commit", async () => {
    const client = await setup(),
      batch = client.batch.bind(client);
    client.batch = async (statements: any) => {
      await client.exec(
        "UPDATE registrationKeys SET activatedAt='2026-11-22' WHERE id=71"
      );
      return batch(statements);
    };
    await expect(apply(client)).rejects.toThrow("not applied");
    expect(
      await client
        .prepare("SELECT count(*) FROM order_review_checks")
        .first("count(*)")
    ).toBe(0);
    expect(
      await client
        .prepare("SELECT count(*) FROM financial_ledger_entries")
        .first("count(*)")
    ).toBe(2);
    expect(
      await client
        .prepare("SELECT status FROM orders WHERE id=52")
        .first("status")
    ).toBe("completed");
  });
  it("rolls back the reversal and target receipt if the last status update fails", async () => {
    const client = await setup();
    await client.exec(
      "CREATE TRIGGER fail_cancel BEFORE UPDATE OF status ON orders WHEN NEW.status='cancelled' BEGIN SELECT RAISE(ABORT,'injected_failure'); END;"
    );
    await expect(apply(client)).rejects.toThrow("not applied");
    expect(
      await client
        .prepare("SELECT count(*) FROM financial_ledger_entries")
        .first("count(*)")
    ).toBe(2);
    expect(
      await client
        .prepare("SELECT count(*) FROM order_payment_confirmations")
        .first("count(*)")
    ).toBe(2);
  });
  it("does not bypass a locked payment month even for the owner", async () => {
    const client = await setup();
    await client.exec(
      "INSERT INTO financial_period_locks(month,locked_by_admin_id,note) VALUES('2026-11',1,'Closed')"
    );
    expect(
      (
        await readPaidCancellation(client, input, {
          adminId: 1,
          financeOwner: true,
        })
      ).review.blocked.join(" ")
    ).toContain("unlock");
    await expect(apply(client)).rejects.toThrow("finance owner");
  });
  it("requires explicit owner authorization for a reversal in a locked month", async () => {
    const client = await setup();
    await client.exec(
      "INSERT INTO financial_period_locks(month,locked_by_admin_id,note) VALUES('2026-11',1,'Closed')"
    );
    const values = {
      ...input,
      mode: "duplicate" as const,
      linkedOrderId: 51,
      actualPaidMinor: 0,
    };
    const owner = { adminId: 1, financeOwner: true };
    const state = await readPaidCancellation(client, values, owner);
    expect(state.review.blocked).toEqual([]);
    await expect(
      applyPaidCancellation(
        client,
        { ...values, version: state.review.version, confirmed: true },
        owner
      )
    ).rejects.toThrow("Explicitly");
    await expect(
      applyPaidCancellation(
        client,
        {
          ...values,
          version: state.review.version,
          confirmed: true,
          lockedPeriodConfirmed: true,
        },
        owner
      )
    ).resolves.toMatchObject({ idempotent: false });
  });
});
describe("approval duplicate and eligibility review", () => {
  it('ignores blank evidence and warns when a real receipt or reference is reused',async()=>{
    const client=await setup();await client.exec("UPDATE orders SET paymentProofUrl=' ',paymentReference=' ' WHERE id IN (51,53)");
    expect((await readOrderApprovalReview(client,53)).review.warnings).toEqual([]);
    await client.exec("UPDATE orders SET paymentProofUrl='https://example.test/synthetic-proof' WHERE id IN (51,53)");
    expect((await readOrderApprovalReview(client,53)).review.warnings[0]).toMatchObject({id:51,sameProof:1});
    await client.exec("UPDATE orders SET paymentProofUrl=NULL,paymentReference=' bank-reference ' WHERE id=51; UPDATE orders SET paymentProofUrl=NULL,paymentReference='bank-reference' WHERE id=53");
    expect((await readOrderApprovalReview(client,53)).review.warnings[0]).toMatchObject({id:51,sameReference:1});
  });
  it("commits the review and payment in one batch and does not record either twice", async () => {
    const client = await setup(),
      state = await readOrderApprovalReview(client, 53);
    const values = {
      order: (await client
        .prepare("SELECT * FROM orders WHERE id=53")
        .first()) as any,
      actorType: "admin" as const,
      actorId: 1,
      paidAt: input.paidAt,
      baseAmountIlsMinor: 35000,
      rationale: "Verified separate upgrade payment",
      approvalGuard: approvalReviewGuard(
        {
          orderId: 53,
          actorType: "admin",
          actorId: 1,
          version: state.review.version,
          comment: "Reviewed",
        },
        state
      ),
    };
    const orm = drizzle(client);
    await confirmOrderPayment(values, orm);
    expect((await confirmOrderPayment(values, orm)).idempotent).toBe(true);
    expect(
      await client
        .prepare("SELECT count(*) FROM order_review_checks")
        .first("count(*)")
    ).toBe(1);
    expect(
      await client
        .prepare("SELECT count(*) FROM order_payment_confirmations")
        .first("count(*)")
    ).toBe(3);
  });
  it("sanitizes a guard failure and rolls back cash when related evidence changes before commit", async () => {
    const client = await setup(),
      state = await readOrderApprovalReview(client, 53),
      batch = client.batch.bind(client);
    client.batch = async (statements: any) => {
      await client.exec(
        "UPDATE orders SET paymentReference='changed' WHERE id=51"
      );
      return batch(statements);
    };
    await expect(
      confirmOrderPayment(
        {
          order: (await client
            .prepare("SELECT * FROM orders WHERE id=53")
            .first()) as any,
          actorType: "admin",
          actorId: 1,
          paidAt: input.paidAt,
          baseAmountIlsMinor: 35000,
          rationale: "Verified separate upgrade payment",
          approvalGuard: approvalReviewGuard(
            {
              orderId: 53,
              actorType: "admin",
              actorId: 1,
              version: state.review.version,
              comment: "Reviewed",
            },
            state
          ),
        },
        drizzle(client)
      )
    ).rejects.toThrow("Refresh the order review");
    expect(
      await client
        .prepare("SELECT count(*) FROM order_payment_confirmations")
        .first("count(*)")
    ).toBe(2);
    expect(
      await client
        .prepare("SELECT count(*) FROM order_review_checks")
        .first("count(*)")
    ).toBe(0);
  });
  it("warns on related package orders and blocks a fresh key for a recipient with history", async () => {
    const client = await setup();
    await client.exec("UPDATE orders SET status='pending' WHERE id=52");
    const { review } = await readOrderApprovalReview(client, 52);
    expect(review.warnings.map(row => row.id)).toContain(51);
    expect(review.blocked.join(" ")).toContain("history");
  });
  it("allows the real Live upgrade without treating its price as a duplicate", async () => {
    const client = await setup();
    const { review } = await readOrderApprovalReview(client, 53);
    expect(review.blocked).toEqual([]);
    expect(review.warnings).toEqual([]);
    expect(review.expectedAmountIlsMinor).toBe(35000);
  });
  it("keeps a valid renewal reviewable", async () => {
    const client = await setup();
    await client.exec(
      "UPDATE orders SET status='pending',transactionPurpose='renewal' WHERE id=52"
    );
    const { review } = await readOrderApprovalReview(client, 52);
    expect(review.blocked).toEqual([]);
    expect(review.warnings.length).toBe(1);
  });
  it("matches a gift recipient rather than the payer", async () => {
    const client = await setup();
    await client.exec(
      "UPDATE orders SET status='pending',isGift=1,giftEmail='other@example.test' WHERE id=52"
    );
    expect((await readOrderApprovalReview(client, 52)).review.blocked).toEqual(
      []
    );
    expect((await readOrderApprovalReview(client, 52)).review.warnings).toEqual(
      []
    );
  });
  it("makes approval audit and cash changes atomic against other order changes", async () => {
    const client = await setup();
    const state = await readOrderApprovalReview(client, 53);
    const guard = approvalReviewGuard(
      {
        orderId: 53,
        actorType: "admin",
        actorId: 1,
        version: state.review.version,
        comment: "Checked",
      },
      state
    );
    await client.exec("UPDATE orders SET status='pending' WHERE id=51");
    await expect(
      client.batch([
        client.prepare(guard.sql).bind(...guard.params),
        client.prepare("UPDATE orders SET status='completed' WHERE id=53"),
      ])
    ).rejects.toThrow();
    expect(
      await client
        .prepare("SELECT count(*) FROM order_review_checks")
        .first("count(*)")
    ).toBe(0);
    expect(
      await client
        .prepare("SELECT status FROM orders WHERE id=53")
        .first("status")
    ).toBe("pending");
  });
});
