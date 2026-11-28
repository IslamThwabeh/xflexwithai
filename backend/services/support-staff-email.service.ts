import type { D1Database } from "@cloudflare/workers-types";
import {
  isLikelyValidEmail,
  normalizeEmailAddress,
} from "../../shared/emailValidation";

export type SupportEmailMode = "off" | "shadow" | "enforce" | "rollback";
export type SupportStaffRecipient = { email: string; userId?: number | null };
type Event = {
  event_key: string;
  conversation_id: number;
  generation: number;
  source_message_id: number | null;
  created_at: string;
  escalation_version: number;
  event_type: string;
  state: string;
};
export type SupportDispatch = {
  id: string;
  alert_key: string;
  conversation_id: number;
  generation: number;
  event_type: string;
  covered_client_id: number;
  human_id_at_queue: number;
  to_email: string;
  recipients_json: string;
  subject: string;
  body_text: string;
  body_html: string;
  provider_config: string;
  provider_idempotency: number;
  state: string;
  lease_token: string;
  attempts: number;
  first_attempt_at: string | null;
  provider_client_reference: string;
};
const iso = (value: number) => new Date(value).toISOString();

export async function supportStaffEmailHealth(
  database: D1Database,
  now = new Date()
) {
  const mode = await supportEmailMode(database);
  if (mode === "off") return null;
  const rows = await database
    .prepare(
      `SELECT state,COUNT(*) AS total,MIN(next_attempt_at) AS oldest_due
    FROM support_email_dispatches WHERE state IN ('pending','sending','review','failed') GROUP BY state`
    )
    .all<{ state: string; total: number; oldest_due: string }>();
  const totals = Object.fromEntries(rows.results.map(r => [r.state, r.total]));
  const stale = await database
    .prepare(
      `SELECT id FROM support_email_dispatches WHERE state IN ('pending','sending')
    AND next_attempt_at<=? LIMIT 1`
    )
    .bind(iso(now.getTime() - 300_000))
    .first();
  const issues = await database
    .prepare(
      `SELECT id,conversation_id AS conversationId,event_type AS eventType,state,reason,attempts
    FROM support_email_dispatches WHERE state IN ('review','failed') ORDER BY state,next_attempt_at,id LIMIT 10`
    )
    .all<{
      id: string;
      conversationId: number;
      eventType: string;
      state: string;
      reason: string | null;
      attempts: number;
    }>();
  return {
    mode,
    pending: totals.pending ?? 0,
    processing: totals.sending ?? 0,
    review: totals.review ?? 0,
    failed: totals.failed ?? 0,
    stale: !!stale,
    issues: issues.results,
  };
}

export async function supportEmailMode(
  database: D1Database,
  conversationId?: number
): Promise<SupportEmailMode> {
  try {
    const row = await database
      .prepare(
        `SELECT c.mode FROM support_email_control c WHERE c.id=1
      ${conversationId ? `AND (c.all_conversations=1 OR EXISTS(SELECT 1 FROM support_email_cohort h WHERE h.conversation_id=?))` : ""}`
      )
      .bind(...(conversationId ? [conversationId] : []))
      .first<{ mode: SupportEmailMode }>();
    return row?.mode ?? "off";
  } catch (error) {
    // Code may precede the additive migration. Never hide connection/other SQL errors.
    if (/no such table: support_email_control/.test(String(error)))
      return "off";
    throw error;
  }
}

export async function finishSupportEmailEvaluation(
  database: D1Database,
  messageId: number,
  reason = "routing_complete"
) {
  await database
    .prepare(
      `UPDATE support_email_events SET state='ignored',outcome=?
    WHERE event_key=? AND state='evaluating'`
    )
    .bind(reason, `message:${messageId}`)
    .run();
}

/** Explicit button requests must be durable even for a pre-existing escalated
 * conversation entering the cohort before its next customer message. */
