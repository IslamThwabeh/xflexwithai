import type { D1Database } from "@cloudflare/workers-types";
import * as db from "../db";
import { ENV } from "../_core/env";
import { logger } from "../_core/logger";
import { sendFrozenSupportStaffEmail } from "../_core/email";
import { STAFF_NOTIFICATION_EVENTS } from "../../shared/const";
import { normalizeEmailAddress } from "../../shared/emailValidation";
import {
  drainSupportStaffEmails,
  materializeSupportOverdue,
  recoverSupportStaffEvents,
  supportEmailMode,
} from "./support-staff-email.service";

export function supportProviderConfiguration() {
  return JSON.stringify([
    ENV.emailProvider,
    ENV.emailFrom,
    ENV.emailFromName,
    ENV.zeptoMailApiUrl,
  ]);
}

async function allowedStaffEmails(database: D1Database, event: string) {
  const type =
    event === "human_escalation" ? "human_escalation" : "new_support_message";
  const prefsRaw = await db.getAdminSetting("email_alert_prefs");
  const prefs = prefsRaw ? JSON.parse(prefsRaw) : {};
  if (prefs[type] === false) return null;
  const roles = STAFF_NOTIFICATION_EVENTS[type].roles;
  const [admins, staff, configured] = await Promise.all([
    database.prepare("SELECT email FROM admins").all<{ email: string }>(),
    database
      .prepare(
        `SELECT u.email,u.staffNotificationPrefs AS prefs FROM
      (SELECT DISTINCT userId FROM userRoles WHERE role IN (${roles.map(() => "?").join(",")})) r
      JOIN users u ON u.id=r.userId`
      )
      .bind(...roles)
      .all<{ email: string; prefs: string | null }>(),
    db.getConfiguredAdminNotificationEmails(),
  ]);
  const allowed = new Set(
    [...configured, ...admins.results.map(r => r.email)].map(
      normalizeEmailAddress
    )
  );
  for (const row of staff.results) {
    let staffPrefs: Record<string, boolean> = {};
    try {
      staffPrefs = JSON.parse(row.prefs ?? "{}");
    } catch {
      /* Preserve existing default-enabled behavior. */
    }
    if (staffPrefs[type] !== false)
      allowed.add(normalizeEmailAddress(row.email));
  }
  return allowed;
}

/** Reuses the minute priority lane. No new cron, polling, direct fallback or queue replay. */
export async function runSupportStaffEmailJobs(
  options: { limit?: number; alertKey?: string } = {}
) {
  const database = (await db.getDb())?.$client as D1Database | undefined;
  if (!database) return { attempted: 0, accepted: 0, review: 0 };
  const mode = await supportEmailMode(database);
  if (mode !== "enforce" && mode !== "rollback")
    return { attempted: 0, accepted: 0, review: 0 };
  if (!options.alertKey)
    try {
      await materializeSupportOverdue(database);
      await recoverSupportStaffEvents(database, event =>
        db.notifyStaffByEvent(
          event.event_type === "human_escalation"
            ? "human_escalation"
            : "new_support_message",
          {
            titleEn:
              event.event_type === "support_unanswered"
                ? "Support conversation still needs a human response"
                : "Support conversation needs attention",
            titleAr:
              event.event_type === "support_unanswered"
                ? "محادثة الدعم ما زالت بحاجة إلى رد بشري"
                : "محادثة دعم بحاجة إلى متابعة",
            contentEn:
              "Open the support conversation to review the latest messages.",
            contentAr: "افتح محادثة الدعم لمراجعة أحدث الرسائل.",
            actionUrl: `/admin/support?conversationId=${event.conversation_id}`,
            coalesceKey: `support_conversation:${event.conversation_id}`,
            metadata: {
              conversationId: event.conversation_id,
              sourceMessageId: event.source_message_id,
              supportEmailEventKey: event.event_key,
            },
          }
        )
      );
    } catch {
      logger.error("[SUPPORT_EMAIL] Intent recovery needs attention");
    }
  return drainSupportStaffEmails(
    database,
    {
      validate: async (row, recipients) => {
        if (row.provider_config !== supportProviderConfiguration())
          return "configuration_changed";
        const allowed = await allowedStaffEmails(database, row.event_type);
        if (!allowed) return null;
        const suppressed = await db.getPermanentlySuppressedEmailAddresses([
          row.to_email,
          ...recipients.map(r => r.email),
        ]);
        if (suppressed.has(normalizeEmailAddress(row.to_email))) return null;
        return recipients.filter(
          r =>
            allowed.has(normalizeEmailAddress(r.email)) &&
            !suppressed.has(normalizeEmailAddress(r.email))
        );
      },
      send: (row, recipients) =>
        sendFrozenSupportStaffEmail({
          id: row.id,
          clientReference: row.provider_client_reference,
          to: row.to_email,
          recipients,
          subject: row.subject,
          text: row.body_text,
          html: row.body_html,
          eventType: row.event_type,
          conversationId: row.conversation_id,
          useProviderIdempotency: row.provider_idempotency === 1,
        }),
    },
    { limit: options.limit ?? 1, alertKey: options.alertKey }
  );
}
