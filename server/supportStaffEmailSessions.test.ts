import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { D1Database } from "@cloudflare/workers-types";
import { createLocalD1Database } from "../backend/_core/localD1";
import {
  drainSupportStaffEmails,
  finishSupportEmailEvaluation,
  materializeSupportOverdue,
  queueSupportStaffEmail,
  reconcileSupportStaffWebhook,
  recoverSupportStaffEvents,
  supportEmailMode,
  requestSupportStaffEscalation,
  supportStaffEmailHealth,
  type SupportDispatch,
} from "../backend/services/support-staff-email.service";

const migration = readFileSync(
  new URL(
    "../database/migrations/144_support_staff_email_sessions.sql",
    import.meta.url
  ),
  "utf8"
);
const t = "2026-11-28T10:00:00.000Z";
const date = (minutes = 0) => new Date(Date.parse(t) + minutes * 60_000);
let database: D1Database;
const one = [{ email: "staff@example.com", userId: 2 }];
async function control(mode = "enforce", all = 1) {
  await database
    .prepare(
      "UPDATE support_email_control SET mode=?,all_conversations=?,provider_verified=1 WHERE id=1"
    )
    .bind(mode, all)
    .run();
}
async function message(minutes = 0, senderType = "client", conversationId = 1) {
  const row = await database
    .prepare(
      `INSERT INTO supportMessages(conversationId,senderId,senderType,content,isRead,createdAt)
    VALUES(?,2,?,'Synthetic fixture',0,?) RETURNING id`
    )
    .bind(conversationId, senderType, date(minutes).toISOString())
    .first<{ id: number }>();
  return row!.id;
}
async function escalate(minutes = 0, value = 1) {
  await database
    .prepare(
      "UPDATE supportConversations SET needsHuman=?,needsHumanAt=?,updatedAt=? WHERE id=1"
    )
    .bind(value, date(minutes).toISOString(), date(minutes).toISOString())
    .run();
}
function queue(id?: number, overrides: Record<string, unknown> = {}) {
  return queueSupportStaffEmail(database, {
    conversationId: 1,
    eventType: "new_support_message",
    sourceMessageId: id,
    to: "support@example.com",
    recipients: one,
    subject: "Synthetic alert",
    text: "Read the conversation",
    html: "<p>Read the conversation</p>",
    now: date(),
    ...overrides,
  });
}
async function dispatches() {
  return (
    await database
      .prepare("SELECT * FROM support_email_dispatches ORDER BY id")
      .all<SupportDispatch>()
  ).results;
}
async function count(table: string) {
  return database
    .prepare(`SELECT COUNT(*) AS n FROM ${table}`)
    .first<number>("n");
}
function delivery() {
  const validate = vi.fn(
    async (_: SupportDispatch, recipients: typeof one) => recipients
  );
  const send = vi.fn(async () => ({ requestId: "provider-fixture" }));
  return { validate, send };
}
beforeEach(async () => {
  database = await createLocalD1Database(":memory:");
  await database.exec(`CREATE TABLE schema_migrations(migration_name TEXT PRIMARY KEY,source TEXT,notes TEXT);
    CREATE TABLE supportConversations(id INTEGER PRIMARY KEY,status TEXT DEFAULT 'open',needsHuman INTEGER DEFAULT 0,needsHumanAt TEXT,updatedAt TEXT,closedAt TEXT);
    CREATE TABLE supportMessages(id INTEGER PRIMARY KEY AUTOINCREMENT,conversationId INTEGER,senderId INTEGER,senderType TEXT,content TEXT,isRead INTEGER,createdAt TEXT,deletedAt TEXT);
    CREATE INDEX idx_fixture_messages ON supportMessages(conversationId,createdAt,id);
    INSERT INTO supportConversations(id,updatedAt) VALUES(1,'${t}'),(2,'${t}');`);
  await database.exec(migration);
  await control();
});
afterEach(() => (database as D1Database & { close(): void }).close());