export async function requestSupportStaffEscalation(
  database: D1Database,
  conversationId: number,
  now = new Date()
) {
  const at = now.toISOString();
  await database.batch([
    database
      .prepare(
        `INSERT OR IGNORE INTO support_email_sessions(conversation_id,last_activity_at,escalation_version)
      VALUES(?,?,1)`
      )
      .bind(conversationId, at),
    database
      .prepare(
        `UPDATE support_email_sessions SET
      generation=generation+CASE WHEN closed=1 OR ROUND((julianday(?)-julianday(last_activity_at))*86400000)>=1800000 THEN 1 ELSE 0 END,
      escalation_version=CASE WHEN closed=1 OR ROUND((julianday(?)-julianday(last_activity_at))*86400000)>=1800000 THEN escalation_version+1 ELSE max(escalation_version,1) END,
      closed=0,last_activity_at=? WHERE conversation_id=?`
      )
      .bind(at, at, at, conversationId),
    database
      .prepare(
        "UPDATE supportConversations SET needsHuman=1,needsHumanAt=?,updatedAt=? WHERE id=?"
      )
      .bind(at, at, conversationId),
    database
      .prepare(
        `INSERT OR IGNORE INTO support_email_events(event_key,conversation_id,generation,escalation_version,event_type,state,due_at,created_at)
      SELECT 'escalation:'||conversation_id||':'||escalation_version,conversation_id,generation,escalation_version,'human_escalation','evaluating',?,?
      FROM support_email_sessions WHERE conversation_id=?`
      )
      .bind(iso(now.getTime() + 120_000), at, conversationId),
  ]);
}

