import * as db from "../db";
import { normalizeEmailAddress } from "../../shared/emailValidation";
import type { ProviderDeliveryStatus } from "../../shared/emailDeliveryLifecycle";

const MAX_WEBHOOK_AGE_MS = 5 * 60 * 1000;
const MAX_WEBHOOK_BODY_BYTES = 256 * 1024;
const STATIC_SECRET_HEADER = "x-xflex-zeptomail-secret";

export type ZeptoMailDeliveryStatus = ProviderDeliveryStatus;

export type ParsedZeptoMailWebhookEvent = {
  providerEventId: string;
  providerRequestId: string;
  providerClientReference: string | null;
  eventName: string;
  deliveryStatus: ZeptoMailDeliveryStatus | null;
  recipientEmail: string | null;
  subject: string | null;
  diagnostic: string | null;
  eventAt: string | null;
};

function jsonResponse(status: number, payload: unknown) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function decodeFormComponent(value: string) {
  return decodeURIComponent(value.replace(/\+/g, " "));
}

export function extractZeptoMailSignedPayload(rawBody: string, contentType = "") {
  if (contentType.toLowerCase().includes("application/json") || rawBody.trimStart().startsWith("{")) {
    return rawBody.trim();
  }
  const separator = rawBody.indexOf("=");
  if (separator < 0) throw new Error("Webhook form payload is missing its value");
  return decodeFormComponent(rawBody.slice(separator + 1));
}

function parseProducerSignature(header: string) {
  const fields = new Map<string, string>();
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator <= 0) continue;
    fields.set(part.slice(0, separator).trim().toLowerCase(), part.slice(separator + 1).trim());
  }
  const timestamp = Number(fields.get("ts"));
  const signature = fields.get("s");
  const algorithm = fields.get("s-algorithm")?.toLowerCase();
  if (!Number.isFinite(timestamp) || !signature || algorithm !== "hmacsha256") {
    throw new Error("Malformed producer signature");
  }
  return { timestamp, signature: decodeFormComponent(signature) };
}

function decodeBase64(value: string) {
  const decoded = atob(value);
  return Uint8Array.from(decoded, (character) => character.charCodeAt(0));
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  return difference === 0;
}

