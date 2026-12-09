import type { D1Database } from "@cloudflare/workers-types";
import {
  LEXAI_POLICY_VERSION,
  parseStoredLexaiResult,
  type LexaiFlow,
  type LexaiResult,
} from "../../shared/lexai";

export type LexaiRequestRow = {
  user_id: number;
  request_key: string;
  request_hash: string;
  session_key: string;
  subscription_id: number;
  flow: LexaiFlow;
  parent_request_key: string | null;
  claim_token: string;
  state:
    | "claimed"
    | "provider_pending"
    | "committing"
    | "completed"
    | "failed"
    | "unknown"
    | "cleared";
  user_message_id: number | null;
  assistant_message_id: number | null;
  provider_request_id: string | null;
  error_code: string | null;
  created_at: string;
  completed_at: string | null;
  content: string | null;
  analysisResult: string | null;
};
export class LexaiRequestError extends Error {
  constructor(
    public readonly code:
      | "conflict"
      | "pending"
      | "failed"
      | "unknown"
      | "cleared"
      | "parent"
      | "unavailable"
      | "access",
    public readonly detail?: string
  ) {
    super(code);
  }
}
export const LEXAI_REQUEST_LOOKUP_SQL = `SELECT r.*,m.content,m.analysisResult FROM lexai_analysis_requests r
 LEFT JOIN lexaiMessages m ON m.id=r.assistant_message_id AND m.userId=r.user_id
 WHERE r.user_id=? AND r.request_key=? LIMIT 1`;
export const LEXAI_RECENT_ATTEMPTS_SQL = `SELECT request_key,flow,state,error_code,created_at,completed_at FROM lexai_analysis_requests
 WHERE user_id=? ORDER BY created_at DESC,request_key DESC LIMIT 20`;
export async function recentLexaiAttempts(
  database: D1Database,
  userId: number
) {
  return (
    await database
      .prepare(LEXAI_RECENT_ATTEMPTS_SQL)
      .bind(userId)
      .all<{
        request_key: string;
        flow: string;
        state: string;
        error_code: string | null;
        created_at: string;
        completed_at: string | null;
      }>()
  ).results;
}
export async function readLexaiRequest(
  database: D1Database,
  userId: number,
  key: string
) {
  return database
    .prepare(LEXAI_REQUEST_LOOKUP_SQL)
    .bind(userId, key)
    .first<LexaiRequestRow>();
}
export function replayLexaiRequest(row: LexaiRequestRow) {
  if (row.state === "cleared") throw new LexaiRequestError("cleared");
  if (row.state === "unknown") throw new LexaiRequestError("unknown");
  if (row.state === "failed")
    throw new LexaiRequestError("failed", row.error_code ?? undefined);
  if (row.state !== "completed")
    throw new LexaiRequestError(
      Date.now() - Date.parse(row.created_at) > 120_000 ? "unknown" : "pending"
    );
  const result = parseStoredLexaiResult(row.analysisResult);
  if (!result || !row.content) throw new LexaiRequestError("unavailable");
  return {
    success: true as const,
    analysis: row.content,
    result,
    requestKey: row.request_key,
    sessionKey: row.session_key,
    messageId: row.assistant_message_id!,
  };
}
export type LexaiRequestIdentity = {
  userId: number;
  requestKey: string;
  requestHash: string;
  sessionKey: string;
  subscriptionId: number;
  flow: LexaiFlow;
  parentRequestKey: string | null;
};
export const LEXAI_REQUEST_CLAIM_SQL = `INSERT INTO lexai_analysis_requests
 (user_id,request_key,request_hash,session_key,subscription_id,flow,parent_request_key,claim_token,state,policy_version,created_at)
 VALUES(?,?,?,?,?,?,?,?,'claimed',?,?) ON CONFLICT(user_id,request_key) DO NOTHING RETURNING *`;
