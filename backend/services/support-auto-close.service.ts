import type { D1Database } from "@cloudflare/workers-types";

export const SUPPORT_AUTO_CLOSE_LIMIT = 200;
const GROUP_SIZE = 25;

/** Bounded transactional batches: a message can never survive a failed closure. */
export async function closeStaleSupportConversations(
  database: D1Database,
  days = 3,
  now = new Date()
): Promise<number> {
  if (
    !Number.isInteger(days) ||
    days < 1 ||
    days > 365 ||
    !Number.isFinite(now.getTime())
  ) {
    throw new Error("Invalid support inactivity window");
  }
  const timestamp = now.toISOString();
  const cutoff = new Date(now.getTime() - days * 86_400_000).toISOString();
  const candidates = await database
    .prepare(
      `SELECT c.id, c.updatedAt, c.aiStateVersion,
    COALESCE((SELECT MAX(m.id) FROM supportMessages m WHERE m.conversationId=c.id),0) AS lastMessageId
    FROM supportConversations c WHERE c.status='open' AND c.updatedAt < ?
      AND julianday(c.updatedAt) < julianday(?)
    ORDER BY c.updatedAt, c.id LIMIT ?`
    )
    .bind(cutoff, cutoff, SUPPORT_AUTO_CLOSE_LIMIT)
    .all<{
      id: number;
      updatedAt: string;
      aiStateVersion: number;
      lastMessageId: number;
    }>();
  const content = `تم إغلاق هذه المحادثة تلقائيًا لعدم وجود نشاط خلال ${days} أيام. يمكنك إعادة فتحها في أي وقت.\n\nThis conversation was automatically closed due to ${days} days of inactivity. You can reopen it anytime.`;
  let closed = 0;
  for (
    let offset = 0;
    offset < candidates.results.length;
    offset += GROUP_SIZE
  ) {
    const statements = candidates.results
      .slice(offset, offset + GROUP_SIZE)
      .flatMap(candidate => [
        database
          .prepare(
            `UPDATE supportConversations SET status='closed', closedAt=?, updatedAt=?
        WHERE id=? AND status='open' AND updatedAt=? AND aiStateVersion=?
          AND NOT EXISTS(SELECT 1 FROM supportMessages WHERE conversationId=? AND id>?)
        RETURNING id`
          )
          .bind(
            timestamp,
            timestamp,
            candidate.id,
            candidate.updatedAt,
            candidate.aiStateVersion,
            candidate.id,
            candidate.lastMessageId
          ),
        // Migration 145 advances the version on closure. Both statements run in one transaction.
        database
          .prepare(
            `INSERT INTO supportMessages(conversationId,senderId,senderType,content,createdAt)
        SELECT id,0,'bot',?,? FROM supportConversations
        WHERE changes()=1 AND id=? AND status='closed' AND closedAt=? AND updatedAt=? AND aiStateVersion=?
          AND NOT EXISTS(SELECT 1 FROM supportMessages WHERE conversationId=? AND senderType='bot' AND content=? AND createdAt=?)`
          )
          .bind(
            content,
            timestamp,
            candidate.id,
            timestamp,
            timestamp,
            candidate.aiStateVersion + 1,
            candidate.id,
            content,
            timestamp
          ),
      ]);
    const results = await database.batch<{ id: number }>(statements);
    closed += results
      .filter((_, index) => index % 2 === 0)
      .reduce((count, result) => count + result.results.length, 0);
  }
  return closed;
}