describe("durable staff support sessions using real transactional SQLite", () => {
  it("applies twice, starts off and allows application-only enforcement without claiming provider verification", async () => {
    const fresh = await createLocalD1Database(":memory:");
    try {
      await fresh.exec(`CREATE TABLE schema_migrations(migration_name TEXT PRIMARY KEY,source TEXT,notes TEXT);
        CREATE TABLE supportConversations(id INTEGER PRIMARY KEY,status TEXT,needsHuman INTEGER,needsHumanAt TEXT,updatedAt TEXT);
        CREATE TABLE supportMessages(id INTEGER PRIMARY KEY,conversationId INTEGER,senderId INTEGER,senderType TEXT,createdAt TEXT);`);
      expect(await supportEmailMode(fresh)).toBe("off");
      await fresh.exec(migration);
      await fresh.exec(migration);
      expect(await supportEmailMode(fresh)).toBe("off");
      await fresh
        .prepare("UPDATE support_email_control SET mode='enforce' WHERE id=1")
        .run();
      expect(await supportEmailMode(fresh)).toBe("enforce");
      expect(
        await fresh
          .prepare("SELECT provider_verified FROM support_email_control")
          .first("provider_verified")
      ).toBe(0);
      expect(
        await fresh
          .prepare("SELECT COUNT(*) n FROM schema_migrations")
          .first("n")
      ).toBe(1);
    } finally {
      (fresh as D1Database & { close(): void }).close();
    }
  });

  it("preserves all ten messages and creates one alert under concurrent notification calls", async () => {
    const ids = await Promise.all(
      Array.from({ length: 10 }, (_, n) => message(n))
    );
    await Promise.all(ids.map(id => queue(id)));
    expect(await count("supportMessages")).toBe(10);
    expect(await count("support_email_events")).toBe(10);
    expect(await count("support_email_dispatches")).toBe(1);
    expect(
      await database
        .prepare(
          "SELECT COUNT(*) n FROM support_email_events WHERE state='handled'"
        )
        .first("n")
    ).toBe(10);
    const deps = delivery();
    await Promise.all([
      drainSupportStaffEmails(database, deps, { now: date(10) }),
      drainSupportStaffEmails(database, deps, { now: date(10) }),
    ]);
    expect(deps.send).toHaveBeenCalledTimes(1);
    expect((await dispatches())[0].state).toBe("accepted");
  });

  it("reserves an immutable multi-batch audience atomically, deduplicating normalized addresses and company copies", async () => {
    const id = await message();
    const recipients = Array.from({ length: 101 }, (_, n) => ({
      email: `staff${n}@example.com`,
      userId: n + 1,
    }));
    await Promise.all([
      queue(id, {
        recipients: [
          ...recipients,
          { email: " STAFF0@example.com " },
          { email: "support@example.com" },
        ],
      }),
      queue(id, { recipients: [{ email: "unexpected@example.com" }] }),
    ]);
    const rows = await dispatches();
    expect(rows).toHaveLength(3);
    expect(rows.map(r => JSON.parse(r.recipients_json).length)).toEqual([
      50, 50, 1,
    ]);
    expect(new Set(rows.map(r => r.provider_client_reference)).size).toBe(3);
    expect(rows.every(r => r.id.length <= 100)).toBe(true);
    expect(rows.some(r => r.recipients_json.includes("unexpected"))).toBe(
      false
    );
  });

  it("promotes an untouched ordinary alert to escalation, including concurrent routing", async () => {
    const id = await message();
    await escalate(1);
    await Promise.all([
      queue(id),
      queue(undefined, {
        eventType: "human_escalation",
        subject: "Human needed",
      }),
    ]);
    expect(await count("support_email_dispatches")).toBe(1);
    expect((await dispatches())[0]).toMatchObject({
      event_type: "human_escalation",
      subject: "Human needed",
    });
  });

  it("allows a genuine escalation after ordinary acceptance but deduplicates repeated true flags", async () => {
    await queue(await message());
    await drainSupportStaffEmails(database, delivery(), { now: date() });
    await escalate(1);
    await queue(undefined, { eventType: "human_escalation", now: date(1) });
    await escalate(2);
    await queue(undefined, { eventType: "human_escalation", now: date(2) });
    expect(await count("support_email_dispatches")).toBe(2);
    await escalate(3, 0);
    await escalate(4, 1);
    await queue(undefined, { eventType: "human_escalation", now: date(4) });
    expect(await count("support_email_dispatches")).toBe(3);
  });

  it("durably captures an explicit request on a pre-existing escalated conversation entering the cohort", async () => {
    await database
      .prepare("UPDATE supportConversations SET needsHuman=1 WHERE id=1")
      .run();
    // Model a pre-migration conversation: no tracked activity/event exists yet.
    await database.exec(
      "DELETE FROM support_email_events; DELETE FROM support_email_sessions;"
    );
    await requestSupportStaffEscalation(database, 1, date());
    await requestSupportStaffEscalation(database, 1, date(1));
    await queue(undefined, { eventType: "human_escalation", now: date(1) });
    expect(await count("support_email_dispatches")).toBe(1);
    await database
      .prepare("UPDATE supportConversations SET status='closed' WHERE id=1")
      .run();
    await database
      .prepare("UPDATE supportConversations SET status='open' WHERE id=1")
      .run();
    await requestSupportStaffEscalation(database, 1, date(2));
    await queue(undefined, { eventType: "human_escalation", now: date(2) });
    expect(await count("support_email_dispatches")).toBe(2);
  });

  it("does not mutate a claimed ordinary request when a new escalation arrives", async () => {
    await queue(await message());
    const deps = delivery();
    let release!: () => void;
    const gate = new Promise<void>(r => {
      release = r;
    });
    deps.send.mockImplementationOnce(async () => {
      await gate;
      return { requestId: "first" };
    });
    const draining = drainSupportStaffEmails(database, deps, { now: date() });
    await vi.waitFor(() => expect(deps.send).toHaveBeenCalledTimes(1));
    await escalate(1);
    await queue(undefined, {
      eventType: "human_escalation",
      subject: "New escalation",
      now: date(1),
    });
    const rows = await dispatches();
    expect(rows).toHaveLength(2);
    expect(rows.find(r => r.state === "sending")?.subject).toBe(
      "Synthetic alert"
    );
    release();
    await draining;
  });

  it("uses real inactivity rather than fixed clock buckets and handles the exact boundary", async () => {
    await queue(await message(29), { now: date(29) });
    await queue(await message(31), { now: date(31) });
    expect(await count("support_email_dispatches")).toBe(1);
    await queue(await message(61), { now: date(61) });
    expect(await count("support_email_dispatches")).toBe(2);
    expect(
      await database
        .prepare(
          "SELECT generation FROM support_email_sessions WHERE conversation_id=1"
        )
        .first("generation")
    ).toBe(2);
  });

  it("ignores bot/read activity but real human replies extend activity without creating staff alerts", async () => {
    await queue(await message());
    await message(20, "bot");
    await database.prepare("UPDATE supportMessages SET isRead=1").run();
    await queue(await message(31), { now: date(31) });
    expect(await count("support_email_dispatches")).toBe(2);
    await message(50, "support");
    await queue(await message(70), { now: date(70) });
    expect(await count("support_email_dispatches")).toBe(2);
  });

  it("keeps two conversations independent and never captures non-cohort activity", async () => {
    await control("enforce", 0);
    await database.prepare("INSERT INTO support_email_cohort VALUES(1)").run();
    await queue(await message());
    await message(1, "client", 2);
    expect(await supportEmailMode(database, 2)).toBe("off");
    expect(await count("support_email_sessions")).toBe(1);
    expect(await count("supportMessages")).toBe(2);
  });

  it("starts a new session after close/reopen and does not replay an obsolete queued alert", async () => {
    await queue(await message());
    await database
      .prepare("UPDATE supportConversations SET status='closed' WHERE id=1")
      .run();
    await database
      .prepare("UPDATE supportConversations SET status='open' WHERE id=1")
      .run();
    await queue(await message(1), { now: date(1) });
    const deps = delivery();
    await drainSupportStaffEmails(database, deps, { now: date(2), limit: 2 });
    expect(deps.send).toHaveBeenCalledTimes(1);
    expect((await dispatches()).map(r => r.state)).toEqual([
      "skipped",
      "accepted",
    ]);
  });

  it("keeps an intent if enqueue fails, allowing bounded crash recovery", async () => {
    const id = await message();
    await database.exec(
      "CREATE TRIGGER fail_queue BEFORE INSERT ON support_email_dispatches BEGIN SELECT RAISE(ABORT,'synthetic failure'); END;"
    );
    await expect(queue(id)).rejects.toThrow(/synthetic failure/);
    expect(await count("support_email_alerts")).toBe(0);
    expect(
      await database
        .prepare("SELECT state FROM support_email_events")
        .first("state")
    ).toBe("evaluating");
    await database.exec("DROP TRIGGER fail_queue");
    const notify = vi.fn(async (e: any) => {
      await queue(e.source_message_id, { eventKey: e.event_key, now: date(3) });
    });
    await recoverSupportStaffEvents(database, notify, date(1));
    expect(notify).not.toHaveBeenCalled();
    await recoverSupportStaffEvents(database, notify, date(3));
    expect(await count("support_email_dispatches")).toBe(1);
    expect(await count("supportMessages")).toBe(1);
  });

  it("does not recover a completed AI route, deleted message or message followed by a human reply", async () => {
    const first = await message();
    await finishSupportEmailEvaluation(database, first);
    const second = await message(1);
    await database
      .prepare("UPDATE supportMessages SET deletedAt=? WHERE id=?")
      .bind(t, second)
      .run();
    await message(2);
    await message(3, "support");
    const notify = vi.fn();
    await recoverSupportStaffEvents(database, notify, date(5));
    expect(notify).not.toHaveBeenCalled();
    expect(await count("supportMessages")).toBe(4);
  });

  it("creates one overdue follow-up only when further unread activity has no human answer", async () => {
    await queue(await message());
    await drainSupportStaffEmails(database, delivery(), { now: date() });
    await queue(await message(10), { now: date(10) });
    await materializeSupportOverdue(database, date(30));
    const notify = vi.fn(async (e: any) => {
      await queue(undefined, { eventKey: e.event_key, now: date(30) });
    });
    await recoverSupportStaffEvents(database, notify, date(30));
    expect(
      (await dispatches()).filter(r => r.event_type === "support_unanswered")
    ).toHaveLength(1);
    await queue(await message(39), { now: date(39) });
    await materializeSupportOverdue(database, date(60));
    await recoverSupportStaffEvents(database, notify, date(60));
    expect(await count("support_email_dispatches")).toBe(2);
  });

  it("does not generate an overdue email when there are no further messages or staff already answered", async () => {
    await queue(await message());
    await drainSupportStaffEmails(database, delivery(), { now: date() });
    await materializeSupportOverdue(database, date(30));
    expect(await count("support_email_events")).toBe(1);
    await queue(await message(40), { now: date(40) });
    await drainSupportStaffEmails(database, delivery(), { now: date(40) });
    await queue(await message(50), { now: date(50) });
    await message(51, "support");
    await materializeSupportOverdue(database, date(70));
    expect(
      await database
        .prepare(
          "SELECT COUNT(*) n FROM support_email_events WHERE event_type='support_unanswered'"
        )
        .first("n")
    ).toBe(0);
  });

  it("shadow mode records candidates without sending or recovering emails", async () => {
    // A separate new database mode is required because activation cannot revert to shadow.
    await database.exec(
      "UPDATE support_email_control SET activated_at=NULL; UPDATE support_email_control SET mode='shadow';"
    );
    await queue(await message());
    await message(2);
    const deps = delivery();
    const notify = vi.fn();
    await drainSupportStaffEmails(database, deps, { now: date(4) });
    await recoverSupportStaffEvents(database, notify, date(4));
    expect(deps.send).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
    expect((await dispatches())[0].state).toBe("shadow");
    expect((await dispatches())[0]).toMatchObject({
      recipients_json: "[]",
      body_html: "",
      body_text: "",
      to_email: "",
      subject: "",
    });
  });

  it("compatible rollback retains accepted records and uses per-event uniqueness for new messages", async () => {
    await queue(await message());
    await drainSupportStaffEmails(database, delivery(), { now: date() });
    await expect(control("off")).rejects.toThrow(/rollback/);
    await control("rollback");
    const id = await message(1);
    await Promise.all([
      queue(id, { now: date(1) }),
      queue(id, { now: date(1) }),
    ]);
    const deps = delivery();
    await drainSupportStaffEmails(database, deps, { now: date(2), limit: 2 });
    expect(deps.send).toHaveBeenCalledTimes(1);
    expect(
      (await dispatches()).filter(r => r.state === "accepted")
    ).toHaveLength(2);
  });

  it("does not replay unfinished observation events when enforcement begins", async () => {
    await database.exec(
      "UPDATE support_email_control SET activated_at=NULL; UPDATE support_email_control SET mode='shadow';"
    );
    const before = new Date(Date.now() - 60_000).toISOString();
    await database
      .prepare(
        "INSERT INTO supportMessages(conversationId,senderId,senderType,content,isRead,createdAt) VALUES(1,2,'client','Synthetic',0,?)"
      )
      .bind(before)
      .run();
    await control("enforce");
    const notify = vi.fn();
    await recoverSupportStaffEvents(
      database,
      notify,
      new Date(Date.now() + 300_000)
    );
    expect(notify).not.toHaveBeenCalled();
    expect(
      await database
        .prepare("SELECT outcome FROM support_email_events")
        .first("outcome")
    ).toBe("observation_cutover");
    expect(await count("support_email_dispatches")).toBe(0);
  });
});

