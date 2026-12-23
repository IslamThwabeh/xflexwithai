import { ENV } from "./env";
import { isSuppressibleEmailCategory, type EmailCategory } from "./emailPreferences";
import { logger } from "./logger";
import { isLikelyValidEmail, normalizeEmailAddress } from "../../shared/emailValidation";

export type EmailAuditInput = {
  eventType?: string;
  templateId?: string;
  recipientUserId?: number;
  category?: EmailCategory;
  metadata?: Record<string, unknown>;
};

export type EmailErrorCategory = 'timeout' | '5xx' | '4xx' | 'network' | 'config' | 'unknown';

export class EmailSendError extends Error {
  readonly category: EmailErrorCategory;
  readonly attemptedProviders: string[];
  readonly providerUsed: string | null;
  constructor(message: string, opts: { category: EmailErrorCategory; attemptedProviders: string[]; providerUsed: string | null }) {
    super(message);
    this.name = 'EmailSendError';
    this.category = opts.category;
    this.attemptedProviders = opts.attemptedProviders;
    this.providerUsed = opts.providerUsed;
  }
}

function categorizeEmailError(error: unknown): EmailErrorCategory {
  const msg = error instanceof Error ? error.message : String(error || '');
  if (/not configured/i.test(msg)) return 'config';
  const statusMatch = msg.match(/\((\d{3})/);
  if (statusMatch) {
    const code = Number(statusMatch[1]);
    if (code >= 500) return '5xx';
    if (code >= 400) return '4xx';
  }
  if (/timeout|timed out|ETIMEDOUT/i.test(msg)) return 'timeout';
  if (/network|ECONN|fetch failed|ENOTFOUND|EAI_AGAIN/i.test(msg)) return 'network';
  return 'unknown';
}

type SendEmailInput = {
  to: string;
  bcc?: string[];
  subject: string;
  text: string;
  /** Optional HTML body — when provided, providers that support it will send as HTML */
  html?: string;
  headers?: Record<string, string>;
  audit?: EmailAuditInput;
  skipSupportForwarding?: boolean;
  providerIdentity?: { idempotencyKey?: string; clientReference: string };
};

async function writeEmailDeliveryAudit(input: SendEmailInput, outcome: {
  status: 'sent' | 'failed' | 'skipped_unsubscribed' | 'skipped_suppressed' | 'skipped_deduped' | 'skipped_renewed';
  provider?: string | null;
  providerRequestId?: string | null;
  providerClientReference?: string | null;
  errorMessage?: string | null;
}) {
  try {
    const { logEmailDeliveryAttempt } = await import("../db");
    await logEmailDeliveryAttempt({
      recipientEmail: input.to,
      recipientUserId: input.audit?.recipientUserId,
      eventType: input.audit?.eventType || 'generic',
      templateId: input.audit?.templateId || null,
      subject: input.subject,
      status: outcome.status,
      provider: outcome.provider || null,
      providerRequestId: outcome.providerRequestId || null,
      providerClientReference: outcome.providerClientReference || null,
      errorMessage: outcome.errorMessage || null,
      metadata: input.audit?.metadata || null,
    });
  } catch (error) {
    logger.warn("[EMAIL] Failed to write delivery audit", {
      to: input.to,
      eventType: input.audit?.eventType || 'generic',
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

type ProviderSendResult = {
  requestId: string | null;
  clientReference: string;
};

export const EMAIL_PROVIDER_TIMEOUT_MS = 10_000;

function emailProviderSignal() {
  return AbortSignal.timeout(EMAIL_PROVIDER_TIMEOUT_MS);
}

// Only the personalized endpoint may receive multiple To entries. Never retry
// this payload through the single-message endpoint, where To is shared.
async function sendViaZeptoMail(input: SendEmailInput, batch?: Map<string, string>): Promise<ProviderSendResult> {
  const token = ENV.zeptoMailToken;
  const apiUrl = ENV.zeptoMailApiUrl;
  const from = ENV.emailFrom;
  const fromName = ENV.emailFromName || "XFlex Academy";

  if (!token) throw new Error("ZEPTOMAIL_TOKEN is not configured");
  if (!apiUrl) throw new Error("ZEPTOMAIL_API_URL is not configured");
  if (!from) throw new Error("EMAIL_FROM is not configured");

  const rawToken = String(token || "").trim();
  const authHeader = /^zoho-enczapikey\b/i.test(rawToken)
    ? rawToken
    : `Zoho-enczapikey ${rawToken}`;

  const clientReference = input.providerIdentity?.clientReference ?? crypto.randomUUID();
  const endpoint = new URL(apiUrl);
  if (batch) {
    if (endpoint.protocol !== 'https:' || !/^\/v1\.1\/email\/?$/.test(endpoint.pathname) || input.bcc?.length || !batch.size) {
      throw new Error('Invalid ZeptoMail batch configuration');
    }
    endpoint.pathname = '/v1.1/email/batch';
  }
  const res = await fetch(batch ? endpoint.href : apiUrl, {
    // This Worker supports manual redirects. The !res.ok check below rejects
    // every 3xx without forwarding the batch or its authorization header.
    ...(batch ? { redirect: 'manual' as const } : {}),
    method: "POST",
    signal: emailProviderSignal(),
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      // ZeptoMail uses this auth scheme for API tokens.
      Authorization: authHeader,
    },
    body: JSON.stringify({
      from: { address: from, name: fromName },
      to: batch
        ? Array.from(batch, ([address, reference]) => ({
            email_address: { address },
            merge_info: { xflex_delivery_ref: reference },
          }))
        : [{ email_address: { address: input.to } }],
      ...(input.bcc?.length
        ? { bcc: input.bcc.map((address) => ({ email_address: { address } })) }
        : {}),
      subject: input.subject,
      client_reference: batch ? "{{xflex_delivery_ref}}" : clientReference,
      ...(input.providerIdentity?.idempotencyKey ? { idempotency_key: input.providerIdentity.idempotencyKey } : {}),
      textbody: input.text,
      htmlbody: input.html || input.text.replace(/\n/g, "<br/>"),
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    if (input.providerIdentity?.idempotencyKey && /\bSM_158\b/.test(body) && /\bTM_7001\b/.test(body)) {
      throw Object.assign(new EmailSendError('Previous support email submission requires reconciliation', {
        category: 'unknown', attemptedProviders: ['zeptomail'], providerUsed: 'zeptomail',
      }), { duplicateSubmission: true });
    }
    // Provider errors may echo the full batch. Keep addresses out of shared diagnostics.
    const trimmed = batch ? "" : (body || "").trim();
    const suffix = trimmed ? `: ${trimmed}` : "";
    throw Object.assign(new Error(`ZeptoMail failed (${res.status}${res.statusText ? ` ${res.statusText}` : ""})${suffix}`), { providerStatus: res.status });
  }

  const response = await res.json().catch(() => null) as { request_id?: unknown } | null;
  return {
    requestId: typeof response?.request_id === "string" ? response.request_id : null,
    clientReference,
  };
}

/** Internal durable support transport. Caller owns frozen recipient eligibility and retries.
 * Never forward company copies or fall back to another provider after an uncertain send.
 */
export async function sendFrozenSupportStaffEmail(input: {
  id: string; clientReference: string; to: string; recipients: StaffBccBatchRecipient[];
  subject: string; text: string; html: string; eventType: string; conversationId: number;
  useProviderIdempotency?: boolean;
}): Promise<{ requestId: string | null }> {
  if (!input.id || input.id.length > 100 || input.recipients.length > 50
    || !isLikelyValidEmail(input.to) || input.recipients.some(r => !isLikelyValidEmail(r.email) || normalizeEmailAddress(r.email) === normalizeEmailAddress(input.to))
    || new Set(input.recipients.map(r => normalizeEmailAddress(r.email))).size !== input.recipients.length
    || !['auto','zeptomail'].includes(ENV.emailProvider)) {
    throw new EmailSendError('Invalid durable support email configuration', {
      category: 'config', attemptedProviders: [], providerUsed: null,
    });
  }
  let result: ProviderSendResult;
  try {
    result = await sendViaZeptoMail({ to: input.to, bcc: input.recipients.map(r => r.email),
      subject: input.subject, text: input.text, html: input.html, skipSupportForwarding: true,
      providerIdentity: { ...(input.useProviderIdempotency ? { idempotencyKey: input.id } : {}), clientReference: input.clientReference } });
  } catch (error) {
    if ((error as { duplicateSubmission?: boolean })?.duplicateSubmission) throw error;
    throw Object.assign(new EmailSendError('Durable support provider attempt failed', {
      category: categorizeEmailError(error), attemptedProviders: ['zeptomail'], providerUsed: 'zeptomail',
    }), { retryableRejected: (error as { providerStatus?: number })?.providerStatus === 429 });
  }
  // This existing audit helper is best effort. Its failure must not change acceptance.
  try {
    const { logEmailDeliveryAttempts } = await import('../db');
    await logEmailDeliveryAttempts([
      { email: input.to, userId: null, mode: 'bcc_batch_primary' },
      ...input.recipients.map(r => ({ email: r.email, userId: r.userId ?? null, mode: 'bcc_batch' })),
    ].map(r => ({ recipientEmail: r.email, recipientUserId: r.userId, subject: input.subject,
      eventType: input.eventType, templateId: 'staff_alert', status: 'sent', provider: 'zeptomail',
      providerRequestId: result.requestId, providerClientReference: result.clientReference,
      metadata: { deliveryMode: r.mode, providerBatchKey: input.id, conversationId: input.conversationId,
        recipientCount: input.recipients.length + 1, supportSessionDelivery: true, providerIdempotencyUsed: !!input.useProviderIdempotency } })));
  } catch { /* Acceptance is authoritative; durable dispatch state is persisted by caller. */ }
  return { requestId: result.requestId };
}

async function sendViaResend(input: SendEmailInput) {
  const apiKey = ENV.resendApiKey;
  const from = ENV.emailFrom;

  if (!apiKey) throw new Error("RESEND_API_KEY is not configured");
  if (!from) throw new Error("EMAIL_FROM is not configured");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: emailProviderSignal(),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      ...(input.bcc?.length ? { bcc: input.bcc } : {}),
      subject: input.subject,
      ...(input.html ? { html: input.html } : { text: input.text }),
      ...(input.headers ? { headers: input.headers } : {}),
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Resend failed (${res.status}): ${body}`);
  }
}

async function sendViaMailChannels(input: SendEmailInput) {
  const from = ENV.emailFrom;
  if (!from) throw new Error("EMAIL_FROM is not configured");

  const res = await fetch("https://api.mailchannels.net/tx/v1/send", {
    method: "POST",
    signal: emailProviderSignal(),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      personalizations: [{
        to: [{ email: input.to }],
        ...(input.bcc?.length ? { bcc: input.bcc.map((email) => ({ email })) } : {}),
      }],
      from: { email: from, name: ENV.emailFromName || "XFlex Academy" },
      subject: input.subject,
      content: input.html
        ? [{ type: "text/html", value: input.html }, { type: "text/plain", value: input.text }]
        : [{ type: "text/plain", value: input.text }],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`MailChannels failed (${res.status}): ${body}`);
  }
}

function isSupportMailbox(email: string) {
  const normalized = String(email || "").trim().toLowerCase();
  return normalized === "support@xflexacademy.com";
}

async function forwardSupportMailboxCopies(input: SendEmailInput) {
  if (input.skipSupportForwarding || !isSupportMailbox(input.to)) return;

  try {
    const { getConfiguredAdminNotificationEmails } = await import("../db");
    const adminEmails = (await getConfiguredAdminNotificationEmails())
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email && !isSupportMailbox(email));

    if (!adminEmails.length) return;

    await Promise.allSettled(adminEmails.map((to) => sendEmail({
      ...input,
      to,
      skipSupportForwarding: true,
      audit: {
        ...input.audit,
        metadata: {
          ...(input.audit?.metadata || {}),
          forwardedFromSupportMailbox: input.to,
        },
      },
    })));
  } catch (error) {
    logger.warn("[EMAIL] Failed to forward support mailbox copy", {
      to: input.to,
      eventType: input.audit?.eventType || 'generic',
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function sendEmail(input: SendEmailInput): Promise<{
  provider: string | null;
  attemptedProviders: string[];
  providerRequestId?: string | null;
  skipped?: 'unsubscribed' | 'suppressed';
}> {
  const provider = ENV.emailProvider;
  const attemptedProviders: string[] = [];
  let providerUsed: string | null = null;
  let providerRequestId: string | null = null;
  let providerClientReference: string | null = null;

  const normalizedRecipient = normalizeEmailAddress(input.to);
  try {
    const { getPermanentlySuppressedEmailAddresses } = await import("../db");
    const permanentlySuppressed = await getPermanentlySuppressedEmailAddresses([normalizedRecipient]);
    if (permanentlySuppressed.has(normalizedRecipient)) {
      await writeEmailDeliveryAudit(input, {
        status: 'skipped_suppressed',
        provider: null,
        errorMessage: 'Recipient is permanently suppressed',
      });
      logger.info("[EMAIL] Skipped permanently suppressed recipient", {
        to: normalizedRecipient,
        eventType: input.audit?.eventType || 'generic',
      });
      return { provider: null, attemptedProviders: [], skipped: 'suppressed' };
    }
  } catch (error) {
    logger.warn("[EMAIL] Permanent suppression check failed; continuing with send", {
      to: normalizedRecipient,
      eventType: input.audit?.eventType || 'generic',
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const suppressibleCategory = input.audit?.category;
  if (isSuppressibleEmailCategory(suppressibleCategory)) {
    try {
      const { isEmailSuppressed } = await import("../db");
      const suppressed = await isEmailSuppressed(
        input.to,
        suppressibleCategory as Exclude<EmailCategory, 'transactional'>,
      );
      if (suppressed) {
        await writeEmailDeliveryAudit(input, {
          status: 'skipped_unsubscribed',
          provider: null,
          errorMessage: null,
        });
        logger.info("[EMAIL] Skipped suppressed recipient", {
          to: input.to,
          eventType: input.audit?.eventType || 'generic',
          category: suppressibleCategory,
        });
        return { provider: null, attemptedProviders: [], skipped: 'unsubscribed' };
      }
    } catch (error) {
      logger.warn("[EMAIL] Suppression check failed; continuing with send", {
        to: input.to,
        eventType: input.audit?.eventType || 'generic',
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  await forwardSupportMailboxCopies(input);

  const attemptWith = async (providerName: string, sendFn: (input: SendEmailInput) => Promise<unknown>) => {
    attemptedProviders.push(providerName);
    const result = await sendFn(input);
    providerUsed = providerName;
    if (result && typeof result === 'object' && typeof (result as { requestId?: unknown }).requestId === 'string') {
      providerRequestId = (result as { requestId: string }).requestId;
    }
    if (result && typeof result === 'object' && typeof (result as { clientReference?: unknown }).clientReference === 'string') {
      providerClientReference = (result as { clientReference: string }).clientReference;
    }
  };

  try {
    if (provider === "resend") {
      await attemptWith("resend", sendViaResend);
      await writeEmailDeliveryAudit(input, { status: 'sent', provider: providerUsed, providerRequestId, providerClientReference });
      return { provider: providerUsed, attemptedProviders: [...attemptedProviders], providerRequestId };
    }

    if (provider === "zeptomail") {
      await attemptWith("zeptomail", sendViaZeptoMail);
      await writeEmailDeliveryAudit(input, { status: 'sent', provider: providerUsed, providerRequestId, providerClientReference });
      return { provider: providerUsed, attemptedProviders: [...attemptedProviders], providerRequestId };
    }

    if (provider === "mailchannels") {
      await attemptWith("mailchannels", sendViaMailChannels);
      await writeEmailDeliveryAudit(input, { status: 'sent', provider: providerUsed, providerRequestId, providerClientReference });
      return { provider: providerUsed, attemptedProviders: [...attemptedProviders], providerRequestId };
    }

    // Auto: attempt ZeptoMail if configured, then Resend, then MailChannels.
    // If a provider fails, try the next one so OTP delivery doesn't break.
    const errors: string[] = [];

    if (ENV.zeptoMailToken) {
      try {
        await attemptWith("zeptomail", sendViaZeptoMail);
        await writeEmailDeliveryAudit(input, { status: 'sent', provider: providerUsed, providerRequestId, providerClientReference });
        return { provider: providerUsed, attemptedProviders: [...attemptedProviders], providerRequestId };
      } catch (e) {
        errors.push(e instanceof Error ? e.message : String(e));
      }
    }

    if (ENV.resendApiKey) {
      try {
        await attemptWith("resend", sendViaResend);
        await writeEmailDeliveryAudit(input, { status: 'sent', provider: providerUsed, providerRequestId, providerClientReference });
        return { provider: providerUsed, attemptedProviders: [...attemptedProviders], providerRequestId };
      } catch (e) {
        errors.push(e instanceof Error ? e.message : String(e));
      }
    }

    try {
      await attemptWith("mailchannels", sendViaMailChannels);
      await writeEmailDeliveryAudit(input, { status: 'sent', provider: providerUsed, providerRequestId, providerClientReference });
      return { provider: providerUsed, attemptedProviders: [...attemptedProviders], providerRequestId };
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }

    throw new Error(errors.join(" | ") || "Failed to send email");
  } catch (error) {
    const resolvedProvider = providerUsed || (provider && provider !== "auto" ? provider : attemptedProviders.join(",") || null);
    const category = categorizeEmailError(error);
    await writeEmailDeliveryAudit(input, {
      status: 'failed',
      provider: resolvedProvider,
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    logger.error("[EMAIL] Failed to send email", {
      to: input.to,
      provider: resolvedProvider || provider,
      category,
      attemptedProviders,
      error: error instanceof Error ? error.message : "Unknown error",
    });
    throw new EmailSendError(
      error instanceof Error ? error.message : String(error),
      { category, attemptedProviders: [...attemptedProviders], providerUsed: providerUsed },
    );
  }
}

export type BccBatchRecipient = {
  email: string;
  userId: number;
};

export type StaffBccBatchRecipient = {
  email: string;
  userId?: number | null;
};

export type AdminNotificationBccRecipient = {
  email: string;
  userId: number;
};

export const ADMIN_NOTIFICATION_BCC_RECIPIENT_LIMIT = 499;

type AdminNotificationRecipientGroup = {
  email: string;
  userIds: number[];
};

function groupAdminNotificationRecipients(
  recipients: AdminNotificationBccRecipient[]
): AdminNotificationRecipientGroup[] {
  const uniqueRecipients = new Map<string, AdminNotificationRecipientGroup>();
  for (const recipient of recipients) {
    const normalized = normalizeEmailAddress(recipient.email);
    if (!recipient.userId || !isLikelyValidEmail(normalized)) continue;
    const existing = uniqueRecipients.get(normalized);
    if (existing) {
      if (!existing.userIds.includes(recipient.userId)) existing.userIds.push(recipient.userId);
    } else {
      uniqueRecipients.set(normalized, { email: normalized, userIds: [recipient.userId] });
    }
  }
  return [...uniqueRecipients.values()];
}

export function preflightAdminNotificationEmail(input: {
  recipients: AdminNotificationBccRecipient[];
  supportTo?: string;
}): { recipientCount: number; deliveryMode: "single_to" | "bcc_batch" | "none" } {
  const recipients = groupAdminNotificationRecipients(input.recipients);
  if (recipients.length === 0) return { recipientCount: 0, deliveryMode: "none" };
  if (recipients.length === 1) return { recipientCount: 1, deliveryMode: "single_to" };

  if (recipients.length > ADMIN_NOTIFICATION_BCC_RECIPIENT_LIMIT) {
    throw new EmailSendError("Admin notification BCC batch exceeds the safe recipient limit", {
      category: "config",
      attemptedProviders: [],
      providerUsed: null,
    });
  }
  if (ENV.emailProvider !== "auto" && ENV.emailProvider !== "zeptomail") {
    throw new EmailSendError("Admin notification BCC batches require ZeptoMail", {
      category: "config",
      attemptedProviders: [],
      providerUsed: null,
    });
  }
  const supportTo = normalizeEmailAddress(input.supportTo || "support@xflexacademy.com");
  if (!isLikelyValidEmail(supportTo)) {
    throw new EmailSendError("Admin notification BCC batch requires a valid support mailbox", {
      category: "config",
      attemptedProviders: [],
      providerUsed: null,
    });
  }
  return { recipientCount: recipients.length, deliveryMode: "bcc_batch" };
}

export async function sendAdminNotificationEmail(input: {
  recipients: AdminNotificationBccRecipient[];
  subject: string;
  text: string;
  html?: string;
  eventType: string;
  templateId: string;
  providerBatchKey: string;
  metadata?: Record<string, unknown>;
  supportTo?: string;
}): Promise<{
  provider: string | null;
  attemptedProviders: string[];
  providerRequestId: string | null;
  sentUserIds: number[];
  skippedUserIds: number[];
  recipientCount: number;
  deliveryMode: "single_to" | "bcc_batch" | "none";
}> {
  const recipients = groupAdminNotificationRecipients(input.recipients);
  if (!recipients.length) {
    return {
      provider: null,
      attemptedProviders: [],
      providerRequestId: null,
      sentUserIds: [],
      skippedUserIds: [],
      recipientCount: 0,
      deliveryMode: "none",
    };
  }

  if (recipients.length === 1) {
    const [recipient] = recipients;
    const result = await sendEmail({
      to: recipient.email,
      subject: input.subject,
      text: input.text,
      html: input.html,
      audit: {
        eventType: input.eventType,
        templateId: input.templateId,
        recipientUserId: recipient.userIds[0],
        category: "marketing",
        metadata: {
          ...(input.metadata || {}),
          deliveryMode: "single_to",
          providerBatchKey: input.providerBatchKey,
        },
      },
    });
    return {
      provider: result.provider,
      attemptedProviders: result.attemptedProviders,
      providerRequestId: null,
      sentUserIds: result.skipped ? [] : recipient.userIds,
      skippedUserIds: result.skipped ? recipient.userIds : [],
      recipientCount: recipients.length,
      deliveryMode: "single_to",
    };
  }

  preflightAdminNotificationEmail({ recipients: input.recipients, supportTo: input.supportTo });
  const supportTo = normalizeEmailAddress(input.supportTo || "support@xflexacademy.com");

  const deliverable: AdminNotificationRecipientGroup[] = [];
  const skippedUnsubscribed: AdminNotificationRecipientGroup[] = [];
  const skippedPermanentlySuppressed: AdminNotificationRecipientGroup[] = [];
  try {
    const {
      getPermanentlySuppressedEmailAddresses,
      getSuppressedEmailAddresses,
    } = await import("../db");
    const recipientEmails = recipients.map((recipient) => recipient.email);
    const [unsubscribedEmails, permanentlySuppressedEmails] = await Promise.all([
      getSuppressedEmailAddresses(
        recipientEmails,
        "marketing",
      ),
      getPermanentlySuppressedEmailAddresses(recipientEmails),
    ]);
    for (const recipient of recipients) {
      if (permanentlySuppressedEmails.has(recipient.email)) {
        skippedPermanentlySuppressed.push(recipient);
      } else if (unsubscribedEmails.has(recipient.email)) {
        skippedUnsubscribed.push(recipient);
      } else {
        deliverable.push(recipient);
      }
    }
  } catch (error) {
    logger.warn("[EMAIL] Admin notification suppression check failed; continuing with send", {
      eventType: input.eventType,
      error: error instanceof Error ? error.message : String(error),
    });
    deliverable.push(...recipients);
  }
  const skipped = [...skippedPermanentlySuppressed, ...skippedUnsubscribed];

  const auditSkipped = async (
    recipientGroups: AdminNotificationRecipientGroup[],
    status: "skipped_suppressed" | "skipped_unsubscribed",
  ) => {
    if (!recipientGroups.length) return;
    const { logEmailDeliveryAttempts } = await import("../db");
    await logEmailDeliveryAttempts(recipientGroups.flatMap((recipient) => recipient.userIds.map((userId) => ({
      recipientEmail: recipient.email,
      recipientUserId: userId,
      eventType: input.eventType,
      templateId: input.templateId,
      subject: input.subject,
      status,
      provider: null,
      errorMessage: status === "skipped_suppressed" ? "Recipient is permanently suppressed" : null,
      metadata: {
        ...(input.metadata || {}),
        deliveryMode: "bcc_batch",
        providerBatchKey: input.providerBatchKey,
      },
    }))));
  };

  if (skipped.length) {
    try {
      await Promise.all([
        auditSkipped(skippedPermanentlySuppressed, "skipped_suppressed"),
        auditSkipped(skippedUnsubscribed, "skipped_unsubscribed"),
      ]);
    } catch (error) {
      logger.warn("[EMAIL] Failed to audit skipped admin notification recipients", {
        eventType: input.eventType,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (!deliverable.length) {
    return {
      provider: null,
      attemptedProviders: [],
      providerRequestId: null,
      sentUserIds: [],
      skippedUserIds: skipped.flatMap((recipient) => recipient.userIds),
      recipientCount: recipients.length,
      deliveryMode: "none",
    };
  }

  const auditRecipients = [
    { email: supportTo, userId: null, deliveryMode: "bcc_batch_primary" },
    ...deliverable.flatMap((recipient) => recipient.userIds.map((userId) => ({
      email: recipient.email,
      userId,
      deliveryMode: "bcc_batch",
    }))),
  ];

  let providerResult: Awaited<ReturnType<typeof sendViaZeptoMail>>;
  try {
    providerResult = await sendViaZeptoMail({
      to: supportTo,
      bcc: deliverable.map((recipient) => recipient.email),
      subject: input.subject,
      text: input.text,
      html: input.html,
      skipSupportForwarding: true,
    });
  } catch (error) {
    const category = categorizeEmailError(error);
    try {
      const { logEmailDeliveryAttempts } = await import("../db");
      await logEmailDeliveryAttempts(auditRecipients.map((recipient) => ({
        recipientEmail: recipient.email,
        recipientUserId: recipient.userId,
        eventType: input.eventType,
        templateId: input.templateId,
        subject: input.subject,
        status: "failed",
        provider: "zeptomail",
        errorMessage: error instanceof Error ? error.message : String(error),
        metadata: {
          ...(input.metadata || {}),
          deliveryMode: recipient.deliveryMode,
          providerBatchKey: input.providerBatchKey,
        },
      })));
    } catch {
      // Keep the provider failure authoritative; audit logging is best-effort.
    }
    logger.error("[EMAIL] Admin notification BCC batch failed", {
      to: supportTo,
      recipientCount: deliverable.length,
      skippedCount: skipped.length,
      providerBatchKey: input.providerBatchKey,
      category,
      eventType: input.eventType,
      error: error instanceof Error ? error.message : String(error),
    });
    throw new EmailSendError(
      error instanceof Error ? error.message : String(error),
      { category, attemptedProviders: ["zeptomail"], providerUsed: "zeptomail" },
    );
  }

  try {
    const { logEmailDeliveryAttempts } = await import("../db");
    await logEmailDeliveryAttempts(auditRecipients.map((recipient) => ({
      recipientEmail: recipient.email,
      recipientUserId: recipient.userId,
      eventType: input.eventType,
      templateId: input.templateId,
      subject: input.subject,
      status: "sent",
      provider: "zeptomail",
      providerRequestId: providerResult.requestId,
      providerClientReference: providerResult.clientReference,
      metadata: {
        ...(input.metadata || {}),
        deliveryMode: recipient.deliveryMode,
        providerBatchKey: input.providerBatchKey,
        providerRequestId: providerResult.requestId,
      },
    })));
  } catch (error) {
    logger.warn("[EMAIL] Admin notification BCC batch audit failed after provider acceptance", {
      eventType: input.eventType,
      providerBatchKey: input.providerBatchKey,
      providerRequestId: providerResult.requestId,
      providerClientReference: providerResult.clientReference,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  logger.info("[EMAIL] Admin notification BCC batch accepted", {
    to: supportTo,
    recipientCount: deliverable.length,
    skippedCount: skipped.length,
    providerBatchKey: input.providerBatchKey,
    providerRequestId: providerResult.requestId,
    eventType: input.eventType,
  });
  return {
    provider: "zeptomail",
    attemptedProviders: ["zeptomail"],
    providerRequestId: providerResult.requestId,
    sentUserIds: deliverable.flatMap((recipient) => recipient.userIds),
    skippedUserIds: skipped.flatMap((recipient) => recipient.userIds),
    recipientCount: recipients.length,
    deliveryMode: "bcc_batch",
  };
}

export async function sendStaffBccBatch(input: {
  to: string;
  recipients: StaffBccBatchRecipient[];
  subject: string;
  text: string;
  html?: string;
  eventType: string;
  templateId: string;
  providerBatchKey: string;
  metadata?: Record<string, unknown>;
}): Promise<{
  provider: "zeptomail";
  attemptedProviders: ["zeptomail"];
  providerRequestId: string | null;
  recipientCount: number;
}> {
  const companyTo = input.to.trim().toLowerCase();
  const uniqueRecipients = new Map<string, StaffBccBatchRecipient>();
  for (const recipient of input.recipients) {
    const normalized = recipient.email.trim().toLowerCase();
    if (!normalized || normalized === companyTo) continue;
    if (!uniqueRecipients.has(normalized)) {
      uniqueRecipients.set(normalized, { ...recipient, email: normalized });
    }
  }
  const recipients = [...uniqueRecipients.values()];
  if (!companyTo) throw new EmailSendError("Staff BCC batch requires a primary recipient", {
    category: "config",
    attemptedProviders: [],
    providerUsed: null,
  });
  if (recipients.length > 50) throw new EmailSendError("Staff BCC batch exceeds the safe 50-recipient limit", {
    category: "config",
    attemptedProviders: [],
    providerUsed: null,
  });
  if (ENV.emailProvider !== "auto" && ENV.emailProvider !== "zeptomail") {
    throw new EmailSendError("Staff BCC batches require ZeptoMail", {
      category: "config",
      attemptedProviders: [],
      providerUsed: null,
    });
  }

  const deliverable: StaffBccBatchRecipient[] = [];
  const skipped: StaffBccBatchRecipient[] = [];
  try {
    const { getPermanentlySuppressedEmailAddresses } = await import("../db");
    const suppressedEmails = await getPermanentlySuppressedEmailAddresses(
      recipients.map((recipient) => recipient.email),
    );
    for (const recipient of recipients) {
      if (suppressedEmails.has(recipient.email)) skipped.push(recipient);
      else deliverable.push(recipient);
    }
  } catch (error) {
    logger.warn("[EMAIL] Staff BCC permanent suppression check failed; continuing with send", {
      eventType: input.eventType,
      error: error instanceof Error ? error.message : String(error),
    });
    deliverable.push(...recipients);
  }

  if (skipped.length) {
    try {
      const { logEmailDeliveryAttempts } = await import("../db");
      await logEmailDeliveryAttempts(skipped.map((recipient) => ({
        recipientEmail: recipient.email,
        recipientUserId: recipient.userId ?? null,
        eventType: input.eventType,
        templateId: input.templateId,
        subject: input.subject,
        status: "skipped_suppressed",
        provider: null,
        errorMessage: "Recipient is permanently suppressed",
        metadata: {
          ...(input.metadata || {}),
          deliveryMode: "bcc_batch",
          providerBatchKey: input.providerBatchKey,
        },
      })));
    } catch (error) {
      logger.warn("[EMAIL] Failed to audit permanently suppressed staff recipients", {
        eventType: input.eventType,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const auditRecipients = [
    { email: companyTo, userId: null, deliveryMode: "bcc_batch_primary" },
    ...deliverable.map((recipient) => ({
      email: recipient.email,
      userId: recipient.userId ?? null,
      deliveryMode: "bcc_batch",
    })),
  ];

  try {
    const providerResult = await sendViaZeptoMail({
      to: companyTo,
      bcc: deliverable.map((recipient) => recipient.email),
      subject: input.subject,
      text: input.text,
      html: input.html,
      skipSupportForwarding: true,
    });
    const { logEmailDeliveryAttempts } = await import("../db");
    await logEmailDeliveryAttempts(auditRecipients.map((recipient) => ({
      recipientEmail: recipient.email,
      recipientUserId: recipient.userId,
      eventType: input.eventType,
      templateId: input.templateId,
      subject: input.subject,
      status: "sent",
      provider: "zeptomail",
      providerRequestId: providerResult.requestId,
      providerClientReference: providerResult.clientReference,
      metadata: {
        ...(input.metadata || {}),
        deliveryMode: recipient.deliveryMode,
        providerBatchKey: input.providerBatchKey,
        providerRequestId: providerResult.requestId,
      },
    })));
    logger.info("[EMAIL] Staff BCC batch accepted", {
      to: companyTo,
      recipientCount: deliverable.length,
      skippedCount: skipped.length,
      providerBatchKey: input.providerBatchKey,
      providerRequestId: providerResult.requestId,
      eventType: input.eventType,
    });
    return {
      provider: "zeptomail",
      attemptedProviders: ["zeptomail"],
      providerRequestId: providerResult.requestId,
      recipientCount: recipients.length,
    };
  } catch (error) {
    const category = categorizeEmailError(error);
    try {
      const { logEmailDeliveryAttempts } = await import("../db");
      await logEmailDeliveryAttempts(auditRecipients.map((recipient) => ({
        recipientEmail: recipient.email,
        recipientUserId: recipient.userId,
        eventType: input.eventType,
        templateId: input.templateId,
        subject: input.subject,
        status: "failed",
        provider: "zeptomail",
        errorMessage: error instanceof Error ? error.message : String(error),
        metadata: {
          ...(input.metadata || {}),
          deliveryMode: recipient.deliveryMode,
          providerBatchKey: input.providerBatchKey,
        },
      })));
    } catch {
      // The provider failure remains authoritative; audit logging is best-effort.
    }
    logger.error("[EMAIL] Staff BCC batch failed", {
      to: companyTo,
      recipientCount: deliverable.length,
      skippedCount: skipped.length,
      providerBatchKey: input.providerBatchKey,
      category,
      eventType: input.eventType,
      error: error instanceof Error ? error.message : String(error),
    });
    throw new EmailSendError(
      error instanceof Error ? error.message : String(error),
      { category, attemptedProviders: ["zeptomail"], providerUsed: "zeptomail" },
    );
  }
}

/** One personalized message per student, plus one independent academy copy. */
export async function sendRecommendationBatch(input: {
  recipients: BccBatchRecipient[];
  subject: string;
  text: string;
  html?: string;
  eventType: string;
  templateId: string;
  providerBatchKey: string;
  metadata?: Record<string, unknown>;
}): Promise<{
  provider: "zeptomail" | null;
  attemptedProviders: ["zeptomail"] | [];
  providerRequestId: string | null;
  recipientCount: number;
  sentUserIds: number[];
  skippedUserIds: number[];
}> {
  const companyTo = ENV.recommendationEmailTo.trim().toLowerCase();
  const uniqueRecipients = new Map<string, BccBatchRecipient>();
  for (const recipient of input.recipients) {
    const normalized = recipient.email.trim().toLowerCase();
    if (!normalized || normalized === companyTo) continue;
    if (!uniqueRecipients.has(normalized)) {
      uniqueRecipients.set(normalized, { ...recipient, email: normalized });
    }
  }
  const recipients = [...uniqueRecipients.values()];
  if (!companyTo) throw new EmailSendError("RECOMMENDATION_EMAIL_TO is not configured", {
    category: "config",
    attemptedProviders: [],
    providerUsed: null,
  });
  if (!recipients.length) throw new EmailSendError("Recommendation batch has no recipients", {
    category: "config",
    attemptedProviders: [],
    providerUsed: null,
  });
  if (recipients.length > 50) throw new EmailSendError("Recommendation batch exceeds the safe 50-recipient limit", {
    category: "config",
    attemptedProviders: [],
    providerUsed: null,
  });
  if (ENV.emailProvider !== "auto" && ENV.emailProvider !== "zeptomail") {
    throw new EmailSendError("Recommendation batches require ZeptoMail", {
      category: "config",
      attemptedProviders: [],
      providerUsed: null,
    });
  }

  const deliverable: BccBatchRecipient[] = [];
  const skipped: BccBatchRecipient[] = [];
  try {
    const { getPermanentlySuppressedEmailAddresses } = await import("../db");
    const suppressedEmails = await getPermanentlySuppressedEmailAddresses(
      recipients.map((recipient) => recipient.email),
    );
    for (const recipient of recipients) {
      if (suppressedEmails.has(recipient.email)) skipped.push(recipient);
      else deliverable.push(recipient);
    }
  } catch (error) {
    logger.warn("[EMAIL] Recommendation permanent suppression check failed; continuing with send", {
      eventType: input.eventType,
      error: error instanceof Error ? error.message : String(error),
    });
    deliverable.push(...recipients);
  }

  if (skipped.length) {
    try {
      const { logEmailDeliveryAttempts } = await import("../db");
      await logEmailDeliveryAttempts(skipped.map((recipient) => ({
        recipientEmail: recipient.email,
        recipientUserId: recipient.userId,
        eventType: input.eventType,
        templateId: input.templateId,
        subject: input.subject,
        status: "skipped_suppressed",
        provider: null,
        errorMessage: "Recipient is permanently suppressed",
        metadata: {
          ...(input.metadata || {}),
          deliveryMode: "recipient_batch",
          providerBatchKey: input.providerBatchKey,
        },
      })));
    } catch (error) {
      logger.warn("[EMAIL] Failed to audit permanently suppressed recommendation recipients", {
        eventType: input.eventType,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (!deliverable.length) {
    return {
      provider: null,
      attemptedProviders: [],
      providerRequestId: null,
      recipientCount: recipients.length,
      sentUserIds: [],
      skippedUserIds: skipped.map((recipient) => recipient.userId),
    };
  }

  try {
    const references = new Map<string, string>();
    references.set(companyTo, 'rec-copy:' + crypto.randomUUID());
    for (const recipient of deliverable) references.set(recipient.email, 'rec:' + crypto.randomUUID());
    const providerResult = await sendViaZeptoMail({
      to: companyTo,
      subject: input.subject,
      text: input.text,
      html: input.html,
      skipSupportForwarding: true,
    }, references);
    const acceptedAt = new Date().toISOString();
    // Once ZeptoMail accepts a batch, audit failures must never enqueue another send.
    try {
      const { logEmailDeliveryAttempts } = await import("../db");
      await logEmailDeliveryAttempts(deliverable.map((recipient) => ({
        recipientEmail: recipient.email,
        recipientUserId: recipient.userId,
        eventType: input.eventType,
        templateId: input.templateId,
        subject: input.subject,
        status: "sent",
        provider: "zeptomail",
        providerRequestId: providerResult.requestId,
        providerClientReference: references.get(recipient.email),
        metadata: {
          ...(input.metadata || {}),
          deliveryMode: "recipient_batch",
          providerBatchKey: input.providerBatchKey,
          providerRequestId: providerResult.requestId,
          acceptedAt,
        },
      })));
    } catch {
      logger.warn("[EMAIL] Could not record accepted recommendation batch", { providerBatchKey: input.providerBatchKey });
    }
    logger.info("[EMAIL] Recommendation batch accepted", {
      recipientCount: deliverable.length,
      skippedCount: skipped.length,
      providerBatchKey: input.providerBatchKey,
      providerRequestId: providerResult.requestId,
    });
    return {
      provider: "zeptomail",
      attemptedProviders: ["zeptomail"],
      providerRequestId: providerResult.requestId,
      recipientCount: recipients.length,
      sentUserIds: deliverable.map((recipient) => recipient.userId),
      skippedUserIds: skipped.map((recipient) => recipient.userId),
    };
  } catch (error) {
    const category = categorizeEmailError(error);
    try {
      const { logEmailDeliveryAttempts } = await import("../db");
      await logEmailDeliveryAttempts(deliverable.map((recipient) => ({
        recipientEmail: recipient.email,
        recipientUserId: recipient.userId,
        eventType: input.eventType,
        templateId: input.templateId,
        subject: input.subject,
        status: "failed",
        provider: "zeptomail",
        errorMessage: error instanceof Error ? error.message : String(error),
        metadata: {
          ...(input.metadata || {}),
          deliveryMode: "recipient_batch",
          providerBatchKey: input.providerBatchKey,
        },
      })));
    } catch {
      // The provider failure remains authoritative; audit logging is best-effort.
    }
    logger.error("[EMAIL] Recommendation batch failed", {
      recipientCount: deliverable.length,
      skippedCount: skipped.length,
      providerBatchKey: input.providerBatchKey,
      category,
      error: error instanceof Error ? error.message : String(error),
    });
    throw new EmailSendError(
      error instanceof Error ? error.message : String(error),
      { category, attemptedProviders: ["zeptomail"], providerUsed: "zeptomail" },
    );
  }
}

export async function sendLoginCodeEmail(input: {
  to: string;
  code: string;
  expiresMinutes: number;
}) {
  const subject = `Your XFlex Academy login code`;
  const text = `Your XFlex Academy login code is: ${input.code}\n\nThis code expires in ${input.expiresMinutes} minutes.\n\nIf you did not request this, you can ignore this email.`;

  await sendEmail({
    to: input.to,
    subject,
    text,
    audit: {
      eventType: 'login_code',
      templateId: 'login_code',
    },
  });
}
