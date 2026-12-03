import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createLocalD1Database } from "../backend/_core/localD1";
import {
  applyStandardPackageOperation,
  claimStandardPackageKey,
  planServiceGrant,
} from "../backend/services/standard-package-entitlements.service";
let database: Awaited<ReturnType<typeof createLocalD1Database>>;
const now = "2026-11-16T12:53:35.029Z";
const anchor = "2026-10-20T10:24:34.185Z";
const deadline = "2026-11-03T10:24:34.185Z";
const expiry = "2026-12-03T10:24:34.185Z";
beforeEach(async () => {
  database = await createLocalD1Database(":memory:");
  await database.exec(
    readFileSync(
      new URL("./fixtures/timed-service-fulfillment-base.sql", import.meta.url),
      "utf8"
    )
  );
  await database.exec(`CREATE TABLE schema_migrations(migration_name TEXT PRIMARY KEY,source TEXT,notes TEXT);
 CREATE TABLE registrationKeys(id INTEGER PRIMARY KEY,keyCode TEXT,email TEXT,packageId INTEGER,orderId INTEGER,isActive INTEGER DEFAULT 1,activatedAt TEXT);
 INSERT INTO users(id,email,passwordHash,firstPackageActivatedAt,brokerOnboardingComplete) VALUES(42,'student@example.test','synthetic','${anchor}',0);
 INSERT INTO packages(id,slug,nameEn,nameAr,packageType,includesLexai,includesRecommendations) VALUES(1,'basic','Basic','Basic','standard',0,1),(2,'comprehensive','Comprehensive','Comprehensive','standard',1,1);
 INSERT INTO courses(id,titleEn,titleAr,descriptionEn,descriptionAr) VALUES(1,'Course','Course','Test','Test');
 INSERT INTO packageCourses(packageId,courseId) VALUES(1,1),(2,1);
 INSERT INTO enrollments(userId,courseId,progressPercentage) VALUES(42,1,100);
 INSERT INTO packageSubscriptions(userId,packageId,startDate) VALUES(42,1,'${anchor}');
 INSERT INTO recommendationSubscriptions(userId,startDate,endDate,paymentAmount) VALUES(42,'${deadline}','${expiry}',0);
 INSERT INTO registrationKeys(id,keyCode,email,packageId,orderId) VALUES(500,'synthetic','student@example.test',2,100),(501,'synthetic2','student@example.test',2,101);`);
  await database.exec(
    readFileSync(
      new URL(
        "../database/migrations/150_standard_package_entitlement_operations.sql",
        import.meta.url
      ),
      "utf8"
    )
  );
});
afterEach(() => (database as unknown as { close(): void }).close());
const rows = async (table: string) =>
  (
    await database
      .prepare(
        `SELECT * FROM ${table} ORDER BY ${table === "standard_package_entitlement_operations" ? "key_id" : "id"}`
      )
      .all<Record<string, any>>()
  ).results;
const claim = (
  keyId = 500,
  kind: "fresh" | "upgrade" | "renewal" = "upgrade",
  days = 30
) =>
  claimStandardPackageKey(database, {
    keyId,
    userId: 42,
    packageId: 2,
    email: "student@example.test",
    activatedAt: now,
    days,
    kind,
  });
const apply = (keyId = 500) =>
  applyStandardPackageOperation(database, keyId, 42, new Date(now));