/** One batch commits the unique alert reservation and completion of its source intent. */
export async function queueSupportStaffEmail(
  database: D1Database,
  input: {
    conversationId: number;
    eventType: "new_support_message" | "human_escalation";
    sourceMessageId?: number;
    eventKey?: string;
    to: string;
    recipients: SupportStaffRecipient[];
    subject: string;
    text: string;
    html: string;
    providerConfig?: string;
    now?: Date;
  }
): Promise<{ outcome: string; mode: SupportEmailMode; alertKey?: string }> {
  const mode = await supportEmailMode(database, input.conversationId);
  if (mode === "off") return { mode, outcome: "legacy" };
  const session = await database
    .prepare(`SELECT * FROM support_email_sessions WHERE conversation_id=?`)
    .bind(input.conversationId)
    .first<{
      generation: number;
      escalation_version: number;
      closed: number;
    }>();
  if (!session)
    throw new Error("Support notification has no durable activity intent");
  const key =
    input.eventKey ??
    (input.eventType === "human_escalation"
      ? `escalation:${input.conversationId}:${session.escalation_version}`
      : `message:${input.sourceMessageId}`);
  const event = await database
    .prepare(
      `SELECT * FROM support_email_events WHERE event_key=? AND conversation_id=?`
    )
    .bind(key, input.conversationId)
    .first<Event>();
  if (!event) throw new Error("Support notification source intent is missing");
  if (event.state !== "evaluating")
    return { mode, outcome: "already_evaluated" };
  if (event.generation !== session.generation || session.closed) {
    await database
      .prepare(
        `UPDATE support_email_events SET state='ignored',outcome='stale_session' WHERE event_key=? AND state='evaluating'`
      )
      .bind(key)
      .run();
    return { mode, outcome: "stale_session" };
  }
  const to = normalizeEmailAddress(input.to);
  if (!isLikelyValidEmail(to))
    throw new Error("Invalid staff support primary mailbox");
  const recipients = [
    ...new Map(
      input.recipients
        .map(r => ({ ...r, email: normalizeEmailAddress(r.email) }))
        .filter(r => r.email !== to && isLikelyValidEmail(r.email))
        .map(r => [r.email, r])
    ).values(),
  ];
  const now = (input.now ?? new Date()).toISOString();
  const stored =
    mode === "shadow"
      ? { subject: "", text: "", html: "", to: "", config: "" }
      : {
          subject: input.subject,
          text: input.text,
          html: input.html,
          to,
          config: input.providerConfig ?? "",
        };
  const namespace = mode === "shadow" ? "shadow" : "support";
  const ordinaryKey = `${namespace}:${input.conversationId}:${event.generation}:ordinary`;
  const escalation = event.event_type === "human_escalation";
  const alternativeKey =
    mode === "rollback"
      ? `${namespace}:event:${event.event_key}`
      : event.event_type === "support_unanswered"
        ? `${namespace}:${input.conversationId}:${event.generation}:overdue`
        : escalation
          ? `${namespace}:${input.conversationId}:${event.generation}:escalation:${event.escalation_version}`
          : ordinaryKey;
  const state = mode === "shadow" ? "shadow" : "pending";
  const liveSession = `EXISTS(SELECT 1 FROM support_email_sessions s WHERE s.conversation_id=? AND s.generation=? AND s.closed=0)`;
  const reservation = crypto.randomUUID();
  // Choose the alert inside the same transaction as its reservation. A worker may
  // have claimed the ordinary alert since the caller read the session.
  const statements = [
    database
      .prepare(
        `UPDATE support_email_events SET dispatch_alert_key=CASE
    WHEN ?=1 AND (NOT EXISTS(SELECT 1 FROM support_email_dispatches WHERE alert_key=?)
      OR NOT EXISTS(SELECT 1 FROM support_email_dispatches WHERE alert_key=? AND (attempts>0 OR state NOT IN ('pending','shadow'))))
    THEN ? ELSE ? END WHERE event_key=? AND state='evaluating' AND ${liveSession}`
      )
      .bind(
        Number(escalation && mode !== "rollback"),
        ordinaryKey,
        ordinaryKey,
        ordinaryKey,
        alternativeKey,
        key,
        input.conversationId,
        event.generation
      ),
    database
      .prepare(
        `INSERT OR IGNORE INTO support_email_alerts(alert_key,reservation_token)
      SELECT dispatch_alert_key,? FROM support_email_events WHERE event_key=? AND state='evaluating' AND dispatch_alert_key IS NOT NULL`
      )
      .bind(reservation, key),
  ];
  if (escalation && mode !== "rollback") {
    statements.push(
      database
        .prepare(
          `UPDATE support_email_dispatches SET event_type='human_escalation',subject=?,body_text=?,body_html=?
      WHERE alert_key=? AND state IN ('pending','shadow') AND EXISTS(
        SELECT 1 FROM support_email_events e WHERE e.event_key=? AND e.state='evaluating' AND e.dispatch_alert_key=?)`
        )
        .bind(
          stored.subject,
          stored.text,
          stored.html,
          ordinaryKey,
          key,
          ordinaryKey
        )
    );
  }
  // Empty BCC is intentional: the existing staff sender still alerts the company To mailbox.
  const chunks = recipients.length
    ? Array.from({ length: Math.ceil(recipients.length / 50) }, (_, n) =>
        recipients.slice(n * 50, n * 50 + 50)
      )
    : [[]];
  for (const [index, chunk] of chunks.entries()) {
    statements.push(
      database
        .prepare(
          `INSERT OR IGNORE INTO support_email_dispatches
      (id,alert_key,conversation_id,generation,event_type,covered_client_id,human_id_at_queue,to_email,recipients_json,
       subject,body_text,body_html,provider_config,provider_idempotency,recipient_count,state,next_attempt_at,provider_client_reference,created_at)
      SELECT e.dispatch_alert_key||':'||?,e.dispatch_alert_key,?,?, ?,s.latest_client_id,s.latest_human_id,?,?, ?,?,?,?,
        (SELECT provider_verified FROM support_email_control WHERE id=1),?, ?,?,?,?
      FROM support_email_sessions s JOIN support_email_events e ON e.event_key=?
      JOIN support_email_alerts a ON a.alert_key=e.dispatch_alert_key AND a.reservation_token=?
      WHERE s.conversation_id=? AND s.generation=? AND s.closed=0 AND e.state='evaluating'`
        )
        .bind(
          index,
          input.conversationId,
          event.generation,
          event.event_type,
          stored.to,
          JSON.stringify(mode === "shadow" ? [] : chunk),
          stored.subject,
          stored.text,
          stored.html,
          stored.config,
          chunk.length + 1,
          state,
          now,
          `support:${crypto.randomUUID()}`,
          now,
          key,
          reservation,
          input.conversationId,
          event.generation
        )
    );
  }
  statements.push(
    database
      .prepare(
        `UPDATE support_email_events SET state='handled',outcome=CASE
    WHEN ?='shadow' THEN 'shadow_candidate'
    WHEN EXISTS(SELECT 1 FROM support_email_alerts a WHERE a.alert_key=dispatch_alert_key AND a.reservation_token=?) THEN 'queued'
    WHEN event_type='human_escalation' AND dispatch_alert_key=? THEN 'promoted_pending'
    ELSE 'coalesced_session' END WHERE event_key=?
    AND state='evaluating' AND ${liveSession} AND EXISTS(SELECT 1 FROM support_email_dispatches WHERE alert_key=support_email_events.dispatch_alert_key)`
      )
      .bind(
        mode,
        reservation,
        ordinaryKey,
        key,
        input.conversationId,
        event.generation
      )
  );
  await database.batch(statements);
  const resolved = await database
    .prepare(
      "SELECT outcome,dispatch_alert_key FROM support_email_events WHERE event_key=?"
    )
    .bind(key)
    .first<{ outcome: string; dispatch_alert_key: string }>();
  return {
    mode,
    outcome: resolved?.outcome ?? "pending_recovery",
    alertKey: resolved?.dispatch_alert_key,
  };
}

