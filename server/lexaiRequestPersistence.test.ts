import { beforeEach, afterEach, describe, it, expect } from "vitest";
import { lexaiDatabase } from "./fixtures/lexaiDatabase";
import { syntheticFx } from "./fixtures/lexaiAnalysis";
import { validateLexaiResult, formatLexaiResult } from "../shared/lexai";
import {
  claimLexaiRequest,
  startLexaiProvider,
  completeLexaiRequest,
  readLexaiRequest,
  replayLexaiRequest,
  clearLexaiHistory,
  failLexaiRequest,
  lexaiCompletionStatements,
  LEXAI_REQUEST_LOOKUP_SQL,
} from "../backend/services/lexai-request.service";
let db: Awaited<ReturnType<typeof lexaiDatabase>>;
beforeEach(async () => {
  db = await lexaiDatabase();
});
afterEach(() => {
  (db as any).close();
});
const key = () => crypto.randomUUID();
const identity = (overrides = {}) => ({
  userId: 42,
  requestKey: key(),
  requestHash: "a".repeat(64),
  sessionKey: key(),
  subscriptionId: 1,
  flow: "m15" as const,
  parentRequestKey: null,
  ...overrides,
});
const completion = () => {
  const result = validateLexaiResult(syntheticFx(), {
    flow: "m15",
    language: "ar",
    policy: { goldUnit: "broker_point" },
  });
  return {
    text: formatLexaiResult(result),
    result,
    providerId: "synthetic-provider-id",
    userContent: "M15",
    imageUrl: "https://example.invalid/owned.png",
  };
};
const counts = async () => ({
  messages: await db
    .prepare("SELECT count(*) AS n FROM lexaiMessages WHERE userId=42")
    .first<number>("n"),
  used: await db
    .prepare("SELECT messagesUsed FROM lexaiSubscriptions WHERE id=1")
    .first<number>("messagesUsed"),
});
describe("LexAI atomic SQL and request identity", () => {
  it("grants one claim across concurrent retries and commits exactly one message pair/counter", async () => {
    const input = identity();
    const claims = await Promise.all([
      claimLexaiRequest(db, input),
      claimLexaiRequest(db, input),
    ]);
    expect(claims.filter(c => c.owned)).toHaveLength(1);
    const owner = claims.find(c => c.owned)!;
    const loser = claims.find(c => !c.owned)!;
    expect(() => replayLexaiRequest(loser.row)).toThrow("pending");
    await startLexaiProvider(db, owner.row);
    const response = await completeLexaiRequest(db, owner.row, completion());
    expect(response.requestKey).toBe(input.requestKey);
    expect(await counts()).toEqual({ messages: 2, used: 8 });
    const replay = await claimLexaiRequest(db, input);
    expect(replay.owned).toBe(false);
    expect(replayLexaiRequest(replay.row)).toEqual(response);
    await expect(
      completeLexaiRequest(db, owner.row, completion())
    ).resolves.toEqual(response);
    expect(await counts()).toEqual({ messages: 2, used: 8 });
  });
  it("rejects conflicting inputs and isolates another account and session", async () => {
    const input = identity();
    await claimLexaiRequest(db, input);
    await expect(
      claimLexaiRequest(db, { ...input, requestHash: "b".repeat(64) })
    ).rejects.toThrow("conflict");
    await expect(
      claimLexaiRequest(db, { ...input, sessionKey: key() })
    ).rejects.toThrow("conflict");
    expect(await readLexaiRequest(db, 43, input.requestKey)).toBeNull();
    expect(
      (await claimLexaiRequest(db, { ...input, userId: 43, subscriptionId: 2 }))
        .owned
    ).toBe(true);
  });
  it("rolls back both messages, count and case when persistence fails halfway", async () => {
    const claim = await claimLexaiRequest(db, identity());
    await startLexaiProvider(db, claim.row);
    await db.exec(
      `CREATE TRIGGER synthetic_failure BEFORE INSERT ON lexaiMessages WHEN NEW.role='assistant' BEGIN SELECT RAISE(ABORT,'synthetic_commit_failure'); END;`
    );
    await expect(
      completeLexaiRequest(db, claim.row, completion())
    ).rejects.toThrow("synthetic_commit_failure");
    expect(await counts()).toEqual({ messages: 0, used: 7 });
    expect((await readLexaiRequest(db, 42, claim.row.request_key))?.state).toBe(
      "provider_pending"
    );
    await db.exec("DROP TRIGGER synthetic_failure");
    await completeLexaiRequest(db, claim.row, completion());
    expect(await counts()).toEqual({ messages: 2, used: 8 });
  });
  it("does not finalize against revoked/paused or expired access", async () => {
    const claim = await claimLexaiRequest(db, identity());
    await startLexaiProvider(db, claim.row);
    await db.exec("UPDATE lexaiSubscriptions SET isPaused=1 WHERE id=1");
    await expect(
      completeLexaiRequest(db, claim.row, completion())
    ).rejects.toThrow();
    expect(await counts()).toEqual({ messages: 0, used: 7 });
  });
  it("history deletion cancels in-flight commits and prevents cached resurrection", async () => {
    const claim = await claimLexaiRequest(db, identity());
    await startLexaiProvider(db, claim.row);
    await clearLexaiHistory(db, 42);
    await expect(
      completeLexaiRequest(db, claim.row, completion())
    ).rejects.toThrow("cleared");
    expect(await counts()).toEqual({ messages: 0, used: 7 });
    const next = await claimLexaiRequest(db, identity());
    await startLexaiProvider(db, next.row);
    await completeLexaiRequest(db, next.row, completion());
    await clearLexaiHistory(db, 42);
    expect(() => replayLexaiRequest({ ...next.row, state: "cleared" })).toThrow(
      "cleared"
    );
    expect(await counts()).toEqual({ messages: 0, used: 8 });
  });
  it("preserves a completed operation if a late error/status update arrives", async () => {
    const claim = await claimLexaiRequest(db, identity());
    await startLexaiProvider(db, claim.row);
    await completeLexaiRequest(db, claim.row, completion());
    await failLexaiRequest(db, claim.row, "unknown", true);
    expect((await readLexaiRequest(db, 42, claim.row.request_key))?.state).toBe(
      "completed"
    );
  });
  it("does not count an unsuitable image as a successful chart analysis", async () => {
    const claim = await claimLexaiRequest(db, identity());
    await startLexaiProvider(db, claim.row);
    const c = completion();
    c.result.outcome = "needs_image";
    c.result.setup = null;
    c.result.risk = null;
    await completeLexaiRequest(db, claim.row, c);
    expect(await counts()).toEqual({ messages: 2, used: 7 });
  });
  it("retains historical records and uses indexed plans for every new completion statement", async () => {
    await db.exec(
      "INSERT INTO lexaiMessages(userId,subscriptionId,role,content,createdAt) VALUES(42,1,'assistant','legacy unchanged','2026-01-01')"
    );
    const claim = await claimLexaiRequest(db, identity());
    const statements = lexaiCompletionStatements(
      db,
      claim.row,
      completion(),
      new Date().toISOString()
    );
    const plans: string[] = [];
    for (const statement of statements) {
      const s = statement as any;
      const plan = await db
        .prepare("EXPLAIN QUERY PLAN " + s.query)
        .bind(...s.values)
        .all<{ detail: string }>();
      plans.push(...plan.results.map(r => r.detail));
    }
    const lookup = await db
      .prepare("EXPLAIN QUERY PLAN " + LEXAI_REQUEST_LOOKUP_SQL)
      .bind(42, claim.row.request_key)
      .all<{ detail: string }>();
    plans.push(...lookup.results.map(r => r.detail));
    expect(plans.join("\n")).toContain("idx_lexai_messages_request_role");
    expect(plans.join("\n")).toContain(
      "sqlite_autoindex_lexai_analysis_requests_1"
    );
    expect(
      plans.filter(p => /\bSCAN\b/.test(p) && !p.includes("CONSTANT ROW"))
    ).toEqual([]);
    expect(
      await db
        .prepare(
          "SELECT content,analysisRequestKey,analysisResult FROM lexaiMessages WHERE id=1"
        )
        .first()
    ).toEqual({
      content: "legacy unchanged",
      analysisRequestKey: null,
      analysisResult: null,
    });
  });
});
