import { expect, it, beforeAll, afterAll } from "vitest";
import { createLocalD1Database } from "../backend/_core/localD1";
import { buildSupportReplyEmail } from "../backend/_core/supportEmails";
import {
  claimEmailOutboxBatch, enqueueSupportReplyDigestEmail, getDb, isImmediateSupportReply,
  listStudentRecommendationAlerts, extendRecommendationAlertActivity,
} from "../backend/db";

let database: Awaited<ReturnType<typeof createLocalD1Database>>;

beforeAll(async () => {
  database = await createLocalD1Database(":memory:");
  await getDb({ DB: database });
});
afterAll(() => (database as any).close());

it("only prioritizes explicit urgent prefixes and trusted meeting links", () => {
  for (const text of ["عاجل: انضم الآن", " [Urgent] join", "URGENT: now", "https://teams.microsoft.com/l/meetup", "https://meet.google.com/a-b-c"]) {
    expect(isImmediateSupportReply(text)).toBe(true);
  }
  for (const text of ["not urgent: hi", "https://zoom.us.invalid/j/2", "https://zoom.us@other.com/j/2", "https://other.com/?zoom.us", "https://["]) {
    expect(isImmediateSupportReply(text)).toBe(false);
  }
});

it("flushes only the correct digest immediately, keeping routine follow-ups separate", async () => {
  await database.exec(`
    CREATE TABLE email_outbox (
      id INTEGER PRIMARY KEY, dedupeKey TEXT UNIQUE, batchId TEXT, recipientUserId INTEGER,
      recipientEmail TEXT, eventType TEXT, deliveryClass TEXT, templateId TEXT, emailCategory TEXT,
      subject TEXT, bodyText TEXT, bodyHtml TEXT, metadataJson TEXT, status TEXT, attempts INTEGER,
      nextAttemptAt TEXT, lockedAt TEXT, provider TEXT, attemptedProviders TEXT, errorCategory TEXT,
      errorMessage TEXT, sentAt TEXT, createdAt TEXT, updatedAt TEXT);
  `);
  const enqueue = (messageId: number, replyContent: string, conversationId = 1) =>
    enqueueSupportReplyDigestEmail({
      conversationId, messageId, recipientUserId: 14, senderType: "support",
      recipientEmail: "student@example.com", subject: "Support", replyContent,
      buildEmail: buildSupportReplyEmail,
    });
  expect(await enqueue(1, "Another conversation", 2)).toBeNull();
  expect(await enqueue(2, "Join here")).toBeNull();
  expect(await enqueue(3, "In a minute")).toBeNull();
  expect(await claimEmailOutboxBatch(3)).toEqual([]);
  const id = await enqueue(4, "Join https://us02web.zoom.us/j/123");
  expect(id).toBeGreaterThan(0);
  expect(await enqueue(5, "Later")).toBeNull();
  const [row] = await claimEmailOutboxBatch(3, { ids: [id!], eventTypes: ["support_client_reply"] });
  expect(JSON.parse(row.metadataJson!).messageIds).toEqual([2, 3, 4]);
  expect(row.bodyText).toContain("https://us02web.zoom.us/j/123");
  expect(row.bodyText).not.toContain("Another conversation");
  expect(await claimEmailOutboxBatch(3)).toEqual([]);
  const standalone = await enqueue(6, "عاجل: الآن", 3);
  expect((await claimEmailOutboxBatch(3)).map(row => row.id)).toEqual([standalone]);
  expect(await enqueue(6, "عاجل: الآن", 3)).toBeNull();
});

it("exposes only current shared session timing and detects posts from other analysts", async () => {
  await database.exec(`
    CREATE TABLE recommendationAlerts (
      id INTEGER PRIMARY KEY, analystUserId INTEGER, note TEXT, notifiedAt TEXT, unlockAt TEXT,
      expiresAt TEXT, status TEXT, cancelledAt TEXT, deliveryDiagnosticsJson TEXT, createdAt TEXT, updatedAt TEXT);
    INSERT INTO recommendationAlerts (id, analystUserId, note, notifiedAt, expiresAt, status, updatedAt)
    VALUES (1, 89, 'private', '2020-01-01', '2099-01-01', 'pending', '2020-01-01'),
           (2, 90, 'private', '2021-01-01', '2099-01-01', 'pending', '2021-01-01'),
           (3, 89, 'private', '2021-01-01', '2099-01-01', 'cancelled', '2021-01-01'),
           (4, 88, 'private', '2021-01-01', '2022-01-01', 'pending', '2021-01-01');
  `);
  const alerts = await listStudentRecommendationAlerts();
  expect(alerts.map(alert => alert.id)).toEqual([2, 1]);
  expect(Object.keys(alerts[0]).sort()).toEqual(["expiresAt", "id", "notifiedAt", "unlockAt", "updatedAt"]);
  await extendRecommendationAlertActivity(2, 90);
  expect((await listStudentRecommendationAlerts())[0].updatedAt).not.toBe(alerts[0].updatedAt);
});