describe("atomic standard-package operations", () => {
  it("grants the new service for its full duration and carries previous time once", async () => {
    await claim();
    await apply();
    expect((await rows("lexaiSubscriptions"))[0]).toMatchObject({
      startDate: now,
      endDate: "2026-12-16T12:53:35.029Z",
      isPendingActivation: 0,
    });
    expect((await rows("recommendationSubscriptions"))[0].endDate).toBe(
      "2027-01-02T10:24:34.185Z"
    );
    expect(
      (await rows("standard_package_entitlement_operations"))[0]
    ).toMatchObject({ status: "applied", entitlement_days: 30 });
  });
  it("rolls the key claim back if the durable operation cannot be saved", async () => {
    await database.exec(
      `CREATE TRIGGER reject_op BEFORE INSERT ON standard_package_entitlement_operations BEGIN SELECT RAISE(ABORT,'receipt unavailable'); END;`
    );
    await expect(claim()).rejects.toThrow("receipt unavailable");
    expect((await rows("registrationKeys"))[0].activatedAt).toBeNull();
  });
  it("rolls back all services and the receipt on a write failure and safely retries", async () => {
    await claim();
    const before = await rows("recommendationSubscriptions");
    await database.exec(
      `CREATE TRIGGER reject_lexai BEFORE INSERT ON lexaiSubscriptions BEGIN SELECT RAISE(ABORT,'service unavailable'); END;`
    );
    await expect(apply()).rejects.toThrow("service unavailable");
    expect(await rows("recommendationSubscriptions")).toEqual(before);
    expect(
      (await rows("standard_package_entitlement_operations"))[0].status
    ).toBe("pending");
    expect((await rows("packageSubscriptions")).length).toBe(1);
    await database.exec("DROP TRIGGER reject_lexai");
    await apply();
    expect((await rows("lexaiSubscriptions"))[0].endDate).toBe(
      "2026-12-16T12:53:35.029Z"
    );
  });
  it("handles simultaneous application of the same key exactly once", async () => {
    await claim();
    await Promise.all([apply(), apply()]);
    const saved = await rows("lexaiSubscriptions");
    await apply();
    expect(await rows("lexaiSubscriptions")).toEqual(saved);
    expect((await rows("recommendationSubscriptions"))[0].endDate).toBe(
      "2027-01-02T10:24:34.185Z"
    );
  });
  it("does not lose either renewal when two keys read the same initial state", async () => {
    await claim();
    await apply();
    await claim(501, "renewal");
    await database.exec(
      `INSERT INTO registrationKeys(id,email,packageId) VALUES(502,'student@example.test',2);`
    );
    await claim(502, "renewal");
    await Promise.all([apply(501), apply(502)]);
    expect((await rows("lexaiSubscriptions"))[0].endDate).toBe(
      "2027-02-14T12:53:35.029Z"
    );
  });
  it("does not grant to the wrong owner or resurrect a blocked account", async () => {
    await expect(
      claimStandardPackageKey(database, {
        keyId: 500,
        userId: 42,
        packageId: 2,
        email: "other@example.test",
        activatedAt: now,
        days: 30,
        kind: "upgrade",
      })
    ).resolves.toBeNull();
    await claim();
    await database.exec(
      "UPDATE users SET login_blocked_at='2026-11-16T12:00:00Z'"
    );
    await expect(apply()).rejects.toThrow("authorization");
    expect(
      (await rows("standard_package_entitlement_operations"))[0].status
    ).toBe("pending");
  });
  it("does not replay historical activated keys without a durable operation", async () => {
    await database.exec(
      `UPDATE registrationKeys SET activatedAt='${anchor}' WHERE id=500`
    );
    expect(await apply()).toBe(false);
    expect(await rows("lexaiSubscriptions")).toEqual([]);
  });
  it("stacks a custom duration while preserving a freeze and usage", async () => {
    await database.exec(
      `INSERT INTO lexaiSubscriptions(userId,startDate,endDate,paymentAmount,isPaused,pausedAt,pausedRemainingDays,messagesUsed) VALUES(42,'${anchor}','2026-11-10T15:00:00Z',0,1,'2026-11-10T12:00:00Z',1,42);`
    );
    await claim(500, "renewal", 45);
    await apply();
    expect((await rows("lexaiSubscriptions"))[0]).toMatchObject({
      isPaused: 1,
      pausedAt: "2026-11-10T12:00:00Z",
      endDate: "2026-12-25T15:00:00.000Z",
      messagesUsed: 42,
    });
  });
  it("leaves conflicting duplicate subscriptions untouched for review", async () => {
    await database.exec(
      `INSERT INTO recommendationSubscriptions(userId,startDate,endDate,paymentAmount) VALUES(42,'${deadline}','${expiry}',0);`
    );
    await claim();
    const before = await rows("recommendationSubscriptions");
    await expect(apply()).rejects.toThrow("Duplicate");
    expect(await rows("recommendationSubscriptions")).toEqual(before);
  });
  it("keeps applied evidence append-only", async () => {
    await claim();
    await apply();
    await expect(
      database.exec(
        "UPDATE standard_package_entitlement_operations SET entitlement_days=99 WHERE key_id=500"
      )
    ).rejects.toThrow("immutable");
    await expect(
      database.exec(
        "DELETE FROM standard_package_entitlement_operations WHERE key_id=500"
      )
    ).rejects.toThrow("append_only");
  });
});

describe("paid balance planning", () => {
  it("keeps the original protection deadline for an early upgrade while the first services are pending", () => {
    expect(
      planServiceGrant({
        current: null,
        now: "2026-10-25T10:00:00Z",
        days: 30,
        deadline,
        anchor,
        ready: false,
        kind: "upgrade",
        hasHistory: false,
        hasPendingHistory: true,
      })
    ).toMatchObject({
      isPendingActivation: 1,
      pendingDurationDays: 30,
      maxActivationDate: deadline,
      startDate: "2026-10-25T10:00:00.000Z",
    });
  });
  it("preserves a pending month and adds a second month before activation", () => {
    expect(
      planServiceGrant({
        current: {
          isPendingActivation: 1,
          startDate: anchor,
          endDate: "2026-11-19T10:24:34.185Z",
          maxActivationDate: deadline,
        },
        now: "2026-10-25T10:00:00Z",
        days: 30,
        deadline,
        anchor,
        ready: false,
        kind: "renewal",
        hasHistory: false,
      })
    ).toMatchObject({ endDate: "2026-12-19T10:24:34.185Z" });
  });
  it("does not backdate newly paid days when processing the old pending month very late", () => {
    expect(
      planServiceGrant({
        current: {
          isPendingActivation: 1,
          startDate: anchor,
          endDate: "2026-11-19T10:24:34.185Z",
          maxActivationDate: deadline,
        },
        now: "2027-01-01T00:00:00Z",
        days: 15,
        deadline,
        anchor,
        ready: false,
        kind: "renewal",
        hasHistory: false,
      })
    ).toMatchObject({ endDate: "2027-01-16T00:00:00.000Z" });
  });
  it("uses UTC duration across seasonal clock changes", () => {
    const patch = planServiceGrant({
      current: null,
      now: "2026-10-24T12:00:00Z",
      days: 2,
      deadline,
      anchor,
      ready: true,
      kind: "upgrade",
      hasHistory: false,
    });
    expect(Date.parse(patch.endDate) - Date.parse(patch.startDate)).toBe(
      2 * 86_400_000
    );
  });
});
