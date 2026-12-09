import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
vi.mock("../backend/db", async () => ({
  ...(await vi.importActual<typeof import("../backend/db")>("../backend/db")),
  getDb: vi.fn(),
  getAdminByEmail: vi.fn().mockResolvedValue(null),
  getActiveLexaiSubscription: vi.fn(),
  getUserTermsAcceptanceStatus: vi
    .fn()
    .mockResolvedValue({ accepted: true, requiresAcceptance: false }),
}));
vi.mock("../backend/services/lexai-analysis.service", () => ({
  runLexaiAnalysis: vi.fn(),
}));
vi.mock("../backend/services/lexai-request.service", async () => ({
  ...(await vi.importActual<
    typeof import("../backend/services/lexai-request.service")
  >("../backend/services/lexai-request.service")),
  readLexaiRequest: vi.fn(),
}));
import { appRouter } from "../backend/routers";
import * as db from "../backend/db";
import { runLexaiAnalysis } from "../backend/services/lexai-analysis.service";
import {
  readLexaiRequest,
  LexaiRequestError,
} from "../backend/services/lexai-request.service";
const oldEnv = (globalThis as any).ENV;
const caller = (id = 42) =>
  appRouter.createCaller({
    req: { headers: {}, method: "POST" },
    user: { id, email: "synthetic@example.invalid", name: "Offline student" },
    setCookie: () => {},
    clearCookie: () => {},
  } as any);
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(db.getDb).mockResolvedValue({
    $client: { synthetic: true },
  } as any);
  vi.mocked(db.getActiveLexaiSubscription).mockResolvedValue({
    id: 1,
    userId: 42,
    isActive: true,
    isPaused: false,
    isPendingActivation: false,
    paymentStatus: "completed",
    endDate: "2099-01-01T00:00:00Z",
  } as any);
  (globalThis as any).ENV = {
    VIDEOS_BUCKET: { put: vi.fn().mockResolvedValue({}) },
  };
});
afterEach(() => {
  (globalThis as any).ENV = oldEnv;
});
describe("LexAI authenticated route contract", () => {
  it("passes explicit request/session/parent identities without changing language or loading unbound history", async () => {
    const requestKey = crypto.randomUUID(),
      sessionKey = crypto.randomUUID(),
      parentRequestKey = crypto.randomUUID();
    vi.mocked(runLexaiAnalysis).mockResolvedValue({
      success: true,
      requestKey,
      result: { version: 2 },
      analysis: "synthetic",
    } as any);
    await caller().lexai.analyzeH4({
      requestKey,
      sessionKey,
      parentRequestKey,
      imageUrl: "https://videos.xflexacademy.com/lexai/42/synthetic.png",
      language: "en",
    });
    expect(runLexaiAnalysis).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 42, subscriptionId: 1 }),
      "h4",
      expect.objectContaining({
        language: "en",
        parentRequestKey,
        requestKey,
        sessionKey,
      })
    );
    expect(db.getAdminByEmail).toHaveBeenCalledTimes(1); // Existing user-only auth lookup; no second analysis-specific lookup.
  });
  it("returns a recoverable ambiguity message instead of a raw provider failure", async () => {
    vi.mocked(runLexaiAnalysis).mockRejectedValueOnce(
      new LexaiRequestError("unknown")
    );
    await expect(
      caller().lexai.analyzeM15({
        imageUrl: "https://example.invalid/image.png",
      })
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringContaining("لم يتأكد"),
    });
  });
  it("only looks up the current account request and never accepts a caller-supplied userId", async () => {
    const requestKey = crypto.randomUUID();
    vi.mocked(readLexaiRequest).mockResolvedValueOnce(null);
    expect(
      await caller(43).lexai.getRequest({ requestKey, userId: 42 } as any)
    ).toBeNull();
    expect(readLexaiRequest).toHaveBeenCalledWith(
      expect.anything(),
      43,
      requestKey
    );
  });
  it("rejects non-images and generates an owned opaque filename for valid uploads", async () => {
    const c = caller();
    await expect(
      c.lexai.uploadImage({
        fileName: "private-name.png",
        contentType: "image/png",
        fileData: Buffer.from("not image").toString("base64"),
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const fileData =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=";
    const result = await c.lexai.uploadImage({
      fileName: "private-name.png",
      contentType: "image/png",
      fileData,
    });
    expect(result.key).toMatch(/^lexai\/42\/[a-f0-9-]+\.png$/);
    expect(result.key).not.toContain("private-name");
  });
});