describe("immutable staff email transport recovery", () => {
  it("application-only mode groups concurrent messages and submits the reserved alert once", async () => {
    await database
      .prepare("UPDATE support_email_control SET provider_verified=0")
      .run();
    const ids = await Promise.all([message(), message(1), message(2)]);
    await Promise.all(ids.map(id => queue(id)));
    const deps = delivery();
    await Promise.all([
      drainSupportStaffEmails(database, deps, { now: date(3) }),
      drainSupportStaffEmails(database, deps, { now: date(3) }),
    ]);
    expect(deps.send).toHaveBeenCalledTimes(1);
    expect((await dispatches())[0]).toMatchObject({
      state: "accepted",
      provider_idempotency: 0,
    });
  });

  it("application-only timeout stays visible for review and is never automatically submitted a second time", async () => {
    await database
      .prepare("UPDATE support_email_control SET provider_verified=0")
      .run();
    await queue(await message());
    const deps = delivery();
    deps.send.mockRejectedValueOnce({ category: "timeout" });
    await drainSupportStaffEmails(database, deps, { now: date() });
    await drainSupportStaffEmails(database, deps, { now: date(5) });
    expect(deps.send).toHaveBeenCalledTimes(1);
    expect((await dispatches())[0]).toMatchObject({
      state: "review",
      reason: "acceptance_unknown_no_automatic_retry",
    });
    await database
      .prepare("UPDATE support_email_control SET provider_verified=1")
      .run();
    await drainSupportStaffEmails(database, deps, { now: date(10) });
    expect(deps.send).toHaveBeenCalledTimes(1);
    const row = (await dispatches())[0];
    await reconcileSupportStaffWebhook(
      database,
      row.provider_client_reference,
      "confirmed-request",
      date(10).toISOString()
    );
    expect((await dispatches())[0].state).toBe("accepted");
  });

  it("application-only recovery can reclaim work before submission but holds an expired claim that may have submitted", async () => {
    await database
      .prepare("UPDATE support_email_control SET provider_verified=0")
      .run();
    await queue(await message());
    const deps = delivery();
    await database
      .prepare(
        "UPDATE support_email_dispatches SET state='sending',lease_token='crashed',next_attempt_at=?"
      )
      .bind(date(1).toISOString())
      .run();
    await drainSupportStaffEmails(database, deps, { now: date(2) });
    expect(deps.send).toHaveBeenCalledTimes(1);
    await queue(await message(40), { now: date(40) });
    await database
      .prepare(
        "UPDATE support_email_dispatches SET state='sending',lease_token='crashed',first_attempt_at=?,next_attempt_at=?,attempts=1 WHERE state='pending'"
      )
      .bind(date(40).toISOString(), date(41).toISOString())
      .run();
    await drainSupportStaffEmails(database, deps, { now: date(42) });
    expect(deps.send).toHaveBeenCalledTimes(1);
    expect((await dispatches()).find(r => r.generation === 2)?.state).toBe(
      "review"
    );
  });
  it("a post-response kick targets only its own logical alert", async () => {
    const first = await queue(await message());
    const second = await message(0, "client", 2);
    await queue(second, { conversationId: 2 });
    const deps = delivery();
    await drainSupportStaffEmails(database, deps, {
      now: date(),
      alertKey: first.alertKey,
      limit: 2,
    });
    expect(deps.send).toHaveBeenCalledTimes(1);
    expect(deps.send.mock.calls[0]?.[0]).toMatchObject({ conversation_id: 1 });
    expect(
      (await dispatches()).filter(r => r.state === "pending")
    ).toHaveLength(1);
  });
  it("preserves frozen requests at the database boundary, not only in the caller", async () => {
    await queue(await message());
    await drainSupportStaffEmails(database, delivery(), { now: date() });
    await expect(
      database
        .prepare("UPDATE support_email_dispatches SET body_text='different'")
        .run()
    ).rejects.toThrow(/immutable/);
    await expect(
      database
        .prepare("UPDATE support_email_control SET all_conversations=0")
        .run()
    ).rejects.toThrow(/Preserve tracked/);
  });

  it("keeps configuration changes visible for review and retries confirmed throttling with the same identity", async () => {
    await queue(await message());
    const deps = delivery();
    deps.send.mockRejectedValueOnce({
      category: "4xx",
      retryableRejected: true,
    });
    await drainSupportStaffEmails(database, deps, { now: date() });
    expect((await dispatches())[0]).toMatchObject({
      state: "pending",
      reason: "provider_throttled",
    });
    await drainSupportStaffEmails(
      database,
      { ...deps, validate: async () => "configuration_changed" },
      { now: date(1) }
    );
    expect(deps.send).toHaveBeenCalledTimes(1);
    expect(await supportStaffEmailHealth(database, date(1))).toMatchObject({
      review: 1,
      pending: 0,
    });
    const health = await supportStaffEmailHealth(database, date(1));
    expect(health?.issues[0]).toMatchObject({
      conversationId: 1,
      state: "review",
      reason: "provider_configuration_changed",
    });
    for (const key of [
      "recipients_json",
      "to_email",
      "body_html",
      "body_text",
      "provider_config",
    ])
      expect(health?.issues[0]).not.toHaveProperty(key);
  });

  it("skips an unsubmitted ordinary alert after its source is deleted or a human has answered", async () => {
    const id = await message();
    await queue(id);
    await database
      .prepare("UPDATE supportMessages SET deletedAt=? WHERE id=?")
      .bind(t, id)
      .run();
    const deps = delivery();
    await drainSupportStaffEmails(database, deps, { now: date(1) });
    expect(deps.send).not.toHaveBeenCalled();
    expect((await dispatches())[0].state).toBe("skipped");
    await queue(await message(40), { now: date(40) });
    await message(41, "support");
    await drainSupportStaffEmails(database, deps, { now: date(42) });
    expect(deps.send).not.toHaveBeenCalled();
  });
  it("retries a timeout with the same key, reference, recipients and content", async () => {
    await queue(await message());
    const deps = delivery();
    deps.send.mockRejectedValueOnce(
      Object.assign(new Error("synthetic timeout"), { category: "timeout" })
    );
    await drainSupportStaffEmails(database, deps, { now: date() });
    await drainSupportStaffEmails(database, deps, { now: date(1) });
    expect(deps.send).toHaveBeenCalledTimes(2);
    const [a, b] = deps.send.mock.calls as unknown as [any[], any[]];
    for (const k of [
      "id",
      "provider_client_reference",
      "subject",
      "body_text",
      "body_html",
      "recipients_json",
    ])
      expect(a[0][k]).toEqual(b[0][k]);
    expect(a[1]).toEqual(b[1]);
  });

  it("a duplicate-key response enters reconciliation without claiming inbox delivery or resending", async () => {
    await queue(await message());
    const deps = delivery();
    deps.send.mockRejectedValueOnce({
      category: "unknown",
      duplicateSubmission: true,
    });
    await drainSupportStaffEmails(database, deps, { now: date() });
    await drainSupportStaffEmails(database, deps, { now: date(5) });
    expect(deps.send).toHaveBeenCalledTimes(1);
    expect((await dispatches())[0].state).toBe("review");
    const row = (await dispatches())[0];
    await reconcileSupportStaffWebhook(
      database,
      row.provider_client_reference,
      "real-provider-id",
      date(5).toISOString()
    );
    expect((await dispatches())[0]).toMatchObject({
      state: "accepted",
      provider_request_id: "real-provider-id",
    });
  });

  it("recovers a crashed claim and refuses a blind retry after the 23-hour safety window", async () => {
    await queue(await message());
    await database
      .prepare(
        `UPDATE support_email_dispatches SET state='sending',lease_token='crashed',first_attempt_at=?,next_attempt_at=?,attempts=1`
      )
      .bind(t, date(2).toISOString())
      .run();
    const deps = delivery();
    await drainSupportStaffEmails(database, deps, { now: date(1) });
    expect(deps.send).not.toHaveBeenCalled();
    await drainSupportStaffEmails(database, deps, { now: date(2) });
    expect(deps.send).toHaveBeenCalledTimes(1);
    await database
      .prepare(
        "UPDATE support_email_dispatches SET state='pending',next_attempt_at=?"
      )
      .bind(date(24 * 60).toISOString())
      .run();
    await drainSupportStaffEmails(database, deps, { now: date(24 * 60) });
    expect(deps.send).toHaveBeenCalledTimes(1);
    expect((await dispatches())[0].state).toBe("review");
  });

  it("an acceptance persistence failure cannot turn into an ordinary failed attempt", async () => {
    await queue(await message());
    await database.exec(
      "CREATE TRIGGER fail_accept BEFORE UPDATE OF state ON support_email_dispatches WHEN NEW.state='accepted' BEGIN SELECT RAISE(ABORT,'synthetic persistence failure'); END;"
    );
    const deps = delivery();
    await expect(
      drainSupportStaffEmails(database, deps, { now: date() })
    ).rejects.toThrow(/synthetic persistence/);
    expect((await dispatches())[0].state).toBe("sending");
    await database.exec("DROP TRIGGER fail_accept");
    deps.send.mockRejectedValueOnce({ duplicateSubmission: true });
    await drainSupportStaffEmails(database, deps, { now: date(3) });
    expect(deps.send).toHaveBeenCalledTimes(2);
    expect((await dispatches())[0].state).toBe("review");
  });

  it("allows recipient removal before first submission but requires reconciliation if it changes after uncertainty", async () => {
    await queue(await message(), {
      recipients: [...one, { email: "revoked@example.com" }],
    });
    const deps = delivery();
    deps.validate.mockResolvedValue(one);
    deps.send.mockRejectedValueOnce({ category: "timeout" });
    await drainSupportStaffEmails(database, deps, { now: date() });
    expect(JSON.parse((await dispatches())[0].recipients_json)).toEqual(one);
    deps.validate.mockResolvedValue([]);
    await drainSupportStaffEmails(database, deps, { now: date(1) });
    expect(deps.send).toHaveBeenCalledTimes(1);
    expect((await dispatches())[0].state).toBe("review");
  });

  it("does not retry a definite provider rejection or resend an accepted batch from a partially failed group", async () => {
    await queue(await message(), {
      recipients: Array.from({ length: 51 }, (_, n) => ({
        email: `staff${n}@example.com`,
      })),
    });
    const deps = delivery();
    deps.send
      .mockResolvedValueOnce({ requestId: "batch0" })
      .mockRejectedValueOnce({ category: "4xx" });
    await drainSupportStaffEmails(database, deps, { now: date(), limit: 2 });
    await drainSupportStaffEmails(database, deps, { now: date(5), limit: 2 });
    expect(deps.send).toHaveBeenCalledTimes(2);
    expect((await dispatches()).map(r => r.state)).toEqual([
      "accepted",
      "failed",
    ]);
  });

  it("all due and correlation queries have indexed paths on a populated fixture", async () => {
    await queue(await message());
    for (const sql of [
      "SELECT id FROM support_email_dispatches WHERE state IN ('pending','sending') AND next_attempt_at<='2026-12-01' ORDER BY next_attempt_at,id LIMIT 1",
      "SELECT event_key FROM support_email_events WHERE state='evaluating' AND due_at<='2026-12-01' ORDER BY due_at,event_key LIMIT 2",
      "SELECT conversation_id FROM support_email_sessions WHERE overdue_at IS NOT NULL AND overdue_at<='2026-12-01' ORDER BY overdue_at,conversation_id LIMIT 2",
      "SELECT id FROM support_email_dispatches WHERE provider_client_reference='fixture'",
    ]) {
      const plan = await database
        .prepare(`EXPLAIN QUERY PLAN ${sql}`)
        .all<{ detail: string }>();
      expect(
        plan.results.some(r => /USING (?:COVERING )?INDEX/.test(r.detail))
      ).toBe(true);
      expect(plan.results.some(r => /SCAN support_email/.test(r.detail))).toBe(
        false
      );
    }
  });
});