export async function claimLexaiRequest(
  database: D1Database,
  input: LexaiRequestIdentity,
  now = new Date().toISOString()
) {
  const token = crypto.randomUUID();
  const inserted = await database
    .prepare(LEXAI_REQUEST_CLAIM_SQL)
    .bind(
      input.userId,
      input.requestKey,
      input.requestHash,
      input.sessionKey,
      input.subscriptionId,
      input.flow,
      input.parentRequestKey,
      token,
      LEXAI_POLICY_VERSION,
      now
    )
    .first<LexaiRequestRow>();
  if (inserted) return { owned: true as const, row: inserted };
  const existing = await readLexaiRequest(
    database,
    input.userId,
    input.requestKey
  );
  if (!existing) throw new LexaiRequestError("unavailable");
  if (
    existing.request_hash !== input.requestHash ||
    existing.session_key !== input.sessionKey ||
    existing.flow !== input.flow
  )
    throw new LexaiRequestError("conflict");
  return { owned: false as const, row: existing };
}
export async function startLexaiProvider(
  database: D1Database,
  row: LexaiRequestRow
) {
  const updated = await database
    .prepare(
      `UPDATE lexai_analysis_requests SET state='provider_pending'
    WHERE user_id=? AND request_key=? AND claim_token=? AND state='claimed'`
    )
    .bind(row.user_id, row.request_key, row.claim_token)
    .run();
  if (updated.meta.changes !== 1) throw new LexaiRequestError("cleared");
}
export async function failLexaiRequest(
  database: D1Database,
  row: LexaiRequestRow,
  errorCode: string,
  uncertain: boolean
) {
  await database
    .prepare(
      `UPDATE lexai_analysis_requests SET state=?,error_code=?,completed_at=?
    WHERE user_id=? AND request_key=? AND claim_token=? AND state IN ('claimed','provider_pending')`
    )
    .bind(
      uncertain ? "unknown" : "failed",
      errorCode,
      new Date().toISOString(),
      row.user_id,
      row.request_key,
      row.claim_token
    )
    .run();
}
const owned = `SELECT 1 FROM lexai_analysis_requests WHERE user_id=? AND request_key=? AND claim_token=? AND state='committing'`;
const messageIdSql = `SELECT id FROM lexaiMessages WHERE userId=? AND analysisRequestKey=? AND role=? LIMIT 1`;
export function lexaiCompletionStatements(
  database: D1Database,
  row: LexaiRequestRow,
  input: {
    text: string;
    result: LexaiResult;
    providerId: string;
    userContent: string;
    imageUrl?: string;
  },
  now: string
) {
  const params = [row.user_id, row.request_key, row.claim_token];
  // Single D1 batch: either both messages, one counter effect, the support-case
  // touch and final operation commit, or none. Identity is never retargetable.
  return [
    database
      .prepare(
        `UPDATE lexai_analysis_requests SET state='committing'
      WHERE user_id=? AND request_key=? AND claim_token=? AND state='provider_pending'
      AND EXISTS(SELECT 1 FROM lexaiSubscriptions s WHERE s.id=? AND s.userId=? AND s.isActive=1 AND s.isPaused=0 AND s.isPendingActivation=0 AND s.paymentStatus IN ('key','completed') AND julianday(s.endDate)>julianday(?))`
      )
      .bind(...params, row.subscription_id, row.user_id, now),
    database
      .prepare(
        `INSERT INTO lexaiMessages(userId,subscriptionId,role,content,imageUrl,analysisType,apiStatus,analysisRequestKey,createdAt)
      SELECT ?,?,'user',?,?,?,'success',?,? WHERE EXISTS(${owned})`
      )
      .bind(
        row.user_id,
        row.subscription_id,
        input.userContent,
        input.imageUrl ?? null,
        row.flow,
        row.request_key,
        now,
        ...params
      ),
    database
      .prepare(
        `INSERT INTO lexaiMessages(userId,subscriptionId,role,content,analysisType,apiStatus,apiRequestId,analysisRequestKey,analysisResult,createdAt)
      SELECT ?,?,'assistant',?,?,'success',?,?,?,? WHERE EXISTS(${owned})`
      )
      .bind(
        row.user_id,
        row.subscription_id,
        input.text,
        row.flow,
        input.providerId,
        row.request_key,
        JSON.stringify(input.result),
        now,
        ...params
      ),
    database
      .prepare(
        `UPDATE lexaiSubscriptions SET messagesUsed=messagesUsed+? WHERE id=? AND userId=? AND EXISTS(${owned})`
      )
      .bind(
        input.result.outcome === "needs_image" ||
          input.result.outcome === "policy_required"
          ? 0
          : 1,
        row.subscription_id,
        row.user_id,
        ...params
      ),
    database
      .prepare(
        `INSERT INTO lexai_support_cases(userId,status,priority,lastMessageAt,createdAt,updatedAt)
      SELECT ?,'open','normal',?,?,? WHERE EXISTS(${owned})
      ON CONFLICT(userId) DO UPDATE SET lastMessageAt=excluded.lastMessageAt,updatedAt=excluded.updatedAt`
      )
      .bind(row.user_id, now, now, now, ...params),
    database
      .prepare(
        `UPDATE lexai_analysis_requests SET state='completed',provider_request_id=?,completed_at=?,
      user_message_id=(${messageIdSql}),assistant_message_id=(${messageIdSql})
      WHERE user_id=? AND request_key=? AND claim_token=? AND state='committing'`
      )
      .bind(
        input.providerId,
        now,
        row.user_id,
        row.request_key,
        "user",
        row.user_id,
        row.request_key,
        "assistant",
        ...params
      ),
    database
      .prepare(LEXAI_REQUEST_LOOKUP_SQL)
      .bind(row.user_id, row.request_key),
  ];
}
export async function completeLexaiRequest(
  database: D1Database,
  row: LexaiRequestRow,
  input: Parameters<typeof lexaiCompletionStatements>[2]
) {
  const results = await database.batch(
    lexaiCompletionStatements(database, row, input, new Date().toISOString())
  );
  const completed = results.at(-1)?.results?.[0] as LexaiRequestRow | undefined;
  if (!completed) throw new LexaiRequestError("unavailable");
  if (results[0].meta.changes !== 1 && completed.state !== "completed")
    throw new LexaiRequestError(
      completed.state === "cleared" ? "cleared" : "access"
    );
  return replayLexaiRequest(completed);
}
export async function clearLexaiHistory(database: D1Database, userId: number) {
  // Cancels in-flight finalization too. A cached operation cannot resurrect a
  // conversation the student explicitly deleted.
  await database.batch([
    database
      .prepare(
        `UPDATE lexai_analysis_requests SET state='cleared',error_code=NULL WHERE user_id=? AND state<>'cleared'`
      )
      .bind(userId),
    database.prepare("DELETE FROM lexaiMessages WHERE userId=?").bind(userId),
  ]);
}
