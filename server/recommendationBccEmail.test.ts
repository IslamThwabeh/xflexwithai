import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../backend/db", () => ({
  getPermanentlySuppressedEmailAddresses: vi.fn().mockResolvedValue(new Set()),
  logEmailDeliveryAttempts: vi.fn(),
}));

import { sendRecommendationBatch } from "../backend/_core/email";
import * as db from "../backend/db";

describe("personalized recommendation email", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(db.getPermanentlySuppressedEmailAddresses).mockResolvedValue(new Set());
    process.env.EMAIL_PROVIDER = "zeptomail";
    process.env.EMAIL_FROM = "mailer@xflexacademy.com";
    process.env.RECOMMENDATION_EMAIL_TO = "support@xflexacademy.com";
    process.env.ZEPTOMAIL_TOKEN = "test-token";
    process.env.ZEPTOMAIL_API_URL = "https://zepto.test/v1.1/email";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  it("uses separate envelopes and independent references exclusively on the batch endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ request_id: "provider-request-1" }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    ));
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendRecommendationBatch({
      recipients: [
        { email: "Aya@example.com", userId: 1 },
        { email: "walaa@example.com", userId: 2 },
      ],
      subject: "Recommendation",
      text: "A new recommendation is available.",
      eventType: "recommendation_recommendation",
      templateId: "recommendation_recommendation",
      providerBatchKey: "rec_msg:1:en:1:2:1",
    });

    const request = JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("https://zepto.test/v1.1/email/batch");
    expect(fetchMock.mock.calls[0][1].redirect).toBe("manual");
    expect(request.client_reference).toBe("{{xflex_delivery_ref}}");
    expect(request.bcc).toBeUndefined();
    expect(request.cc).toBeUndefined();
    expect(request.to.map((row: any) => row.email_address.address)).toEqual([
      "support@xflexacademy.com", "aya@example.com", "walaa@example.com",
    ]);
    const refs = request.to.map((row: any) => row.merge_info.xflex_delivery_ref);
    expect(new Set(refs).size).toBe(3);
    expect(refs[0]).toMatch(/^rec-copy:/);
    expect(refs[1]).toMatch(/^rec:/);
    expect(refs[2]).toMatch(/^rec:/);
    expect(result.providerRequestId).toBe("provider-request-1");
    expect(db.logEmailDeliveryAttempts).toHaveBeenCalledWith([
      expect.objectContaining({ recipientEmail: "aya@example.com", status: "sent", providerClientReference: refs[1] }),
      expect.objectContaining({ recipientEmail: "walaa@example.com", status: "sent", providerClientReference: refs[2] }),
    ]);
  });

  const batch = {
    recipients: [{ email: "a@example.com", userId: 7 }, { email: "b@example.com", userId: 8 }],
    subject: "Test", text: "Test", eventType: "recommendation_alert",
    templateId: "recommendation_alert", providerBatchKey: "test",
  };

  it("rejects a redirect without following it or recording the batch as accepted", async () => {
    const send = vi.fn().mockResolvedValue(new Response(null, {
      status: 307, headers: { Location: "https://zepto.test/v1.1/email" },
    }));
    vi.stubGlobal("fetch", send);
    await expect(sendRecommendationBatch(batch)).rejects.toThrow("307");
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1].redirect).toBe("manual");
    expect(vi.mocked(db.logEmailDeliveryAttempts).mock.calls.flatMap(([rows]) =>
      rows.map(row => row.status))).toEqual(["failed", "failed"]);
  });

  it("never falls back to a shared To request on an unsupported URL or provider failure", async () => {
    const send = vi.fn().mockResolvedValue(new Response("rejected", {status: 400}));
    vi.stubGlobal("fetch", send);
    process.env.ZEPTOMAIL_API_URL = "https://zepto.test/send";
    await expect(sendRecommendationBatch(batch)).rejects.toThrow("configuration");
    expect(send).not.toHaveBeenCalled();
    process.env.ZEPTOMAIL_API_URL = "https://zepto.test/v1.1/email";
    await expect(sendRecommendationBatch(batch)).rejects.toThrow("400");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("excludes suppressed addresses and never retries when the acceptance audit fails", async () => {
    vi.mocked(db.getPermanentlySuppressedEmailAddresses).mockResolvedValue(new Set(["a@example.com"]));
    vi.mocked(db.logEmailDeliveryAttempts).mockRejectedValue(new Error("audit offline"));
    const send = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", send);
    await expect(sendRecommendationBatch(batch)).resolves.toMatchObject({sentUserIds:[8], skippedUserIds:[7]});
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1].body).not.toContain("a@example.com");
  });

  it("enforces the conservative 50-recipient ceiling before calling the provider", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const recipients = Array.from({ length: 51 }, (_, index) => ({
      email: `client${index}@example.com`,
      userId: index + 1,
    }));

    await expect(sendRecommendationBatch({
      recipients,
      subject: "Recommendation",
      text: "A new recommendation is available.",
      eventType: "recommendation_recommendation",
      templateId: "recommendation_recommendation",
      providerBatchKey: "oversized",
    })).rejects.toThrow("50-recipient");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
