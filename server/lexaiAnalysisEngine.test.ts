import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
vi.mock("../backend/_core/lexai", async () => ({
  ...(await vi.importActual<typeof import("../backend/_core/lexai")>(
    "../backend/_core/lexai"
  )),
  analyzeLexai: vi.fn(),
}));
import { analyzeLexai, LexaiAnalysisError } from "../backend/_core/lexai";
import { runLexaiAnalysis } from "../backend/services/lexai-analysis.service";
import {
  readLexaiRequest,
  replayLexaiRequest,
  clearLexaiHistory,
  claimLexaiRequest,
  startLexaiProvider,
  completeLexaiRequest,
} from "../backend/services/lexai-request.service";
import { validateLexaiResult, formatLexaiResult } from "../shared/lexai";
import { syntheticFx } from "./fixtures/lexaiAnalysis";
import { lexaiDatabase } from "./fixtures/lexaiDatabase";
let db: Awaited<ReturnType<typeof lexaiDatabase>>;
const image = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=",
  "base64"
);
const bucket = {
  get: vi.fn(async () => ({
    size: image.length,
    arrayBuffer: async () => Uint8Array.from(image).buffer,
  })),
};
const input = () => ({
  requestKey: crypto.randomUUID(),
  sessionKey: crypto.randomUUID(),
  imageUrl: "https://videos.xflexacademy.com/lexai/42/synthetic.png",
  language: "ar" as const,
});
const deps = () => ({
  database: db,
  bucket: bucket as any,
  userId: 42,
  subscriptionId: 1,
});
const answer = (flow: "m15" | "h4" = "m15") => {
  const raw = syntheticFx();
  raw.timeframe = flow === "h4" ? "H4" : "M15";
  const result = validateLexaiResult(raw, {
    flow,
    language: "ar",
    policy: { goldUnit: "broker_point" },
  });
  return {
    id: "synthetic-api",
    model: "gpt-6-luna",
    result,
    text: formatLexaiResult(result),
  };
};
beforeEach(async () => {
  db = await lexaiDatabase();
  vi.clearAllMocks();
  vi.mocked(analyzeLexai).mockImplementation(async params =>
    answer(params.flow === "h4" ? "h4" : "m15")
  );
});
afterEach(() => {
  (db as any).close();
});
describe("LexAI end-to-end operation lifecycle with an offline provider", () => {
  it("coalesces concurrent/replayed requests before a second provider call", async () => {
    const payload = input();
    let release!: () => void;
    let started!: () => void;
    const arrived = new Promise<void>(r => {
      started = r;
    });
    const latch = new Promise<void>(r => {
      release = r;
    });
    vi.mocked(analyzeLexai).mockImplementationOnce(async () => {
      started();
      await latch;
      return answer();
    });
    const first = runLexaiAnalysis(deps(), "m15", payload);
    await arrived;
    await expect(
      runLexaiAnalysis(deps(), "m15", payload)
    ).rejects.toMatchObject({ code: "pending" });
    release();
    const response = await first;
    expect(await runLexaiAnalysis(deps(), "m15", payload)).toEqual(response);
    expect(analyzeLexai).toHaveBeenCalledTimes(1);
    expect(
      await db
        .prepare("SELECT messagesUsed FROM lexaiSubscriptions WHERE id=1")
        .first<number>("messagesUsed")
    ).toBe(8);
  });
  it("binds H4 to the exact M15 account, session and instrument context", async () => {
    const m15 = input();
    const parent = await runLexaiAnalysis(deps(), "m15", m15);
    const h4 = {
      ...input(),
      sessionKey: m15.sessionKey,
      parentRequestKey: parent.requestKey,
    };
    await runLexaiAnalysis(deps(), "h4", h4);
    const context = JSON.parse(
      vi.mocked(analyzeLexai).mock.calls.at(-1)![0].previousAnalysis!
    );
    expect(context).toEqual({
      instrument: "USDCAD",
      timeframe: "M15",
      outcome: "conditional_setup",
      reason: "confirmation",
      side: "buy",
    });
    expect(analyzeLexai).toHaveBeenLastCalledWith(
      expect.objectContaining({
        flow: "h4",
        parentInstrument: "USDCAD",
        previousAnalysis: expect.stringContaining("USDCAD"),
      })
    );
    await expect(
      runLexaiAnalysis(deps(), "h4", {
        ...h4,
        requestKey: crypto.randomUUID(),
        sessionKey: crypto.randomUUID(),
      })
    ).rejects.toMatchObject({ code: "parent" });
    await expect(
      runLexaiAnalysis({ ...deps(), userId: 43, subscriptionId: 2 }, "h4", {
        ...h4,
        requestKey: crypto.randomUUID(),
      })
    ).rejects.toMatchObject({ code: "parent" });
  });
  it("persists only a diagnostic code and never bills or resends a rejected response", async () => {
    const payload = input();
    vi.mocked(analyzeLexai).mockRejectedValueOnce(
      new LexaiAnalysisError("invalid_output", false, "invalid_json")
    );
    for (let i = 0; i < 2; i++)
      await expect(
        runLexaiAnalysis(deps(), "m15", payload)
      ).rejects.toMatchObject({ code: "failed" });
    expect(analyzeLexai).toHaveBeenCalledTimes(1);
    expect(bucket.get).toHaveBeenCalledTimes(1);
    expect(await readLexaiRequest(db, 42, payload.requestKey)).toMatchObject({
      state: "failed",
      error_code: "invalid_output:invalid_json",
      assistant_message_id: null,
      user_message_id: null,
    });
    expect(
      await db
        .prepare("SELECT messagesUsed FROM lexaiSubscriptions WHERE id=1")
        .first("messagesUsed")
    ).toBe(7);
  });
  it("rejects an H4 parent from a different subscription before accessing the chart", async () => {
    const payload = input();
    await runLexaiAnalysis(deps(), "m15", payload);
    await expect(
      runLexaiAnalysis({ ...deps(), subscriptionId: 99 }, "h4", {
        ...input(),
        sessionKey: payload.sessionKey,
        parentRequestKey: payload.requestKey,
      })
    ).rejects.toMatchObject({ code: "parent" });
    expect(analyzeLexai).toHaveBeenCalledTimes(1);
    expect(bucket.get).toHaveBeenCalledTimes(1);
  });
  it("does not reuse an old M15 context for a new H4 analysis", async () => {
    const payload = input();
    const row = await claimLexaiRequest(
      db,
      {
        userId: 42,
        subscriptionId: 1,
        flow: "m15",
        requestKey: payload.requestKey,
        sessionKey: payload.sessionKey,
        requestHash: "a".repeat(64),
        parentRequestKey: null,
      },
      "2020-01-01T00:00:00Z"
    );
    await startLexaiProvider(db, row.row);
    const result = answer();
    await completeLexaiRequest(db, row.row, {
      ...result,
      providerId: result.id,
      userContent: "M15",
    });
    await expect(
      runLexaiAnalysis(deps(), "h4", {
        ...input(),
        sessionKey: payload.sessionKey,
        parentRequestKey: payload.requestKey,
      })
    ).rejects.toMatchObject({ code: "parent" });
    expect(analyzeLexai).not.toHaveBeenCalled();
  });
  it("retains ambiguous failures without automatically issuing the request again", async () => {
    const payload = input();
    vi.mocked(analyzeLexai).mockRejectedValueOnce(
      new LexaiAnalysisError("unknown", true)
    );
    await expect(
      runLexaiAnalysis(deps(), "m15", payload)
    ).rejects.toMatchObject({ code: "unknown" });
    await expect(
      runLexaiAnalysis(deps(), "m15", payload)
    ).rejects.toMatchObject({ code: "unknown" });
    expect(analyzeLexai).toHaveBeenCalledTimes(1);
    expect((await readLexaiRequest(db, 42, payload.requestKey))?.state).toBe(
      "unknown"
    );
    expect(
      await db
        .prepare("SELECT count(*) AS n FROM lexaiMessages")
        .first<number>("n")
    ).toBe(0);
  });
  it("recovers a successful commit after its response is lost without generating again", async () => {
    const payload = input();
    const original = db.batch.bind(db);
    let fail = true;
    db.batch = async (...args: any[]) => {
      const result = await (original as any)(...args);
      if (fail) {
        fail = false;
        throw Error("synthetic lost commit response");
      }
      return result;
    };
    await expect(
      runLexaiAnalysis(deps(), "m15", payload)
    ).rejects.toMatchObject({ code: "unknown" });
    const row = await readLexaiRequest(db, 42, payload.requestKey);
    expect(row?.state).toBe("completed");
    expect(replayLexaiRequest(row!).analysis).toContain("1.4230");
    await runLexaiAnalysis(deps(), "m15", payload);
    expect(analyzeLexai).toHaveBeenCalledTimes(1);
  });
  it("does not let clearing history race a late provider completion", async () => {
    const payload = input();
    let release!: () => void;
    let started!: () => void;
    const arrived = new Promise<void>(r => {
      started = r;
    });
    const latch = new Promise<void>(r => {
      release = r;
    });
    vi.mocked(analyzeLexai).mockImplementationOnce(async () => {
      started();
      await latch;
      return answer();
    });
    const pending = runLexaiAnalysis(deps(), "m15", payload);
    await arrived;
    await clearLexaiHistory(db, 42);
    release();
    await expect(pending).rejects.toMatchObject({ code: "cleared" });
    expect(
      await db
        .prepare("SELECT count(*) AS n FROM lexaiMessages")
        .first<number>("n")
    ).toBe(0);
  });
  it("rejects a foreign image before any provider call and saves a diagnosable failed attempt", async () => {
    const payload = {
      ...input(),
      imageUrl: "https://videos.xflexacademy.com/lexai/43/synthetic.png",
    };
    await expect(
      runLexaiAnalysis(deps(), "m15", payload)
    ).rejects.toMatchObject({ code: "failed", detail: "image_unavailable" });
    expect(analyzeLexai).not.toHaveBeenCalled();
    expect((await readLexaiRequest(db, 42, payload.requestKey))?.state).toBe(
      "failed"
    );
  });
});
