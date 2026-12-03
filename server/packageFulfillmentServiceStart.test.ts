import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { readFileSync } from "node:fs";
import { createLocalD1Database } from "../backend/_core/localD1";
import {
  fulfillPackageEntitlements,
  getDb,
  getUserLexaiSubscription,
  getActiveRecommendationSubscription,
  activateStudentSubscriptions,
  processExpiredFreezes,
  renewPackageEntitlements,
  pauseLexaiSubscription,
  resumeLexaiSubscription,
  pauseRecommendationSubscription,
  resumeRecommendationSubscription,
} from "../backend/db";

const now = "2026-11-16T12:53:35.029Z";
const originalActivation = "2026-10-20T10:24:34.185Z";
const oldDeadline = "2026-11-03T10:24:34.185Z";
const originalExpiry = "2026-12-03T10:24:34.185Z";
let binding: Awaited<ReturnType<typeof createLocalD1Database>>;

beforeAll(async () => {
  binding = await createLocalD1Database(":memory:");
  // Read the same in-memory connection through D1, so all assertions exercise
  // the real fulfillment SQL rather than mocking its subscription helpers.
  await binding.exec(
    readFileSync(
      new URL("./fixtures/timed-service-fulfillment-base.sql", import.meta.url),
      "utf8"
    )
  );
  await binding.exec(
    "ALTER TABLE lexaiSubscriptions ADD COLUMN pendingDurationDays INTEGER; ALTER TABLE recommendationSubscriptions ADD COLUMN pendingDurationDays INTEGER;"
  );
  await binding.exec(
    "CREATE TABLE registrationKeys(id INTEGER PRIMARY KEY,email TEXT,packageId INTEGER,activatedAt TEXT,entitlementDays INTEGER);"
  );
  await getDb({ DB: binding });
});

const exec = (sql: string) => binding.exec(sql);
const rows = async (table: string) =>
  (await binding.prepare(`SELECT * FROM ${table} ORDER BY id`).all()).results;
const lexai = async () =>
  (await rows("lexaiSubscriptions"))[0] as Record<string, unknown>;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(now));
  await exec(`
    DELETE FROM lexaiSubscriptions; DELETE FROM recommendationSubscriptions;
    DELETE FROM packageSubscriptions; DELETE FROM packageCourses;
    DELETE FROM enrollments; DELETE FROM courses; DELETE FROM packages;
    DELETE FROM users; DELETE FROM admin_settings;
    INSERT INTO users(id,email,passwordHash,name,firstPackageActivatedAt,brokerOnboardingComplete)
      VALUES(42,'student@example.test','synthetic','Test student','${originalActivation}',0);
    INSERT INTO packages(id,slug,nameEn,nameAr,includesLexai,includesRecommendations,renewalPeriodDays)
      VALUES(1,'basic','Basic','Basic',0,1,30),(2,'comprehensive','Comprehensive','Comprehensive',1,1,30);
    INSERT INTO courses(id,titleEn,titleAr,descriptionEn,descriptionAr) VALUES(1,'Test course','Test course','Synthetic course','Synthetic course');
    INSERT INTO packageCourses(packageId,courseId) VALUES(1,1),(2,1);
    INSERT INTO enrollments(userId,courseId,progressPercentage,completedEpisodes,isSubscriptionActive)
      VALUES(42,1,100,39,1);
    INSERT INTO packageSubscriptions(userId,packageId,startDate) VALUES(42,1,'${originalActivation}');
    INSERT INTO recommendationSubscriptions(userId,isActive,isPendingActivation,startDate,endDate,paymentAmount)
      VALUES(42,1,0,'${oldDeadline}','${originalExpiry}',0);
  `);
});

afterEach(() => vi.useRealTimers());
afterAll(() => (binding as unknown as { close(): void }).close());