export async function recoverSupportStaffEvents(
  database: D1Database,
  notify: (event: Event) => Promise<void>,
  now = new Date(),
  limit = 2
) {
  const mode = await supportEmailMode(database);
  if (mode !== "enforce" && mode !== "rollback") return;
  const due = await database
    .prepare(
      `SELECT e.* FROM support_email_events e WHERE e.state='evaluating' AND e.due_at<=?
    ORDER BY e.due_at,e.event_key LIMIT ?`
    )
    .bind(now.toISOString(), Math.min(5, Math.max(0, limit)))
    .all<Event>();
  for (const event of due.results) {
    const stale = await database
      .prepare(
        `SELECT c.status,c.needsHuman,s.generation,
      EXISTS(SELECT 1 FROM supportMessages m WHERE m.conversationId=c.id AND m.senderType IN ('support','admin')
        AND (m.id>COALESCE(?,9223372036854775807) OR (? IS NULL AND m.createdAt>=?)) AND m.deletedAt IS NULL) AS human_replied,
      EXISTS(SELECT 1 FROM supportMessages m WHERE m.id=? AND m.deletedAt IS NOT NULL) AS deleted
      FROM supportConversations c JOIN support_email_sessions s ON s.conversation_id=c.id WHERE c.id=?`
      )
      .bind(
        event.source_message_id,
        event.source_message_id,
        event.created_at,
        event.source_message_id,
        event.conversation_id
      )
      .first<{
        status: string;
        needsHuman: number;
        generation: number;
        human_replied: number;
        deleted: number;
      }>();
    if (
      !stale ||
      stale.status === "closed" ||
      stale.generation !== event.generation ||
      stale.human_replied ||
      stale.deleted ||
      (event.event_type === "human_escalation" && !stale.needsHuman)
    ) {
      await database
        .prepare(
          `UPDATE support_email_events SET state='ignored',outcome='recovery_no_longer_actionable' WHERE event_key=? AND state='evaluating'`
        )
        .bind(event.event_key)
        .run();
    } else await notify(event);
  }
}

