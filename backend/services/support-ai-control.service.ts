import type { D1Database } from '@cloudflare/workers-types';

export type SupportAiControlAction = 'enable' | 'pause' | 'schedule' | 'cancel' | 'resolve';
export type SupportAiControlInput = {
  conversationId: number;
  expectedVersion: number;
  action: SupportAiControlAction;
  minutes?: 30 | 60;
  reviewed?: boolean;
  actorType: 'admin' | 'support' | 'student';
  actorId: number;
};

/** One conditional statement: a stale page cannot release a newer takeover. */
export async function changeSupportAiControl(database: D1Database, input: SupportAiControlInput, now = new Date()) {
  if (input.actorType === 'student' && input.action !== 'enable') throw new Error('Student action is not allowed');
  if (input.action === 'schedule' && (!input.reviewed || ![30, 60].includes(input.minutes ?? 0))) {
    throw new Error('Human review and a valid return duration are required');
  }
  const enabled = input.action === 'enable' || input.action === 'resolve';
  const resumeAt = input.action === 'schedule' ? new Date(now.getTime() + input.minutes! * 60_000).toISOString() : null;
  const reason = enabled ? null : input.action === 'schedule' ? 'staff_reviewed' : 'staff_hold';
  const result = await database.prepare(`UPDATE supportConversations SET
    needsHuman = ?, needsHumanAt = ?, aiResumeAt = ?, aiHoldReason = ?,
    aiStateVersion = aiStateVersion + 1, aiChangedByType = ?, aiChangedById = ?, aiChangedAt = ?,
    status = ?, closedAt = ?, updatedAt = ?
    WHERE id = ? AND aiStateVersion = ? AND status = 'open'
      AND (? <> 'student' OR userId = ?)
    RETURNING id, aiStateVersion`)
    .bind(enabled ? 0 : 1, enabled ? null : now.toISOString(), resumeAt, reason,
      input.actorType, input.actorId, now.toISOString(), input.action === 'resolve' ? 'closed' : 'open',
      input.action === 'resolve' ? now.toISOString() : null, now.toISOString(),
      input.conversationId, input.expectedVersion, input.actorType, input.actorId)
    .first<{ id: number; aiStateVersion: number }>();
  return result;
}

/** Lazy expiry at the send boundary, never a cron or unsolicited model request. */
export async function resumeDueSupportAi(database: D1Database, input: {
  conversationId: number; userId: number; expectedVersion: number;
}, now = new Date()) {
  return database.prepare(`UPDATE supportConversations SET
    needsHuman = 0, needsHumanAt = NULL, aiResumeAt = NULL, aiHoldReason = NULL,
    aiStateVersion = aiStateVersion + 1, aiChangedByType = 'timer', aiChangedById = NULL,
    aiChangedAt = ?, updatedAt = ?
    WHERE id = ? AND userId = ? AND status = 'open' AND needsHuman = 1
      AND aiStateVersion = ? AND aiHoldReason = 'staff_reviewed'
      AND julianday(aiResumeAt) <= julianday(?)
    RETURNING id`)
    .bind(now.toISOString(), now.toISOString(), input.conversationId, input.userId, input.expectedVersion, now.toISOString())
    .first<{ id: number }>();
}
