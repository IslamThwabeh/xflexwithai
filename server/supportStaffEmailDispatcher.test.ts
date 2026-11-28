import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { D1Database } from "@cloudflare/workers-types";
import { createLocalD1Database } from "../backend/_core/localD1";
// Transform the large database module during module loading, not a fixture hook.
// Each fixture still receives a fresh module instance via resetModules below.
import "../backend/db";
const sends = vi.hoisted(() => ({ legacy: vi.fn(), durable: vi.fn() }));
vi.mock("../backend/_core/email", async importOriginal => ({
  ...(await importOriginal<typeof import("../backend/_core/email")>()),
  sendStaffBccBatch: sends.legacy,
  sendFrozenSupportStaffEmail: sends.durable,
}));
let database: D1Database, api: typeof import("../backend/db");
const pending: Promise<unknown>[] = [];
let at: string;
beforeEach(async () => {
  vi.resetModules();
  vi.clearAllMocks();
  pending.length = 0;
  vi.stubEnv("EMAIL_FROM", "support@xflexacademy.com");
  vi.stubEnv("EMAIL_PROVIDER", "auto");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new Error("Unexpected real provider access"))
  );
  sends.legacy.mockResolvedValue({
    provider: "zeptomail",
    providerRequestId: "legacy-fixture",
  });
  sends.durable.mockResolvedValue({ requestId: "durable-fixture" });
  database = await createLocalD1Database(":memory:");
  at = new Date().toISOString();
  await database.exec(`CREATE TABLE schema_migrations(migration_name TEXT PRIMARY KEY,source TEXT,notes TEXT);
    CREATE TABLE supportConversations(id INTEGER PRIMARY KEY,status TEXT DEFAULT 'open',needsHuman INTEGER DEFAULT 0,needsHumanAt TEXT,updatedAt TEXT,closedAt TEXT);
    CREATE TABLE supportMessages(id INTEGER PRIMARY KEY,conversationId INTEGER,senderId INTEGER,senderType TEXT,content TEXT,isRead INTEGER DEFAULT 0,createdAt TEXT,deletedAt TEXT);
    CREATE TABLE admins(id INTEGER PRIMARY KEY,email TEXT);
    CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT,staffNotificationPrefs TEXT);
    CREATE TABLE userRoles(userId INTEGER,role TEXT);
    CREATE TABLE admin_settings(id INTEGER PRIMARY KEY,settingKey TEXT UNIQUE,settingValue TEXT,updatedAt TEXT);
    CREATE TABLE email_suppressions(id INTEGER PRIMARY KEY,email TEXT UNIQUE,reason TEXT,source TEXT,provider TEXT,metadata TEXT,is_active INTEGER,suppressed_at TEXT,created_at TEXT,updated_at TEXT);
    CREATE TABLE staff_notifications(id INTEGER PRIMARY KEY,userId INTEGER,eventType TEXT,titleEn TEXT,titleAr TEXT,contentEn TEXT,contentAr TEXT,actionUrl TEXT,metadata TEXT,isRead INTEGER,dedupe_key TEXT,createdAt TEXT,archivedAt TEXT,archiveReason TEXT,archiveBatchKey TEXT,UNIQUE(userId,dedupe_key));
    INSERT INTO supportConversations(id,updatedAt) VALUES(1,'${at}');
    INSERT INTO admins VALUES(1,'admin@example.com');
    INSERT INTO users VALUES(2,'staff@example.com','{}'); INSERT INTO userRoles VALUES(2,'support');
    INSERT INTO admin_settings(settingKey,settingValue) VALUES('notification_email','configured@example.com'),('email_alert_prefs','{}');`);
  await database.exec(
    readFileSync(
      new URL(
        "../database/migrations/144_support_staff_email_sessions.sql",
        import.meta.url
      ),
      "utf8"
    )
  );
  api = await import("../backend/db");
  await api.getDb({ DB: database });
});
afterEach(async () => {
  await Promise.allSettled(pending);
  (database as D1Database & { close(): void }).close();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
async function enable() {
  await database.exec(
    "UPDATE support_email_control SET mode='enforce',provider_verified=1,all_conversations=1;"
  );
}
async function add(id: number) {
  await database
    .prepare(
      "INSERT INTO supportMessages(id,conversationId,senderId,senderType,content,createdAt) VALUES(?,1,4,'client','Synthetic message',?)"
    )
    .bind(id, at)
    .run();
}
function notify(
  id: number,
  eventType: "new_support_message" | "human_escalation" = "new_support_message"
) {
  return api.notifyStaffByEvent(eventType, {
    titleEn: "Synthetic message",
    titleAr: "رسالة تجريبية",
    contentEn: "Open the conversation",
    actionUrl: "/admin/support?conversationId=1",
    coalesceKey: "support_conversation:1",
    metadata: { conversationId: 1, sourceMessageId: id },
    defer: task => pending.push(task),
  });
}
describe("actual staff dispatcher with transactional D1 and mocked transport", () => {
  it("keeps legacy sends unchanged while the feature is off", async () => {
    await add(1);
    await notify(1);
    expect(sends.legacy).toHaveBeenCalledTimes(1);
    expect(sends.durable).not.toHaveBeenCalled();
  });
  it("retains the sticky human task while sending only one ordinary session email", async () => {
    await enable();
    await add(1);
    await database
      .prepare(
        "INSERT INTO staff_notifications(userId,eventType,titleEn,titleAr,actionUrl,dedupe_key,createdAt,isRead) VALUES(2,'human_escalation','Human needed','متابعة بشرية','/admin/support?conversationId=1','support_conversation:1',?,0)"
      )
      .bind(at)
      .run();
    await notify(1);
    await Promise.all(pending);
    await add(2);
    await notify(2);
    await Promise.all(pending);
    expect(sends.legacy).not.toHaveBeenCalled();
    expect(sends.durable).toHaveBeenCalledTimes(1);
    expect(sends.durable).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "support@xflexacademy.com",
        recipients: expect.arrayContaining([
          { email: "staff@example.com", userId: 2 },
          { email: "admin@example.com", userId: -1 },
          { email: "configured@example.com", userId: null },
        ]),
      })
    );
    expect(
      await database
        .prepare("SELECT eventType FROM staff_notifications WHERE userId=2")
        .first("eventType")
    ).toBe("human_escalation");
    expect(
      await database
        .prepare("SELECT COUNT(*) n FROM supportMessages")
        .first("n")
    ).toBe(2);
    expect(
      await database
        .prepare(
          "SELECT outcome FROM support_email_events WHERE source_message_id=2"
        )
        .first("outcome")
    ).toBe("coalesced_session");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("does not break saved chat messages or suppress recovery when queue persistence fails", async () => {
    await enable();
    await add(1);
    await database.exec(
      "CREATE TRIGGER fail_queue BEFORE INSERT ON support_email_dispatches BEGIN SELECT RAISE(ABORT,'synthetic failure'); END;"
    );
    await expect(notify(1)).resolves.toBeUndefined();
    expect(
      await database
        .prepare("SELECT state FROM support_email_events")
        .first("state")
    ).toBe("evaluating");
    expect(
      await database
        .prepare("SELECT COUNT(*) n FROM supportMessages")
        .first("n")
    ).toBe(1);
    expect(
      await database
        .prepare("SELECT COUNT(*) n FROM staff_notifications")
        .first("n")
    ).toBeGreaterThan(0);
    expect(sends.durable).not.toHaveBeenCalled();
    expect(sends.legacy).not.toHaveBeenCalled();
  });
});