/** One overdue event per session. Activity arriving later cannot create another. */
export async function materializeSupportOverdue(
  database: D1Database,
  now = new Date()
) {
  const candidates = await database
    .prepare(
      `SELECT conversation_id FROM support_email_sessions
    WHERE overdue_at IS NOT NULL AND overdue_at<=? ORDER BY overdue_at,conversation_id LIMIT 2`
    )
    .bind(now.toISOString())
    .all<{ conversation_id: number }>();
  for (const { conversation_id: id } of candidates.results) {
    await database.batch([
      database
        .prepare(
          `INSERT OR IGNORE INTO support_email_events(event_key,conversation_id,generation,event_type,state,due_at,created_at)
        SELECT 'overdue:'||s.conversation_id||':'||s.generation,s.conversation_id,s.generation,'support_unanswered','evaluating',?,?
        FROM support_email_sessions s JOIN supportConversations c ON c.id=s.conversation_id
        WHERE s.conversation_id=? AND s.closed=0 AND c.status='open' AND s.generation=s.overdue_generation
        AND EXISTS(SELECT 1 FROM support_email_dispatches d WHERE d.alert_key='support:'||s.conversation_id||':'||s.generation||':ordinary'
          AND d.state='accepted' AND s.latest_client_id>d.covered_client_id AND s.latest_human_id<=d.human_id_at_queue)
        AND EXISTS(SELECT 1 FROM supportMessages m WHERE m.conversationId=s.conversation_id AND m.senderType='client' AND m.isRead=0 AND m.deletedAt IS NULL)`
        )
        .bind(now.toISOString(), now.toISOString(), id),
      database
        .prepare(
          `UPDATE support_email_sessions SET overdue_at=NULL WHERE conversation_id=? AND overdue_at<=?`
        )
        .bind(id, now.toISOString()),
    ]);
  }
}

/** Two bounded index probes rather than sorting every overdue row across states. */
export function supportStaffClaimSql(targeted = false) {
  const candidate = (
    state: string
  ) => `SELECT id,next_attempt_at FROM (SELECT id,next_attempt_at FROM support_email_dispatches
    WHERE state='${state}' AND next_attempt_at<=? ${targeted ? "AND alert_key=?" : ""}
    ORDER BY next_attempt_at,id LIMIT 1)`;
  return `UPDATE support_email_dispatches SET state='sending',lease_token=?,next_attempt_at=?
    WHERE id=(SELECT id FROM (${candidate("pending")} UNION ALL ${candidate("sending")})
      ORDER BY next_attempt_at,id LIMIT 1) RETURNING *`;
}