export async function verifyZeptoMailWebhookSignature(input: {
  rawBody: string;
  contentType?: string;
  producerSignature: string;
  secret: string;
  now?: number;
}) {
  if (!input.secret) throw new Error("ZeptoMail webhook secret is not configured");
  const signature = parseProducerSignature(input.producerSignature);
  const now = input.now ?? Date.now();
  const age = now - signature.timestamp;
  if (age < -60_000 || age > MAX_WEBHOOK_AGE_MS) throw new Error("Webhook timestamp is outside the accepted window");

  const payload = extractZeptoMailSignedPayload(input.rawBody, input.contentType);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(input.secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
  if (!constantTimeEqual(digest, decodeBase64(signature.signature))) throw new Error("Webhook signature is invalid");
  return payload;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function asString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function values(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [value];
}

function normalizeEventName(value: string) {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function getRecipientEmail(emailInfo: Record<string, unknown> | null) {
  const recipients = values(emailInfo?.to);
  if (recipients.length !== 1) return null;
  const recipient = asRecord(recipients[0]);
  return asString(asRecord(recipient?.email_address)?.address) ?? asString(recipient?.address);
}

function normalizeEventTimestamp(value: unknown) {
  const raw = typeof value === "number" ? value : asString(value);
  if (raw == null) return null;
  const numeric = typeof raw === "number" ? raw : Number(raw);
  const parsed = Number.isFinite(numeric)
    ? new Date(numeric < 10_000_000_000 ? numeric * 1000 : numeric)
    : new Date(String(raw));
  return !Number.isFinite(parsed.getTime()) ? null : parsed.toISOString();
}

function getDeliveryStatus(eventName: string): ZeptoMailDeliveryStatus | null {
  if (eventName.includes("hard") && eventName.includes("bounce")) return "bounced_hard";
  if (eventName.includes("soft") && eventName.includes("bounce")) return "bounced_soft";
  if (eventName.includes("feedback") || eventName.includes("complaint") || eventName.includes("fbl")) return "complained";
  if (eventName.includes("defer") || eventName.includes("queue")) return "deferred";
  if (eventName.includes("reject") || eventName.includes("process_failed") || eventName.includes("processfailed")) return "rejected";
  if (/^(?:email_)?(?:delivered|delivery|opens?|(?:link_)?clicks?)$/.test(eventName)) return "delivered";
  return null;
}

// A webhook transaction can include several emails and several recipient outcomes.
// Keep the original ID for the first event so retries of legacy payloads stay idempotent.
export function parseZeptoMailWebhookEvents(payloadText: string): ParsedZeptoMailWebhookEvent[] {
  const payload = asRecord(JSON.parse(payloadText));
  const transaction = asString(payload?.webhook_request_id);
  if (!payload || !transaction) throw new Error("Missing webhook identifier");
  const events: ParsedZeptoMailWebhookEvent[] = [];
  const names = values(payload.event_name);
  for (const rawMessage of values(payload.event_message)) {
    const message = asRecord(rawMessage);
    const info = asRecord(message?.email_info);
    const requestId = asString(message?.request_id);
    if (!requestId || !info) throw new Error("Missing email message");
    for (const rawData of values(message?.event_data)) {
      const data = asRecord(rawData);
      const name = (names.length === 1 && asString(names[0])) || asString(data?.object);
      if (!name) throw new Error("Missing event name");
      const eventName = normalizeEventName(name);
      for (const rawDetail of values(data?.details)) {
        if (events.length >= 64) throw new Error("Too many webhook events");
        const details = asRecord(rawDetail);
        const address = asString(details?.bounced_recipient) ?? asString(details?.delivered_recipient)
          ?? asString(details?.fblFrom) ?? asString(details?.recipient) ?? getRecipientEmail(info);
        const reference = asString(info.client_reference);
        const eventTime = normalizeEventTimestamp(details?.time ?? details?.delivered_time ?? details?.modified_time);
        events.push({
          providerEventId: events.length ? transaction + ":" + events.length : transaction,
          providerRequestId: requestId,
          providerClientReference: reference,
          eventName,
          deliveryStatus: getDeliveryStatus(eventName),
          recipientEmail: address ? normalizeEmailAddress(address) : null,
          subject: asString(info.subject),
          diagnostic: asString(details?.diagnostic_message) ?? asString(details?.reason),
          // processed_time is the send time. Never present it as a server delivery time.
          eventAt: eventTime,
        });
      }
    }
  }
  if (!events.length) throw new Error("Empty webhook");
  return events;
}

export function parseZeptoMailWebhookEvent(payloadText: string) {
  return parseZeptoMailWebhookEvents(payloadText)[0];
}

export async function handleZeptoMailWebhookRequest(request: Request, secret: string) {
  if (request.method !== "POST") return jsonResponse(405, { status: "method_not_allowed" });
  const rawBody = await request.text();
  if (!rawBody || new TextEncoder().encode(rawBody).byteLength > MAX_WEBHOOK_BODY_BYTES) {
    return jsonResponse(400, { status: "invalid_payload" });
  }
  const producerSignature = request.headers.get("producer-signature");
  const staticSecret = request.headers.get(STATIC_SECRET_HEADER);
  const staticSecretMatches = Boolean(
    secret
    && staticSecret
    && constantTimeEqual(
      new TextEncoder().encode(secret),
      new TextEncoder().encode(staticSecret),
    ),
  );
  if (!producerSignature && !staticSecretMatches) {
    return jsonResponse(401, { status: "invalid_signature" });
  }

  try {
    const payload = producerSignature
      ? await verifyZeptoMailWebhookSignature({
          rawBody,
          contentType: request.headers.get("content-type") ?? "",
          producerSignature,
          secret,
        })
      : extractZeptoMailSignedPayload(rawBody, request.headers.get("content-type") ?? "");
    const events = parseZeptoMailWebhookEvents(payload);
    let duplicate = true;
    let matchedLogCount = 0;
    for (const event of events) {
      const result = await db.recordZeptoMailWebhookEvent(event);
      duplicate = duplicate && result.duplicate;
      matchedLogCount += result.matchedLogCount;
    }
    return jsonResponse(200, { status: duplicate ? "duplicate" : "accepted", matchedLogCount });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isAuthenticationFailure = /signature|timestamp|secret/i.test(message);
    return jsonResponse(isAuthenticationFailure ? 401 : 400, {
      status: isAuthenticationFailure ? "invalid_signature" : "invalid_payload",
    });
  }
}
