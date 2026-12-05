import { beforeEach, describe, it, expect } from "vitest";
import { paidOrderReviewDatabase } from "./fixtures/paidOrderReviewDatabase";
import {
  approveOrderSettlement,
  readFulfillmentAuthorization,
} from "../backend/services/order-settlement.service";
import { readReviewOrder } from "../backend/services/order-approval-review.service";
import {
  validateSettlement,
  parseReceivedIls,
} from "../shared/orderSettlement";
import { correctLegacyRegistration } from "../backend/services/legacy-registration-correction.service";
let client: Awaited<ReturnType<typeof paidOrderReviewDatabase>>;
beforeEach(async () => {
  client = await paidOrderReviewDatabase();
});
async function request(amount: number) {
  const source = await readReviewOrder(client, 53);
  return {
    ...source,
    decision: {
      receivedIlsMinor: amount,
      waiveRemainder: true,
      complimentaryConfirmed: true,
      adjustmentReason: "Owner approved a customer loyalty gift",
    },
    rationale: "Verified actual cash amount",
    paidAt: "2026-11-22T11:00:00Z",
    actorType: "admin" as const,
    actorId: 1,
  };
}
describe("documented actual receipts and complimentary fulfillment", () => {
  it("blocks fictitious gift refunds and caps discounted refunds at cash actually received", async () => {
    await approveOrderSettlement(client, await request(0));
    await expect(
      client.exec(
        "INSERT INTO account_refunds(id,order_id,amount_ils_agorot) VALUES(99,53,100)"
      )
    ).rejects.toThrow("refund_exceeds_actual_received_cash");
  });
  it("denies a non-owner admin and rechecks revoked finance authority inside the batch", async () => {
    const input = await request(0);
    await expect(
      approveOrderSettlement(client, { ...input, actorId: 2 })
    ).rejects.toThrow();
    const racing = Object.create(client);
    racing.batch = async (statements: any) => {
      await client.exec("UPDATE finance_owner_assignments SET is_active=0");
      return client.batch(statements);
    };
    await expect(approveOrderSettlement(racing, input)).rejects.toThrow();
    expect(
      await client
        .prepare("SELECT count(*) AS n FROM order_settlements")
        .first("n")
    ).toBe(0);
  });
  it("allows the existing finance manager role but denies support-only staff", async () => {
    const input = await request(0);
    await client.exec("INSERT INTO userRoles VALUES(7,'support')");
    await expect(
      approveOrderSettlement(client, {
        ...input,
        actorType: "staff",
        actorId: 7,
      })
    ).rejects.toThrow();
    await client.exec("INSERT INTO userRoles VALUES(7,'finance_manager')");
    await expect(
      approveOrderSettlement(client, {
        ...input,
        actorType: "staff",
        actorId: 7,
      })
    ).resolves.toMatchObject({ idempotent: false });
  });
  it("does not permit a stale cash confirmation after a free approval", async () => {
    await approveOrderSettlement(client, await request(0));
    await expect(
      client.exec(
        "INSERT INTO order_payment_confirmations(order_id,paid_at,rationale,confirmed_by_type,source_type) VALUES(53,'2026-11-22','stale payment','admin','order_payment_upgrade')"
      )
    ).rejects.toThrow("noncash_order_cannot_receive_payment");
  });
  it("preserves a locked period unless the correction owner explicitly acknowledges it", async () => {
    const id = await client
      .prepare("SELECT id FROM financial_ledger_entries WHERE order_id=52")
      .first<number>("id");
    await client.exec(
      "INSERT INTO financial_period_locks(month,locked_by_admin_id,locked_at,note) VALUES('2026-11',1,'2026-12-01','closed period')"
    );
    await expect(
      correctLegacyRegistration(client, {
        orderId: 52,
        ledgerId: id!,
        adminId: 1,
        reason: "No cash for registration",
        lockedPeriodAcknowledged: false,
      })
    ).rejects.toThrow("locked period");
  });
  it("approves free entitlement without a receipt/ledger and replays exactly once", async () => {
    const input = await request(0);
    await approveOrderSettlement(client, input);
    await approveOrderSettlement(client, input);
    expect(
      await client
        .prepare(
          "SELECT count(*) AS n FROM order_payment_confirmations WHERE order_id=53"
        )
        .first("n")
    ).toBe(0);
    expect(
      await client
        .prepare(
          "SELECT count(*) AS n FROM financial_ledger_entries WHERE order_id=53"
        )
        .first("n")
    ).toBe(0);
    expect(await readFulfillmentAuthorization(client, 53)).toMatchObject({
      authorization_kind: "complimentary",
    });
    expect(await client.prepare("SELECT count(*) AS n FROM order_status_history WHERE order_id=53 AND new_status='completed'").first('n')).toBe(1);
    expect(
      await client
        .prepare(
          "SELECT kind,waived_ils_minor FROM order_settlements WHERE order_id=53"
        )
        .first()
    ).toEqual({ kind: "complimentary", waived_ils_minor: 35000 });
  });
  it("posts only actual discounted cash while preserving the reviewed price", async () => {
    await approveOrderSettlement(client, await request(10000));
    expect(
      await client
        .prepare(
          "SELECT sum(base_amount_ils_minor) AS n FROM financial_ledger_entries WHERE order_id=53"
        )
        .first("n")
    ).toBe(10000);
    expect(
      await client
        .prepare(
          "SELECT received_ils_minor,waived_ils_minor FROM order_settlements WHERE order_id=53"
        )
        .first()
    ).toEqual({ received_ils_minor: 10000, waived_ils_minor: 25000 });
    expect(await readFulfillmentAuthorization(client, 53)).toMatchObject({
      authorization_kind: "payment",
    });
  });
  it("rolls back source completion and cash if recording the decision fails", async () => {
    await client.exec(
      "CREATE TRIGGER fail_settlement BEFORE INSERT ON order_settlements BEGIN SELECT RAISE(ABORT,'decision unavailable'); END"
    );
    await expect(
      approveOrderSettlement(client, await request(10000))
    ).rejects.toThrow("decision unavailable");
    expect(
      await client
        .prepare("SELECT status FROM orders WHERE id=53")
        .first("status")
    ).toBe("pending");
    expect(
      await client
        .prepare(
          "SELECT count(*) AS n FROM financial_ledger_entries WHERE order_id=53"
        )
        .first("n")
    ).toBe(0);
  });
  it("rejects changed decisions and preserves immutable evidence", async () => {
    await approveOrderSettlement(client, await request(0));
    await expect(
      approveOrderSettlement(client, await request(100))
    ).rejects.toThrow("different immutable");
    await expect(client.exec("DELETE FROM order_settlements")).rejects.toThrow(
      "append_only"
    );
  });
  it("rechecks source races in the transaction", async () => {
    const input = await request(0),
      racing = Object.create(client);
    racing.batch = async (statements: any) => {
      await client.exec("UPDATE orders SET status='cancelled' WHERE id=53");
      return client.batch(statements);
    };
    await expect(approveOrderSettlement(racing, input)).rejects.toThrow();
    expect(
      await client
        .prepare(
          "SELECT count(*) AS n FROM order_settlements WHERE order_id=53"
        )
        .first("n")
    ).toBe(0);
  });
  it.each([-1, 35001, 0.5, NaN])(
    "rejects invalid actual minor amount %s",
    received =>
      expect(() =>
        validateSettlement(35000, { receivedIlsMinor: received })
      ).toThrow()
  );
  it("requires reason, waiver and explicit zero acknowledgment and rejects blank/rounded inputs", () => {
    expect(() => validateSettlement(100, { receivedIlsMinor: 0 })).toThrow();
    expect(() =>
      validateSettlement(100, {
        receivedIlsMinor: 0,
        waiveRemainder: true,
        adjustmentReason: "Approved gift",
      })
    ).toThrow();
    expect(parseReceivedIls("")).toBeNaN();
    expect(parseReceivedIls("1.001")).toBeNaN();
    expect(parseReceivedIls("0")).toBe(0);
    expect(parseReceivedIls("10.25")).toBe(1025);
  });
  it("corrects an account-only registration to net zero without deleting evidence or granting access", async () => {
    const id = await client
      .prepare("SELECT id FROM financial_ledger_entries WHERE order_id=52")
      .first<number>("id");
    const input = {
      orderId: 52,
      ledgerId: id!,
      adminId: 1,
      reason: "Owner confirms this registration received no money",
      lockedPeriodAcknowledged: false,
    };
    await correctLegacyRegistration(client, input);
    await correctLegacyRegistration(client, input);
    expect(
      await client
        .prepare(
          "SELECT sum(base_amount_ils_minor) AS n FROM financial_ledger_entries WHERE order_id=52"
        )
        .first("n")
    ).toBe(0);
    expect(
      await client
        .prepare(
          "SELECT count(*) AS n FROM order_payment_confirmations WHERE order_id=52"
        )
        .first("n")
    ).toBe(1);
    expect(await readFulfillmentAuthorization(client, 52)).toBeNull();
    expect(
      await client
        .prepare("SELECT isActive FROM registrationKeys WHERE id=71")
        .first("isActive")
    ).toBe(0);
  });
});