describe("service availability when fulfilling package upgrades", () => {
  it("gives a newly introduced LexAI the full key duration after the Basic protection deadline", async () => {
    const originalEnrollment = await rows("enrollments");
    await fulfillPackageEntitlements(42, 2, undefined, 30, 100);
    expect(await lexai()).toMatchObject({
      startDate: now,
      studentActivatedAt: now,
      endDate: "2026-12-16T12:53:35.029Z",
      isActive: 1,
      isPendingActivation: 0,
      messagesUsed: 0,
    });
    expect((await rows("recommendationSubscriptions"))[0]).toMatchObject({
      startDate: oldDeadline,
      endDate: "2027-01-02T10:24:34.185Z",
    });
    expect(await rows("enrollments")).toEqual(originalEnrollment);
    expect((await rows("users"))[0]).toMatchObject({
      firstPackageActivatedAt: originalActivation,
    });

    // A repeated sync cannot grant another month or erase the previous access.
    const subscriptions = {
      lexai: await rows("lexaiSubscriptions"),
      rec: await rows("recommendationSubscriptions"),
    };
    await fulfillPackageEntitlements(42, 2, undefined, 30, 100);
    expect({
      lexai: await rows("lexaiSubscriptions"),
      rec: await rows("recommendationSubscriptions"),
    }).toEqual(subscriptions);
    vi.setSystemTime(new Date("2026-12-03T12:00:00Z"));
    await expect(getUserLexaiSubscription(42)).resolves.toMatchObject({
      endDate: "2026-12-16T12:53:35.029Z",
    });
  });

  it("uses the custom key duration for new services, including missing Recommendations", async () => {
    await exec("DELETE FROM recommendationSubscriptions");
    await fulfillPackageEntitlements(42, 2, undefined, 45, 100);
    expect(await lexai()).toMatchObject({
      startDate: now,
      endDate: "2026-12-31T12:53:35.029Z",
    });
    expect((await rows("recommendationSubscriptions"))[0]).toMatchObject({
      startDate: now,
      endDate: "2026-12-31T12:53:35.029Z",
    });
  });

  it("retains deadline activation for a service that actually existed as pending", async () => {
    await exec(`INSERT INTO lexaiSubscriptions(userId,isActive,isPendingActivation,startDate,endDate,maxActivationDate,paymentAmount)
      VALUES(42,1,1,'${originalActivation}','2026-11-19T10:24:34.185Z','${oldDeadline}',0);`);
    await fulfillPackageEntitlements(42, 2, undefined, 30, 100);
    expect(await lexai()).toMatchObject({
      startDate: oldDeadline,
      endDate: originalExpiry,
      isPendingActivation: 0,
    });
  });

  it("retains the study period for a first purchase that is not ready", async () => {
    await exec(`DELETE FROM recommendationSubscriptions; DELETE FROM packageSubscriptions;
      UPDATE users SET firstPackageActivatedAt='${now}';
      UPDATE enrollments SET progressPercentage=10,completedEpisodes=4;`);
    await fulfillPackageEntitlements(42, 2, undefined, 30, 100);
    expect(await lexai()).toMatchObject({
      startDate: now,
      isPendingActivation: 1,
      studentActivatedAt: null,
      maxActivationDate: "2026-11-30T12:53:35.029Z",
      endDate: "2026-12-16T12:53:35.029Z",
    });
  });

  it("stacks an already active service without resetting its usage or start", async () => {
    await exec(`INSERT INTO lexaiSubscriptions(userId,isActive,isPendingActivation,startDate,studentActivatedAt,endDate,paymentAmount,messagesUsed)
      VALUES(42,1,0,'${oldDeadline}','${oldDeadline}','${originalExpiry}',0,42);`);
    await fulfillPackageEntitlements(42, 2, undefined, 30, 100);
    expect(await lexai()).toMatchObject({
      startDate: oldDeadline,
      studentActivatedAt: oldDeadline,
      endDate: "2027-01-02T10:24:34.185Z",
      messagesUsed: 42,
    });
  });

  it("does not replace unconsumed pending days when a renewal is added", async () => {
    vi.setSystemTime(new Date("2026-10-25T10:24:34.185Z"));
    await exec(
      `UPDATE recommendationSubscriptions SET isPendingActivation=1,startDate='${originalActivation}',maxActivationDate='${oldDeadline}',endDate='2026-11-19T10:24:34.185Z';`
    );
    await renewPackageEntitlements(42, 1, undefined, 30);
    expect((await rows("recommendationSubscriptions"))[0]).toMatchObject({
      isPendingActivation: 1,
      endDate: "2026-12-19T10:24:34.185Z",
      maxActivationDate: oldDeadline,
    });
  });

  it.each([
    [
      "LexAI",
      pauseLexaiSubscription,
      resumeLexaiSubscription,
      "lexaiSubscriptions",
    ],
    [
      "Recommendations",
      pauseRecommendationSubscription,
      resumeRecommendationSubscription,
      "recommendationSubscriptions",
    ],
  ] as const)(
    "preserves exact time and makes repeated %s pause/resume harmless",
    async (_name, pause, resume, table) => {
      await exec(`DELETE FROM recommendationSubscriptions;
      INSERT INTO ${table}(id,userId,startDate,endDate,paymentAmount) VALUES(50,42,'${now}','2026-11-17T15:53:35.029Z',0);`);
      await pause(50, "Test freeze");
      const frozen = await rows(table);
      vi.setSystemTime(new Date("2026-11-17T12:53:35.029Z"));
      await pause(50, "Repeated request");
      expect(await rows(table)).toEqual(frozen);
      await resume(50);
      expect((await rows(table))[0]).toMatchObject({
        isPaused: 0,
        endDate: "2026-11-18T15:53:35.029Z",
      });
      const resumed = await rows(table);
      await resume(50);
      expect(await rows(table)).toEqual(resumed);
    }
  );

  it("cannot revive a revoked subscription through resume", async () => {
    await exec(
      `INSERT INTO lexaiSubscriptions(id,userId,isActive,isPaused,startDate,endDate,paymentAmount) VALUES(50,42,0,1,'${now}','2026-12-01T12:53:35.029Z',0);`
    );
    await expect(resumeLexaiSubscription(50)).rejects.toThrow();
    expect(await lexai()).toMatchObject({ isActive: 0, isPaused: 1 });
  });

  it("retains sixty paid days when a renewed pending balance is activated", async () => {
    vi.setSystemTime(new Date("2026-10-25T10:24:34.185Z"));
    await exec(
      `UPDATE recommendationSubscriptions SET isPendingActivation=1,pendingDurationDays=30,startDate='${originalActivation}',maxActivationDate='${oldDeadline}',endDate='2026-11-19T10:24:34.185Z';`
    );
    await renewPackageEntitlements(42, 1, undefined, 30);
    const result = await activateStudentSubscriptions(42, "manual");
    expect(result.services[0]).toMatchObject({
      startDate: "2026-10-25T10:24:34.185Z",
      endDate: "2026-12-24T10:24:34.185Z",
    });
  });

  it("does not auto-resume revoked frozen services", async () => {
    await exec(
      `UPDATE recommendationSubscriptions SET isActive=0,isPaused=1,frozenUntil='2026-11-15T00:00:00Z';`
    );
    const before = await rows("recommendationSubscriptions");
    expect(await processExpiredFreezes()).toEqual([]);
    expect(await rows("recommendationSubscriptions")).toEqual(before);
  });

  it("accepts SQL UTC timestamps and denies access exactly at expiry", async () => {
    await exec(`DELETE FROM recommendationSubscriptions; INSERT INTO recommendationSubscriptions(userId,startDate,endDate,paymentAmount) VALUES(42,'2026-11-16 00:00:00','2026-11-16 13:00:00',0);
     INSERT INTO lexaiSubscriptions(userId,startDate,endDate,paymentAmount) VALUES(42,'2026-11-16 00:00:00','2026-11-16 13:00:00',0);`);
    expect(await getActiveRecommendationSubscription(42)).toBeDefined();
    expect(await getUserLexaiSubscription(42)).toBeDefined();
    vi.setSystemTime(new Date("2026-11-16T13:00:00.000Z"));
    expect(await getActiveRecommendationSubscription(42)).toBeUndefined();
    expect(await getUserLexaiSubscription(42)).toBeUndefined();
  });
});
