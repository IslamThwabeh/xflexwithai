import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../backend/db", async () => ({
  ...await vi.importActual<typeof import("../backend/db")>("../backend/db"),
  getUserTermsAcceptanceStatus: vi.fn(), recordUserTermsAcceptance: vi.fn(),
}));
import * as db from "../backend/db";
import { appRouter } from "../backend/routers";
import { router, protectedProcedure } from "../backend/_core/trpc";
import { CURRENT_TERMS_VERSION, TERMS_ACCEPTANCE_REQUIRED_ERROR } from "../shared/legal";

const served = vi.fn(() => "service opened");
const service = router({ use: protectedProcedure.query(served) });
const context = (user: any = { id: 7, email: "student@example.com", lastSignedIn: "server-login", isStaff: false }) => ({
  user, req: { method: "POST", headers: { "cf-connecting-ip": "203.0.113.4", "user-agent": "Synthetic QA" } }, setCookie() {}, clearCookie() {},
} as any);
const status = { gateEnabled: true, isClient: true, accepted: false, requiresAcceptance: true, latestAcceptance: { termsVersion: "v3" } };
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(db.getUserTermsAcceptanceStatus).mockResolvedValue(status as any);
  vi.mocked(db.recordUserTermsAcceptance).mockResolvedValue({ id: 1, userId: 7, termsVersion: CURRENT_TERMS_VERSION, acceptedAt: "2026-12-03T10:00:00Z" } as any);
});

describe("v4 explicit consent and protected access", () => {
  it("blocks direct service calls before consent, independently of the browser", async () => {
    await expect(service.createCaller(context()).use()).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: TERMS_ACCEPTANCE_REQUIRED_ERROR });
    expect(served).not.toHaveBeenCalled();
  });
  it("opens services after verified current consent", async () => {
    vi.mocked(db.getUserTermsAcceptanceStatus).mockResolvedValue({ ...status, accepted: true, requiresAcceptance: false } as any);
    expect(await service.createCaller(context()).use()).toBe("service opened");
  });
  it.each([{ id: -1 }, { id: 9, isStaff: true }])("preserves staff and admin access for $id", async user => {
    expect(await service.createCaller(context(user)).use()).toBe("service opened");
    expect(db.getUserTermsAcceptanceStatus).not.toHaveBeenCalled();
  });
  it("fails closed when the status lookup fails", async () => {
    vi.mocked(db.getUserTermsAcceptanceStatus).mockRejectedValue(new Error("unavailable"));
    await expect(service.createCaller(context()).use()).rejects.toThrow();
    expect(served).not.toHaveBeenCalled();
  });
  it("keeps identity and the consent endpoint reachable while gated", async () => {
    const caller = appRouter.createCaller(context());
    expect((await caller.auth.me())?.id).toBe(7);
    expect(await caller.auth.termsStatus({ accountId: 7, loginAt: "client-cache-key" })).toMatchObject({ currentVersion: "v4", requiresAcceptance: true });
    await caller.auth.acceptTerms({ accountId: 7, accepted: true, termsVersion: "v4", userId: 99, acceptedAt: "2000-01-01" } as any);
    expect(db.recordUserTermsAcceptance).toHaveBeenCalledWith({ userId: 7, termsVersion: "v4", ipAddress: "203.0.113.4", userAgent: "Synthetic QA", source: "login_gate" });
  });
  it("rejects a cross-account status cache key", async () => {
    await expect(appRouter.createCaller(context()).auth.termsStatus({ accountId: 99, loginAt: "other" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.getUserTermsAcceptanceStatus).not.toHaveBeenCalled();
  });
  it("rejects consent from a stale tab after another tab changes the signed-in account", async () => {
    await expect(appRouter.createCaller(context({ id: 8, email: "other@example.com" })).auth.acceptTerms({ accountId: 7, accepted: true, termsVersion: "v4" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.recordUserTermsAcceptance).not.toHaveBeenCalled();
    await expect(appRouter.createCaller(context()).auth.acceptTerms({ accepted: true, termsVersion: "v4" } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.recordUserTermsAcceptance).not.toHaveBeenCalled();
  });
  it.each(["v1", "v2", "v3", "v5", "V4", " v4", "__proto__"])("rejects stale or forged %s consent without a write", async version => {
    await expect(appRouter.createCaller(context()).auth.acceptTerms({ accountId: 7, accepted: true, termsVersion: version } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.recordUserTermsAcceptance).not.toHaveBeenCalled();
  });
  it("requires affirmative consent, authentication, and successful persistence", async () => {
    await expect(appRouter.createCaller(context()).auth.acceptTerms({ accountId: 7, accepted: false, termsVersion: "v4" } as any)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(appRouter.createCaller(context(null)).auth.acceptTerms({ accountId: 7, accepted: true, termsVersion: "v4" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    vi.mocked(db.recordUserTermsAcceptance).mockResolvedValue(null);
    await expect(appRouter.createCaller(context()).auth.acceptTerms({ accountId: 7, accepted: true, termsVersion: "v4" })).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });
});
