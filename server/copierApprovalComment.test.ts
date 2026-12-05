import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../backend/db", async () => ({
  ...(await vi.importActual<typeof import("../backend/db")>("../backend/db")),
  getAdminByEmail: vi.fn(),
  isFinanceOwnerAdmin: vi.fn(),
  hasAnyRole: vi.fn(),
  getOrderById: vi.fn(),
  confirmTradeCopierPayment: vi.fn(),
}));

import { appRouter } from "../backend/routers";
import * as db from "../backend/db";

const order = {
  id: 226,
  userId: 7,
  status: "awaiting_confirmation",
  totalAmount: 100000,
  currency: "ILS",
  transactionPurpose: "copier_subscription",
  isUpgrade: false,
  paymentMethod: "bank_transfer",
  paymentProofUrl: "https://example.invalid/receipt",
  termsAcceptedAt: "2026-12-04T16:58:32.891Z",
  termsAcceptedVersion: "v4",
};
const input = {
  orderId: 226,
  paidAt: "2026-12-05T14:00:00.000Z",
  baseAmountIlsMinor: 100000,
};
const caller = () =>
  appRouter.createCaller({
    user: { id: -1, email: "admin@example.invalid", isStaff: false },
    req: { headers: {}, method: "POST" },
    setCookie() {},
    clearCookie() {},
  } as any);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(db.getAdminByEmail).mockResolvedValue({
    id: 1,
    email: "admin@example.invalid",
  } as any);
  vi.mocked(db.isFinanceOwnerAdmin).mockResolvedValue(true);
  vi.mocked(db.getOrderById).mockResolvedValue(order as any);
  vi.mocked(db.confirmTradeCopierPayment).mockResolvedValue({
    subscription: { status: "awaiting_external_link" },
  } as any);
});

describe("Copier approval comments", () => {
  it.each([undefined, "", "   "])(
    "allows full-price approval with comment %j while retaining an audit description",
    async rationale => {
      await caller().tradeCopier.adminConfirmPayment({ ...input, rationale });
      expect(db.confirmTradeCopierPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          actorType: "admin",
          actorId: 1,
          baseAmountIlsMinor: 100000,
          rationale: "Full-price trade copier payment approved.",
          decision: undefined,
        })
      );
    }
  );

  it("retains an optional short comment", async () => {
    await caller().tradeCopier.adminConfirmPayment({
      ...input,
      rationale: " OK ",
    });
    expect(db.confirmTradeCopierPayment).toHaveBeenCalledWith(
      expect.objectContaining({ rationale: "OK" })
    );
  });

  it.each([0, 50000])(
    "still rejects adjusted amount %s without its explicit adjustment reason and waiver",
    async baseAmountIlsMinor => {
      await expect(
        caller().tradeCopier.adminConfirmPayment({
          ...input,
          baseAmountIlsMinor,
          rationale: "An ordinary comment is not an adjustment approval",
        })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(db.confirmTradeCopierPayment).not.toHaveBeenCalled();
    }
  );

  it("rejects a zero-value gift without explicit complimentary confirmation", async () => {
    await expect(
      caller().tradeCopier.adminConfirmPayment({
        ...input,
        baseAmountIlsMinor: 0,
        adjustmentReason: "Owner approved a complimentary service",
        waiveRemainder: true,
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.confirmTradeCopierPayment).not.toHaveBeenCalled();
  });

  it.each([0, 50000])(
    "accepts adjusted amount %s with its reason/waiver and no second typed comment",
    async baseAmountIlsMinor => {
      const adjustmentReason = "Owner approved this service adjustment";
      await caller().tradeCopier.adminConfirmPayment({
        ...input,
        baseAmountIlsMinor,
        adjustmentReason,
        waiveRemainder: true,
        complimentaryConfirmed: true,
      });
      expect(db.confirmTradeCopierPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          rationale: adjustmentReason,
          decision: expect.objectContaining({
            receivedIlsMinor: baseAmountIlsMinor,
            adjustmentReason,
          }),
        })
      );
    }
  );

  it.each([
    "permission",
    "receipt",
    "terms",
    "receiving-date",
    "above-price",
    "oversized-comment",
  ])(
    "preserves the %s guard without a required full-price comment",
    async guard => {
      let request = { ...input, rationale: "" };
      if (guard === "permission")
        vi.mocked(db.isFinanceOwnerAdmin).mockResolvedValue(false);
      if (guard === "receipt")
        vi.mocked(db.getOrderById).mockResolvedValue({
          ...order,
          paymentProofUrl: null,
        } as any);
      if (guard === "terms")
        vi.mocked(db.getOrderById).mockResolvedValue({
          ...order,
          termsAcceptedAt: null,
        } as any);
      if (guard === "receiving-date")
        request = { ...request, paidAt: undefined as any };
      if (guard === "above-price") request.baseAmountIlsMinor = 100001;
      if (guard === "oversized-comment") request.rationale = "x".repeat(501);
      await expect(
        caller().tradeCopier.adminConfirmPayment(request)
      ).rejects.toMatchObject({
        code: guard === "permission" ? "FORBIDDEN" : "BAD_REQUEST",
      });
      expect(db.confirmTradeCopierPayment).not.toHaveBeenCalled();
    }
  );
});
