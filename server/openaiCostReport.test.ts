import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createLocalD1Database } from "../backend/_core/localD1";
import {
  getDb,
  getOpenAiUsageReport,
  recordOpenAiUsageEvent,
} from "../backend/db";
import { academyMonthStart } from "../shared/academyLocale";
import { OPENAI_PRICING_VERSION } from "../shared/openAiPricing";

const dir = mkdtempSync(join(tmpdir(), "ai-cost-"));
let database: Awaited<ReturnType<typeof createLocalD1Database>>;
beforeAll(async () => {
  const { default: Sqlite } = await import("better-sqlite3");
  const sqlite = new Sqlite(join(dir, "fixture.db"));
  sqlite.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,email TEXT);
    CREATE TABLE schema_migrations(migration_name TEXT UNIQUE,source TEXT,notes TEXT);
    CREATE TABLE openai_usage_events(id INTEGER PRIMARY KEY,user_id INTEGER,telegram_user_id TEXT,customer_id TEXT,endpoint TEXT,feature_name TEXT,flow_type TEXT,flow_id TEXT,action_type TEXT,model TEXT,request_mode TEXT,image_detail TEXT,timeframe TEXT,currency_pair TEXT,request_id TEXT,prompt_tokens INTEGER,completion_tokens INTEGER,total_tokens INTEGER,estimated_cost_usd REAL,success INTEGER,error_message TEXT,metadata TEXT,created_at TEXT);
    CREATE INDEX idx_openai_usage_created ON openai_usage_events(created_at);
    INSERT INTO openai_usage_events(id,feature_name,model,prompt_tokens,completion_tokens,total_tokens,estimated_cost_usd,success,created_at) VALUES
      (1,'lexai','gpt-4o-2024-08-06',1000,500,1500,0.0125,1,'2026-11-28T10:00:00.000Z'),
      (2,'support_chat','gpt-4o-mini',10000,2000,12000,0.0027,1,'2026-11-01T00:00:00.000Z'),
      (3,'support_chat','unknown-model',10,10,20,NULL,1,'2026-11-28T10:00:00.000Z'),
      (4,'support_chat','gpt-4o-mini',NULL,NULL,NULL,NULL,1,'2026-11-28T10:00:00.000Z'),
      (5,'moderation','omni-moderation-latest',NULL,NULL,NULL,NULL,1,'2026-11-28T10:00:00.000Z'),
      (6,'support_chat','gpt-4o-mini',NULL,NULL,NULL,NULL,0,'2026-11-28T10:00:00.000Z'),
      (7,'support_chat','gpt-4o-mini',10000,2000,12000,0.0027,1,'2026-10-31T21:59:59.999Z');`);
  const before = sqlite
    .prepare("SELECT * FROM openai_usage_events ORDER BY id")
    .all();
  sqlite.exec(
    readFileSync("database/migrations/146_openai_usage_pricing.sql", "utf8")
  );
  const after = sqlite
    .prepare("SELECT * FROM openai_usage_events ORDER BY id")
    .all()
    .map((row: any) => {
      const {
        cached_prompt_tokens,
        cache_write_prompt_tokens,
        pricing_version,
        ...original
      } = row;
      expect(cached_prompt_tokens).toBeNull();
      return original;
    });
  expect(after).toEqual(before);
  sqlite.close();
  database = await createLocalD1Database(join(dir, "fixture.db"));
  await getDb({ DB: database });
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-29T10:00:00.000Z"));
});
afterAll(() => {
  vi.useRealTimers();
  (database as any)?.close();
  rmSync(dir, { recursive: true, force: true });
});
describe("usage estimates and month scope on SQLite/D1", () => {
  it("reports corrected legacy costs, unknown coverage and original history separately", async () => {
    const report = await getOpenAiUsageReport(30, { period: "month" });
    expect(report.totals.totalCalls).toBe(6);
    expect(report.totals.totalCostUsd).toBeCloseTo(0.0102, 8);
    expect(report.estimation?.recordedCostUsd).toBeCloseTo(0.0152, 8);
    expect(report.estimation).toMatchObject({
      unknownCostCalls: 2,
      cacheUnknownCalls: 2,
      repricedCalls: 2,
      period: "month",
      startAt: "2026-10-31T22:00:00.000Z",
    });
    expect(
      (
        await database
          .prepare(
            "SELECT estimated_cost_usd FROM openai_usage_events WHERE id=1"
          )
          .first<any>()
      ).estimated_cost_usd
    ).toBe(0.0125);
    expect(
      report.byAction.reduce((sum, row) => sum + row.totalCostUsd, 0)
    ).toBeCloseTo(report.totals.totalCostUsd, 8);
  });
  it("keeps feature scopes separate and retains rolling windows", async () => {
    expect(
      (
        await getOpenAiUsageReport(30, {
          featureName: "support_chat",
          period: "month",
        })
      ).totals.totalCostUsd
    ).toBeCloseTo(0.0027, 8);
    expect(
      (await getOpenAiUsageReport(7, { featureName: "lexai" })).totals
        .totalCostUsd
    ).toBeCloseTo(0.0075, 8);
    expect(
      (await getOpenAiUsageReport(7, { featureName: "support_chat" }))
        .estimation?.unknownCostCalls
    ).toBe(2);
  });
  it("records and preserves cached usage with its pricing version", async () => {
    await recordOpenAiUsageEvent({
      featureName: "lexai",
      model: "gpt-6-luna",
      promptTokens: 1000,
      completionTokens: 500,
      totalTokens: 1500,
      cachedPromptTokens: 500,
      cacheWritePromptTokens: 400,
      pricingVersion: OPENAI_PRICING_VERSION,
      estimatedCostUsd: 0.000315,
      success: true,
    });
    expect(
      await database
        .prepare(
          "SELECT cached_prompt_tokens,cache_write_prompt_tokens,pricing_version FROM openai_usage_events WHERE id=8"
        )
        .first()
    ).toEqual({
      cached_prompt_tokens: 500,
      cache_write_prompt_tokens: 400,
      pricing_version: OPENAI_PRICING_VERSION,
    });
    expect(
      (await getOpenAiUsageReport(7, { featureName: "lexai" })).totals
        .totalCostUsd
    ).toBeCloseTo(0.007815, 8);
  });
  it("resolves winter, summer and UTC-date boundaries with Palestine rules", () => {
    expect(
      academyMonthStart(new Date("2026-07-15T00:00:00Z")).toISOString()
    ).toBe("2026-06-30T21:00:00.000Z");
    expect(
      academyMonthStart(new Date("2026-10-31T22:30:00Z")).toISOString()
    ).toBe("2026-10-31T22:00:00.000Z");
  });
});
it("separates high/low student costs, includes priced responses and isolates every aggregate", async () => {
  for (const [userId, detail, price] of [
    [41, "high", 0.000465],
    [41, "low", 0.000233],
    [42, "high", 0.001],
  ] as const)
    await recordOpenAiUsageEvent({
      userId,
      featureName: "lexai",
      requestMode: "vision",
      imageDetail: detail,
      model: "gpt-6-luna",
      pricingVersion: OPENAI_PRICING_VERSION,
      estimatedCostUsd: price,
      success: true,
    });
  await recordOpenAiUsageEvent({
    userId: 41,
    featureName: "lexai",
    model: "missing",
    success: true,
  });
  await recordOpenAiUsageEvent({
    userId: 41,
    featureName: "support_chat",
    model: "gpt-6-luna",
    pricingVersion: OPENAI_PRICING_VERSION,
    estimatedCostUsd: 1,
    success: true,
  });
  const report = await getOpenAiUsageReport(7, {
    featureName: "lexai",
    userId: 41,
  });
  expect(report.byUser).toHaveLength(1);
  expect(report.byUser[0]).toMatchObject({
    userId: 41,
    highImages: 1,
    lowImages: 1,
    pricedCalls: 2,
    totalCalls: 3,
  });
  for (const row of [
    report.totals,
    report.today,
    ...report.byUser,
    ...report.byDay,
    ...report.byUserDay,
    ...report.byAction,
  ])
    expect(row.totalCostUsd).toBeCloseTo(0.000698, 8);
  expect(report.estimation?.unknownCostCalls).toBe(1);
  expect(
    (await getOpenAiUsageReport(7, { featureName: "lexai", userId: 999 }))
      .byUser
  ).toHaveLength(0);
});
