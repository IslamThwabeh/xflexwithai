import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../backend/db", async () => ({
  ...(await vi.importActual<typeof import("../backend/db")>("../backend/db")),
  getAdminByEmail: vi.fn(),
  hasAnyRole: vi.fn(),
  getOpenAiUsageReport: vi
    .fn()
    .mockResolvedValue({ totals: { totalCostUsd: 0 } }),
}));
import * as db from "../backend/db";
import { appRouter } from "../backend/routers";
const caller = () =>
  appRouter.createCaller({
    req: {
      headers: {},
      method: "GET",
      path: "/api/trpc/lexaiSupport.usageReport",
    },
    user: { id: 123, email: "synthetic@example.test", isStaff: true },
    setCookie: () => {},
    clearCookie: () => {},
  } as any);
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(db.getAdminByEmail).mockResolvedValue(null);
  vi.mocked(db.hasAnyRole).mockResolvedValue(true);
});
describe("AI usage scope access", () => {
  it("retains LexAI-only scope for LexAI staff", async () => {
    await caller().lexaiSupport.usageReport();
    expect(db.getOpenAiUsageReport).toHaveBeenCalledWith(7, {
      featureName: "lexai",
      period: undefined,
    });
  });
  it.each(["support_chat", "all"] as const)(
    "denies cross-feature scope %s to LexAI staff",
    async scope => {
      await expect(
        caller().lexaiSupport.usageReport({ scope })
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(db.getOpenAiUsageReport).not.toHaveBeenCalled();
    }
  );
  it("allows an admin to review all features for the current month", async () => {
    vi.mocked(db.getAdminByEmail).mockResolvedValue({ id: 1 } as any);
    await caller().lexaiSupport.usageReport({
      scope: "all",
      period: "month",
      days: 30,
    });
    expect(db.getOpenAiUsageReport).toHaveBeenCalledWith(30, {
      featureName: null,
      period: "month",
    });
  });
  it("denies unauthorised roles and invalid scopes", async () => {
    vi.mocked(db.hasAnyRole).mockResolvedValue(false);
    await expect(caller().lexaiSupport.usageReport()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(db.getOpenAiUsageReport).not.toHaveBeenCalled();
  });
});
it("supports explicit student filtering without extending staff scope", async () => {
  await caller().lexaiSupport.usageReport({ scope: "lexai", userId: 77 });
  expect(db.getOpenAiUsageReport).toHaveBeenCalledWith(
    7,
    expect.objectContaining({ featureName: "lexai", userId: 77 })
  );
  await expect(
    caller().lexaiSupport.usageReport({ scope: "support_chat", userId: 77 })
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(
    caller().lexaiSupport.usageReport({ userId: 0 })
  ).rejects.toMatchObject({ code: "BAD_REQUEST" });
});
