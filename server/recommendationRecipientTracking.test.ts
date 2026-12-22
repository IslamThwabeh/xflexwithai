import { deliverySeconds } from "../shared/emailDeliveryLifecycle";
import { expect, it } from "vitest";
import { createLocalD1Database } from "../backend/_core/localD1";
import { getDb, logEmailDeliveryAttempts } from "../backend/db";
import { handleZeptoMailWebhookRequest } from "../backend/_core/zeptoMailWebhook";

it("isolates students sharing a request, including early, ambiguous, repeated and out-of-order events", async () => {
  const database = await createLocalD1Database(":memory:");
  try {
    await database.exec(`
      CREATE TABLE email_delivery_logs (
        id INTEGER PRIMARY KEY, recipient_email TEXT, recipient_user_id INTEGER, event_type TEXT,
        template_id TEXT, subject TEXT, status TEXT, provider TEXT, provider_request_id TEXT,
        provider_client_reference TEXT, provider_event_name TEXT, provider_event_at TEXT,
        final_status_at TEXT, error_message TEXT, metadata TEXT, created_at TEXT);
      CREATE TABLE email_provider_webhook_events (
        id INTEGER PRIMARY KEY, provider TEXT, provider_event_id TEXT, provider_request_id TEXT,
        provider_client_reference TEXT, event_name TEXT, delivery_status TEXT, recipient_email TEXT,
        diagnostic TEXT, event_at TEXT, matched_log_count INTEGER, projected_log_count INTEGER,
        received_at TEXT, UNIQUE(provider,provider_event_id));
    `);
    await getDb({ DB: database });
    const address = (name: string) => ({email_address: {address: name + "@example.com"}});
    const message = (name: string, ref: string | null, time?: string) => ({
      request_id: "shared",
      email_info: {
        client_reference: ref, to: name ? [address(name)] : [address("a"), address("b")],
        processed_time: "2026-12-22T12:00:00Z",
      },
      event_data: [{details: [{time}]}],
    });
    const post = async (id: string, messages: ReturnType<typeof message>[], event = "delivered") => {
      const response = await handleZeptoMailWebhookRequest(new Request("https://example.com/webhook", {
        method: "POST", headers: {"x-xflex-zeptomail-secret": "test"},
        body: JSON.stringify({webhook_request_id: id, event_name: [event], event_message: messages}),
      }), "test");
      expect(response.status).toBe(200);
      return response.json();
    };
    const rows = async () => (await database.prepare(
      "SELECT status, metadata FROM email_delivery_logs ORDER BY id"
    ).all<{status: string; metadata: string}>()).results;
    await post("early", [message("a", "rec:a", "2026-12-22T12:00:06Z")]);
    await logEmailDeliveryAttempts(["a", "b", "c", "d"].map(name => ({
      recipientEmail: name + "@example.com", eventType: "recommendation_alert", subject: "Test",
      provider: "zeptomail", providerRequestId: "shared", providerClientReference: "rec:" + name,
      status: "sent", metadata: {deliveryMode: "recipient_batch"},
    })));
    expect((await rows()).map(r => r.status)).toEqual(["delivered", "sent", "sent", "sent"]);
    const ambiguous = [message("academy", "rec-copy:x"), message("", null), message("b", "rec:c")];
    expect(await post("ambiguous", ambiguous)).toMatchObject({matchedLogCount: 0});
    const batch = [message("b", "rec:b"), message("c", "rec:c", "2026-12-22T12:01:00Z")];
    expect(await post("batch", batch)).toEqual({status: "accepted", matchedLogCount: 2});
    expect(await post("batch", batch)).toEqual({status: "duplicate", matchedLogCount: 0});
    await post("older", [message("c", "rec:c", "2026-12-22T12:00:05Z")], "deferred");
    const results = await rows();
    expect(results.map(r => r.status)).toEqual(["delivered", "delivered", "delivered", "sent"]);
    expect(JSON.parse(results[0].metadata).providerTimestamp).toBe("2026-12-22T12:00:06.000Z");
    expect(JSON.parse(results[1].metadata).providerTimestamp).toBeNull();
    expect(JSON.parse(results[2].metadata).providerTimestamp).toBe("2026-12-22T12:01:00.000Z");
  } finally {
    (database as any).close();
  }
});

it("only measures elapsed time between known, ordered instants", () => {
  const t = "2026-12-22T12:00:01.000Z";
  expect(deliverySeconds(t, "2026-12-22T12:00:06.500Z")).toBe(5.5);
  expect(deliverySeconds(t, null)).toBeNull();
  expect(deliverySeconds(t, "bad")).toBeNull();
  expect(deliverySeconds(t, "2026-12-22T12:00:00Z")).toBeNull();
});
