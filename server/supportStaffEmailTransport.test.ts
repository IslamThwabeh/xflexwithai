import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ logEmailDeliveryAttempts: vi.fn() }));
vi.mock("../backend/db", () => mocks);
import { sendFrozenSupportStaffEmail } from "../backend/_core/email";

const input = {
  id: "support:1:1:ordinary:0",
  clientReference: "support:synthetic-fixture",
  to: "support@example.com",
  recipients: [{ email: "staff@example.com", userId: 2 }],
  subject: "Synthetic alert",
  text: "Read the conversation",
  html: "<p>Read the conversation</p>",
  eventType: "new_support_message",
  conversationId: 1,
  useProviderIdempotency: true,
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("EMAIL_PROVIDER", "auto");
  vi.stubEnv("EMAIL_FROM", "support@example.com");
  vi.stubEnv("ZEPTOMAIL_TOKEN", "synthetic-token");
  vi.stubEnv("ZEPTOMAIL_API_URL", "https://api.zeptomail.com/v1.1/email");
  vi.stubEnv("RESEND_API_KEY", "synthetic-fallback");
  mocks.logEmailDeliveryAttempts.mockResolvedValue(undefined);
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify({ request_id: "fixture-request" }), {
          status: 200,
        })
    )
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("frozen staff support provider transport", () => {
  it("uses the established send API without a provider deduplication parameter in application-only mode", async () => {
    await sendFrozenSupportStaffEmail({
      ...input,
      useProviderIdempotency: false,
    });
    const request = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body));
    expect(request).not.toHaveProperty("idempotency_key");
    expect(request.client_reference).toBe(input.clientReference);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("keeps clients private, uses the durable key/reference and audits every billable recipient", async () => {
    await expect(sendFrozenSupportStaffEmail(input)).resolves.toEqual({
      requestId: "fixture-request",
    });
    const calls = vi.mocked(fetch).mock.calls;
    expect(calls).toHaveLength(1);
    const request = JSON.parse(String(calls[0][1]?.body));
    expect(request.idempotency_key).toBe(input.id);
    expect(request.client_reference).toBe(input.clientReference);
    expect(request.to).toEqual([{ email_address: { address: input.to } }]);
    expect(request.bcc).toEqual([
      { email_address: { address: "staff@example.com" } },
    ]);
    expect(request.cc).toBeUndefined();
    expect(mocks.logEmailDeliveryAttempts).toHaveBeenCalledWith([
      expect.objectContaining({
        recipientEmail: input.to,
        status: "sent",
        metadata: expect.objectContaining({
          recipientCount: 2,
          deliveryMode: "bcc_batch_primary",
        }),
      }),
      expect.objectContaining({
        recipientEmail: "staff@example.com",
        status: "sent",
        metadata: expect.objectContaining({
          recipientCount: 2,
          deliveryMode: "bcc_batch",
        }),
      }),
    ]);
  });
  it("reuses exactly the same request content on retry", async () => {
    await sendFrozenSupportStaffEmail(input);
    await sendFrozenSupportStaffEmail(input);
    expect(vi.mocked(fetch).mock.calls[0][1]?.body).toBe(
      vi.mocked(fetch).mock.calls[1][1]?.body
    );
  });
  it("does not fail or resend when audit persistence fails after acceptance", async () => {
    mocks.logEmailDeliveryAttempts.mockRejectedValue(
      new Error("synthetic audit failure")
    );
    await expect(sendFrozenSupportStaffEmail(input)).resolves.toEqual({
      requestId: "fixture-request",
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("recognizes a provider duplicate response as requiring reconciliation", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({ code: "TM_7001", details: [{ code: "SM_158" }] }),
        { status: 400 }
      )
    );
    await expect(sendFrozenSupportStaffEmail(input)).rejects.toMatchObject({
      duplicateSubmission: true,
    });
    expect(mocks.logEmailDeliveryAttempts).not.toHaveBeenCalled();
  });
  it("never falls back after timeout or server uncertainty and exposes no raw provider response", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response("synthetic PRIVATE provider detail", { status: 503 })
    );
    await expect(sendFrozenSupportStaffEmail(input)).rejects.toMatchObject({
      category: "5xx",
      message: "Durable support provider attempt failed",
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe(
      "https://api.zeptomail.com/v1.1/email"
    );
  });
  it("rejects invalid, duplicate, company-BCC and oversized manifests before submission", async () => {
    for (const recipients of [
      [{ email: "invalid" }],
      [...input.recipients, { email: " STAFF@example.com " }],
      [{ email: input.to }],
      Array.from({ length: 51 }, (_, n) => ({
        email: `staff${n}@example.com`,
      })),
    ]) {
      await expect(
        sendFrozenSupportStaffEmail({ ...input, recipients })
      ).rejects.toMatchObject({ category: "config" });
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});