export async function drainSupportStaffEmails(
  database: D1Database,
  dependencies: {
    validate: (
      row: SupportDispatch,
      recipients: SupportStaffRecipient[]
    ) => Promise<SupportStaffRecipient[] | null | "configuration_changed">;
    send: (
      row: SupportDispatch,
      recipients: SupportStaffRecipient[]
    ) => Promise<{ requestId: string | null }>;
  },
  options: { limit?: number; now?: Date; alertKey?: string } = {}
) {
  const mode = await supportEmailMode(database);
  if (mode !== "enforce" && mode !== "rollback")
    return { attempted: 0, accepted: 0, review: 0 };
  const providerVerified = await database
    .prepare("SELECT provider_verified FROM support_email_control WHERE id=1")
    .first<number>("provider_verified");
  const result = { attempted: 0, accepted: 0, review: 0 };
  for (let n = 0; n < Math.min(2, Math.max(0, options.limit ?? 1)); n++) {
    const now = options.now ?? new Date();
    const token = crypto.randomUUID();
    const probe = [
      now.toISOString(),
      ...(options.alertKey ? [options.alertKey] : []),
    ];
    const row = await database
      .prepare(supportStaffClaimSql(!!options.alertKey))
      .bind(token, iso(now.getTime() + 120_000), ...probe, ...probe)
      .first<SupportDispatch>();
    if (!row) break;
    const finish = async (state: string, reason: string) =>
      database
        .prepare(
          `UPDATE support_email_dispatches SET state=?,reason=?,lease_token=NULL
      WHERE id=? AND lease_token=? AND state='sending'`
        )
        .bind(state, reason, row.id, token)
        .run();
    // Application-only mode can send a newly reserved event once. A persisted
    // attempt marker means a crashed/uncertain request may already have left us;
    // local uniqueness alone cannot make a second external submission safe.
    if (row.provider_idempotency && !providerVerified) {
      await finish("review", "provider_deduplication_not_verified");
      result.review++;
      continue;
    }
    if (row.first_attempt_at && !row.provider_idempotency) {
      await finish("review", "acceptance_unknown_no_automatic_retry");
      result.review++;
      continue;
    }
    if (
      row.first_attempt_at &&
      now.getTime() - Date.parse(row.first_attempt_at) >= 23 * 3600_000
    ) {
      await finish("review", "acceptance_window_expired");
      result.review++;
      continue;
    }
    const session = await database
      .prepare(
        `SELECT s.generation,s.closed,s.latest_human_id,s.latest_client_id,c.status,
      EXISTS(SELECT 1 FROM support_email_events e JOIN supportMessages m ON m.id=e.source_message_id
        WHERE e.conversation_id=s.conversation_id AND e.generation=s.generation AND e.dispatch_alert_key=? AND m.deletedAt IS NULL) AS live_source
      FROM support_email_sessions s
      JOIN supportConversations c ON c.id=s.conversation_id WHERE s.conversation_id=?`
      )
      .bind(row.alert_key, row.conversation_id)
      .first<{
        generation: number;
        closed: number;
        status: string;
        latest_human_id: number;
        latest_client_id: number;
        live_source: number;
      }>();
    if (
      !session ||
      session.closed ||
      session.status === "closed" ||
      session.generation !== row.generation
    ) {
      await finish(
        row.first_attempt_at ? "review" : "skipped",
        row.first_attempt_at ? "uncertain_stale_session" : "stale_session"
      );
      continue;
    }
    if (
      !row.first_attempt_at &&
      row.event_type === "new_support_message" &&
      (!session.live_source ||
        (session.latest_human_id > row.human_id_at_queue &&
          session.latest_human_id >= session.latest_client_id))
    ) {
      await finish("skipped", "conversation_already_handled");
      continue;
    }
    const frozen = JSON.parse(row.recipients_json) as SupportStaffRecipient[];
    const allowed = await dependencies.validate(row, frozen);
    if (allowed === "configuration_changed") {
      await finish("review", "provider_configuration_changed");
      result.review++;
      continue;
    }
    if (allowed === null) {
      await finish(
        row.first_attempt_at ? "review" : "skipped",
        "preferences_or_access_changed"
      );
      continue;
    }
    if (
      row.first_attempt_at &&
      JSON.stringify(allowed) !== row.recipients_json
    ) {
      await finish("review", "uncertain_recipient_change");
      result.review++;
      continue;
    }
    const started = await database
      .prepare(
        `UPDATE support_email_dispatches SET recipients_json=?,recipient_count=?,first_attempt_at=COALESCE(first_attempt_at,?),attempts=attempts+1
      WHERE id=? AND lease_token=? AND state='sending' RETURNING id`
      )
      .bind(
        JSON.stringify(allowed),
        allowed.length + 1,
        now.toISOString(),
        row.id,
        token
      )
      .first();
    if (!started) continue;
    result.attempted++;
    let response: { requestId: string | null };
    try {
      response = await dependencies.send(row, allowed);
    } catch (error) {
      const category = (error as { category?: string })?.category;
      const duplicate =
        (error as { duplicateSubmission?: boolean })?.duplicateSubmission ===
        true;
      const throttled =
        (error as { retryableRejected?: boolean })?.retryableRejected === true;
      const unknown =
        duplicate || !["4xx", "config"].includes(category ?? "unknown");
      const review =
        duplicate ||
        row.attempts >= 3 ||
        category === "config" ||
        (!row.provider_idempotency && (unknown || throttled));
      await database
        .prepare(
          `UPDATE support_email_dispatches SET state=?,reason=?,next_attempt_at=?,lease_token=NULL
        WHERE id=? AND lease_token=? AND state='sending'`
        )
        .bind(
          review ? "review" : unknown || throttled ? "pending" : "failed",
          !row.provider_idempotency && (unknown || throttled)
            ? "acceptance_unknown_no_automatic_retry"
            : duplicate
              ? "previous_submission_needs_reconciliation"
              : throttled
                ? "provider_throttled"
                : unknown
                  ? "acceptance_unknown"
                  : "provider_rejected",
          iso(now.getTime() + Math.min(900_000, 60_000 * 3 ** row.attempts)),
          row.id,
          token
        )
        .run();
      if (review) result.review++;
      continue;
    }
    // Outside the provider catch: persistence failures must not become fresh sends.
    await database.batch([
      database
        .prepare(
          `UPDATE support_email_dispatches SET state='accepted',provider_request_id=?,accepted_at=?,reason=NULL,lease_token=NULL
        WHERE id=? AND lease_token=? AND state='sending'`
        )
        .bind(response.requestId, now.toISOString(), row.id, token),
      database
        .prepare(
          `UPDATE support_email_sessions SET overdue_at=?,overdue_generation=?
        WHERE conversation_id=? AND generation=? AND latest_human_id<=? AND overdue_generation IS NOT ?
        AND EXISTS(SELECT 1 FROM support_email_dispatches d WHERE d.id=? AND d.state='accepted' AND d.alert_key=?)`
        )
        .bind(
          iso(now.getTime() + 1800_000),
          row.generation,
          row.conversation_id,
          row.generation,
          row.human_id_at_queue,
          row.generation,
          row.id,
          `support:${row.conversation_id}:${row.generation}:ordinary`
        ),
    ]);
    result.accepted++;
  }
  return result;
}

