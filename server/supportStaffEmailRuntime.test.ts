import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { D1Database } from "@cloudflare/workers-types";
import { createLocalD1Database } from "../backend/_core/localD1";
import { queueSupportStaffEmail } from "../backend/services/support-staff-email.service";
const mocks = vi.hoisted(() => ({
  getDb: vi.fn(),
  getAdminSetting: vi.fn(),
  getConfiguredAdminNotificationEmails: vi.fn(),
  getPermanentlySuppressedEmailAddresses: vi.fn(),
  notifyStaffByEvent: vi.fn(),
  sendFrozenSupportStaffEmail: vi.fn(),
}));
vi.mock("../backend/db", () => mocks);
vi.mock("../backend/_core/email", () => ({
  sendFrozenSupportStaffEmail: mocks.sendFrozenSupportStaffEmail,
}));
import {
  runSupportStaffEmailJobs,
  supportProviderConfiguration,
} from "../backend/services/support-staff-email-runtime.service";

let database: D1Database;
const migration = readFileSync(
  new URL(
    "../database/migrations/144_support_staff_email_sessions.sql",
    import.meta.url
  ),
  "utf8"
);
let now: string;
beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubEnv("EMAIL_PROVIDER", "auto");
  vi.stubEnv("EMAIL_FROM", "support@example.com");
  vi.stubEnv("EMAIL_FROM_NAME", "Synthetic academy");
  vi.stubEnv("ZEPTOMAIL_API_URL", "https://api.zeptomail.com/v1.1/email");
  now = new Date(Date.now() - 60_000).toISOString();
  database = await createLocalD1Database(":memory:");
  await database.exec(`CREATE TABLE schema_migrations(migration_name TEXT PRIMARY KEY,source TEXT,notes TEXT);
    CREATE TABLE supportConversations(id INTEGER PRIMARY KEY,status TEXT,needsHuman INTEGER DEFAULT 0,needsHumanAt TEXT,updatedAt TEXT);
    CREATE TABLE supportMessages(id INTEGER PRIMARY KEY,conversationId INTEGER,senderId INTEGER,senderType TEXT,createdAt TEXT,deletedAt TEXT,isRead INTEGER DEFAULT 0);
    CREATE TABLE admins(id INTEGER PRIMARY KEY,email TEXT);
    CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT,staffNotificationPrefs TEXT);
    CREATE TABLE userRoles(userId INTEGER,role TEXT);
    INSERT INTO supportConversations VALUES(1,'open',0,NULL,'${now}');
    INSERT INTO admins VALUES(1,'admin@example.com');
    INSERT INTO users VALUES(2,'staff@example.com','{}'),(3,'other@example.com','{}');
    INSERT INTO userRoles VALUES(2,'support');`);
  await database.exec(migration);
  mocks.getDb.mockResolvedValue({ $client: database });
  mocks.getAdminSetting.mockResolvedValue("{}");
  mocks.getConfiguredAdminNotificationEmails.mockResolvedValue([
    "configured@example.com",
  ]);
  mocks.getPermanentlySuppressedEmailAddresses.mockResolvedValue(new Set());
  mocks.sendFrozenSupportStaffEmail.mockResolvedValue({
    requestId: "synthetic-request",
  });
});
afterEach(() => {
  (database as D1Database & { close(): void }).close();
  vi.unstubAllEnvs();
});
async function pending(providerVerified = 1) {
  await database
    .prepare(
      "UPDATE support_email_control SET mode='enforce',provider_verified=?,all_conversations=1 WHERE id=1"
    )
    .bind(providerVerified)
    .run();
  await database
    .prepare("INSERT INTO supportMessages VALUES(1,1,4,'client',?,NULL,0)")
    .bind(now)
    .run();
  await queueSupportStaffEmail(database, {
    conversationId: 1,
    sourceMessageId: 1,
    eventType: "new_support_message",
    to: "support@example.com",
    recipients: [
      { email: "staff@example.com", userId: 2 },
      { email: "configured@example.com" },
      { email: "admin@example.com" },
    ],
    subject: "Synthetic",
    text: "Open conversation",
    html: "<p>Open conversation</p>",
    providerConfig: supportProviderConfiguration(),
    now: new Date(now),
  });
}
describe("staff email runtime integration and authorization", () => {
  it("does no provider or notification work while off", async () => {
    expect(await runSupportStaffEmailJobs()).toEqual({
      attempted: 0,
      accepted: 0,
      review: 0,
    });
    expect(mocks.sendFrozenSupportStaffEmail).not.toHaveBeenCalled();
    expect(mocks.notifyStaffByEvent).not.toHaveBeenCalled();
  });
  it("keeps the same company copy and all originally eligible configured/admin/staff recipients", async () => {
    await pending();
    await runSupportStaffEmailJobs();
    expect(mocks.sendFrozenSupportStaffEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "support@example.com",
        recipients: [
          { email: "staff@example.com", userId: 2 },
          { email: "configured@example.com" },
          { email: "admin@example.com" },
        ],
      })
    );
  });
  it("sends application-only alerts without requiring or using provider idempotency", async () => {
    await pending(0);
    expect(await runSupportStaffEmailJobs()).toMatchObject({
      attempted: 1,
      accepted: 1,
      review: 0,
    });
    expect(mocks.sendFrozenSupportStaffEmail).toHaveBeenCalledWith(
      expect.objectContaining({ useProviderIdempotency: false })
    );
  });
  it("removes a revoked staff recipient before first send without adding a newly appointed member", async () => {
    await pending();
    await database.exec(
      "DELETE FROM userRoles WHERE userId=2; INSERT INTO userRoles VALUES(3,'support');"
    );
    await runSupportStaffEmailJobs();
    expect(mocks.sendFrozenSupportStaffEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        recipients: [
          { email: "configured@example.com" },
          { email: "admin@example.com" },
        ],
      })
    );
  });
  it("preserves suppression and individual staff preference checks", async () => {
    await pending();
    await database.exec(
      `UPDATE users SET staffNotificationPrefs='{"new_support_message":false}' WHERE id=2;`
    );
    mocks.getPermanentlySuppressedEmailAddresses.mockResolvedValue(
      new Set(["configured@example.com"])
    );
    await runSupportStaffEmailJobs();
    expect(mocks.sendFrozenSupportStaffEmail).toHaveBeenCalledWith(
      expect.objectContaining({ recipients: [{ email: "admin@example.com" }] })
    );
  });
  it("honors the global email preference and retains the support conversation", async () => {
    await pending();
    mocks.getAdminSetting.mockResolvedValue('{"new_support_message":false}');
    await runSupportStaffEmailJobs();
    expect(mocks.sendFrozenSupportStaffEmail).not.toHaveBeenCalled();
    expect(
      await database
        .prepare("SELECT COUNT(*) n FROM supportMessages")
        .first("n")
    ).toBe(1);
  });
  it("holds provider configuration changes for review instead of losing or sending the pending alert", async () => {
    await pending();
    vi.stubEnv("EMAIL_FROM", "changed@example.com");
    expect(await runSupportStaffEmailJobs()).toMatchObject({
      review: 1,
      attempted: 0,
    });
    expect(mocks.sendFrozenSupportStaffEmail).not.toHaveBeenCalled();
    expect(
      await database
        .prepare("SELECT reason FROM support_email_dispatches")
        .first("reason")
    ).toBe("provider_configuration_changed");
  });
  it("stops provider work when compatibility verification is withdrawn", async () => {
    await pending();
    await database
      .prepare("UPDATE support_email_control SET provider_verified=0")
      .run();
    expect(await runSupportStaffEmailJobs()).toMatchObject({
      attempted: 0,
      review: 1,
    });
    expect(mocks.sendFrozenSupportStaffEmail).not.toHaveBeenCalled();
    expect(
      await database
        .prepare("SELECT state FROM support_email_dispatches")
        .first("state")
    ).toBe("review");
  });
});
