import type { D1Database } from "@cloudflare/workers-types";
import { CURRENT_TERMS_VERSION } from "../../shared/legal";
import { LEGAL_VERSION_LINKS } from "../../shared/legalDocumentVersions";
import {
  buildPolicyUpdateNotice,
  planPolicyUpdateRecipients,
  POLICY_UPDATE_CAMPAIGN,
  POLICY_UPDATE_EMAIL_EVENT,
  type PolicyNoticeAccount,
} from "../../shared/policyUpdateNotice";

/** One-off, bounded operator workflow; no public API, cron, or login side effect.
 * The caller must verify the published archives/UI before invoking queue(). */
export async function preparePolicyUpdateNotice(database: D1Database) {
  const accounts = await database
    .prepare(
      "SELECT id,email,isStaff,login_blocked_at AS loginBlockedAt FROM users ORDER BY id LIMIT 10001"
    )
    .all<PolicyNoticeAccount>();
  const staff = await database
    .prepare("SELECT email FROM admins ORDER BY id LIMIT 10001")
    .all<{ email: string }>();
  if ((staff.results?.length ?? 0) > 10_000)
    throw new Error("Staff exclusion exceeds reviewed limit");
  return planPolicyUpdateRecipients(
    accounts.results ?? [],
    (staff.results ?? []).map(row => row.email)
  );
}

export async function queuePolicyUpdateNotice(database: D1Database) {
  const expected = LEGAL_VERSION_LINKS[CURRENT_TERMS_VERSION];
  const registry = await database
    .prepare(
      "SELECT terms_sha256,refund_sha256 FROM legal_document_versions WHERE version=?"
    )
    .bind(CURRENT_TERMS_VERSION)
    .first<{ terms_sha256: string; refund_sha256: string }>();
  const enabled = await database
    .prepare(
      "SELECT settingValue FROM admin_settings WHERE settingKey='terms_acceptance_gate_enabled'"
    )
    .first<string>("settingValue");
  if (
    !registry ||
    registry.terms_sha256 !== expected.termsSha256 ||
    registry.refund_sha256 !== expected.refundSha256 ||
    enabled !== "true"
  ) {
    throw new Error(
      "The current policy registry and enabled consent gate must be verified before queueing"
    );
  }
  const plan = await preparePolicyUpdateNotice(database);
  const notice = buildPolicyUpdateNotice();
  let inserted = 0;
  for (let offset = 0; offset < plan.recipients.length; offset += 25) {
    const statements = await Promise.all(
      plan.recipients.slice(offset, offset + 25).map(async recipient => {
        const digest = await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(recipient.email)
        );
        const addressHash = Array.from(new Uint8Array(digest), byte =>
          byte.toString(16).padStart(2, "0")
        ).join("");
        // Per-address uniqueness survives retries, partial batches, and account
        // duplication. Recheck the account at INSERT and again at provider drain.
        return database
          .prepare(
            `INSERT INTO email_outbox
        (dedupeKey,batchId,recipientUserId,recipientEmail,eventType,deliveryClass,templateId,emailCategory,
         subject,bodyText,bodyHtml,metadataJson,status,attempts,nextAttemptAt,createdAt,updatedAt)
        SELECT ?,?,u.id,u.email,?,'bulk',?,'transactional',?,?,?,?,'pending',0,?,?,?
        FROM users u WHERE u.id=? AND lower(trim(u.email))=? AND u.isStaff=0 AND u.login_blocked_at IS NULL
         AND NOT EXISTS(SELECT 1 FROM admins a WHERE a.email=?)
        ON CONFLICT(dedupeKey) DO NOTHING`
          )
          .bind(
            `${POLICY_UPDATE_CAMPAIGN}:${addressHash}`,
            POLICY_UPDATE_CAMPAIGN,
            POLICY_UPDATE_EMAIL_EVENT,
            POLICY_UPDATE_CAMPAIGN,
            notice.subject,
            notice.text,
            notice.html,
            JSON.stringify({
              policyVersion: CURRENT_TERMS_VERSION,
              noticeKind: "policy_update",
            }),
            new Date().toISOString(),
            new Date().toISOString(),
            new Date().toISOString(),
            recipient.userId,
            recipient.email,
            recipient.email
          );
      })
    );
    const results = await database.batch(statements);
    inserted += results.reduce(
      (total, result) => total + Number(result.meta?.changes ?? 0),
      0
    );
  }
  return {
    campaign: POLICY_UPDATE_CAMPAIGN,
    selected: plan.recipients.length,
    inserted,
    skipped: plan.skipped,
  };
}