/** Called only after the existing authenticated webhook boundary. A callback proves
 * provider processing of the immutable request, not delivery of every BCC recipient. */
export async function reconcileSupportStaffWebhook(
  database: D1Database,
  reference: string,
  requestId: string,
  receivedAt: string
) {
  return database.batch([
    database
      .prepare(
        `UPDATE support_email_dispatches SET state='accepted',provider_request_id=COALESCE(provider_request_id,?),
      accepted_at=COALESCE(accepted_at,?),reason=NULL,lease_token=NULL
      WHERE provider_client_reference=? AND first_attempt_at IS NOT NULL AND state IN ('pending','sending','review')`
      )
      .bind(requestId, receivedAt, reference),
    database
      .prepare(
        `UPDATE support_email_sessions SET overdue_generation=generation,overdue_at=(
        SELECT strftime('%Y-%m-%dT%H:%M:%fZ',d.first_attempt_at,'+30 minutes') FROM support_email_dispatches d WHERE d.provider_client_reference=?)
      WHERE closed=0 AND overdue_generation IS NOT generation AND EXISTS(
        SELECT 1 FROM support_email_dispatches d WHERE d.provider_client_reference=? AND d.state='accepted'
        AND d.alert_key='support:'||support_email_sessions.conversation_id||':'||generation||':ordinary'
        AND d.conversation_id=support_email_sessions.conversation_id AND d.generation=support_email_sessions.generation
        AND d.human_id_at_queue>=support_email_sessions.latest_human_id)`
      )
      .bind(reference, reference),
  ]);
}
