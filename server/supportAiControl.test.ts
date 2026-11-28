import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalD1Database } from '../backend/_core/localD1';
import { changeSupportAiControl, resumeDueSupportAi } from '../backend/services/support-ai-control.service';
import { supportAiCountdown, supportAiMode } from '../shared/supportAiControl';
import { getDb, resumeSupportAiIfDue, setNeedsHuman } from '../backend/db';
import { requestSupportStaffEscalation } from '../backend/services/support-staff-email.service';

const directory = mkdtempSync(join(tmpdir(), 'support-ai-control-'));
let database: Awaited<ReturnType<typeof createLocalD1Database>>;
const now = new Date('2026-11-28T12:00:00.000Z');
const action = { conversationId: 10, expectedVersion: 0, actorType: 'support' as const, actorId: 456 };
const schedule = { ...action, action: 'schedule' as const, minutes: 30 as const, reviewed: true };
const due = { conversationId: 10, userId: 123, expectedVersion: 1 };

beforeAll(async () => {
  const imported = await import('better-sqlite3');
  const sqlite = new imported.default(join(directory, 'fixture.db'));
  sqlite.exec(`CREATE TABLE supportConversations (id INTEGER PRIMARY KEY,userId INTEGER,status TEXT,
    needsHuman INTEGER NOT NULL DEFAULT 0,needsHumanAt TEXT,updatedAt TEXT,closedAt TEXT,createdAt TEXT,assignedTo INTEGER);
    CREATE TABLE supportMessages(id INTEGER PRIMARY KEY,conversationId INTEGER,senderId INTEGER,senderType TEXT,createdAt TEXT);
    CREATE TABLE schema_migrations(id INTEGER PRIMARY KEY,migration_name TEXT UNIQUE,source TEXT,notes TEXT);
    INSERT INTO supportConversations(id,userId,status,needsHuman,needsHumanAt) VALUES(10,123,'open',1,'2026-01-01T00:00:00Z');`);
  sqlite.exec(readFileSync('database/migrations/145_support_ai_controls.sql', 'utf8'));
  expect(sqlite.prepare('SELECT needsHuman,aiResumeAt,aiStateVersion FROM supportConversations').get())
    .toEqual({ needsHuman: 1, aiResumeAt: null, aiStateVersion: 0 });
  expect(sqlite.prepare('SELECT count(*) AS count FROM support_ai_control_audit').get()).toEqual({ count: 0 });
  sqlite.close();
  database = await createLocalD1Database(join(directory, 'fixture.db'));
  await getDb({ DB: database });
});
beforeEach(async () => {
  await database.exec(`DELETE FROM supportMessages; DELETE FROM supportConversations; DELETE FROM support_ai_control_audit;
    INSERT INTO supportConversations(id,userId,status,needsHuman,needsHumanAt) VALUES(10,123,'open',1,'2026-01-01T00:00:00Z');`);
});
afterAll(() => { (database as any)?.close(); rmSync(directory, { recursive: true, force: true }); });
const row = () => database.prepare('SELECT * FROM supportConversations WHERE id=10').first<any>();

describe('versioned support AI control on SQLite/D1', () => {
  it('requires explicit review and accepts only bounded durations', async () => {
    await expect(changeSupportAiControl(database, { ...schedule, reviewed: false }, now)).rejects.toThrow('review');
    await expect(changeSupportAiControl(database, { ...schedule, minutes: 5 as any }, now)).rejects.toThrow('duration');
    expect((await row()).aiStateVersion).toBe(0);
  });
  it('stores a UTC deadline and atomically resumes only at its boundary', async () => {
    expect(await changeSupportAiControl(database, schedule, now)).toEqual({ id: 10, aiStateVersion: 1 });
    expect((await row()).aiResumeAt).toBe('2026-11-28T12:30:00.000Z');
    expect(await resumeDueSupportAi(database, due, new Date('2026-11-28T12:29:59.999Z'))).toBeNull();
    expect(await resumeDueSupportAi(database, due, new Date('2026-11-28T12:30:00.000Z'))).toEqual({ id: 10 });
    expect(await row()).toMatchObject({ needsHuman: 0, aiResumeAt: null, aiChangedByType: 'timer', aiStateVersion: 2 });
    expect(await resumeDueSupportAi(database, due, new Date('2026-11-28T12:31:00.000Z'))).toBeNull();
    const audit = await database.prepare('SELECT * FROM support_ai_control_audit ORDER BY version').all();
    expect(audit.results).toHaveLength(2);
    expect(audit.results[0]).toMatchObject({ actor_type: 'support', actor_id: 456, resume_at: '2026-11-28T12:30:00.000Z' });
    expect(Object.keys(audit.results[0])).not.toContain('content');
  });
  it('rejects stale staff pages after a new human takeover', async () => {
    await changeSupportAiControl(database, schedule, now);
    await database.exec("UPDATE supportConversations SET needsHuman=1,needsHumanAt='2026-11-28T12:10:00Z' WHERE id=10");
    expect(await changeSupportAiControl(database, { ...action, expectedVersion: 1, action: 'enable' }, now)).toBeNull();
    expect(await resumeDueSupportAi(database, due, new Date('2026-11-28T13:00:00Z'))).toBeNull();
    expect(await row()).toMatchObject({ needsHuman: 1, aiResumeAt: null, aiStateVersion: 2, aiHoldReason: 'human_review' });
  });
  it('invalidates a schedule even when a repeated human request has the same timestamp', async () => {
    await changeSupportAiControl(database, schedule, now);
    await database.exec('UPDATE supportConversations SET needsHuman=1 WHERE id=10');
    expect(await row()).toMatchObject({ needsHuman: 1, aiResumeAt: null, aiStateVersion: 2 });
  });
  it('cancels and extends deadlines without generating any message', async () => {
    await changeSupportAiControl(database, schedule, now);
    await changeSupportAiControl(database, { ...schedule, expectedVersion: 1, minutes: 60 }, new Date('2026-11-28T12:10:00Z'));
    expect((await row()).aiResumeAt).toBe('2026-11-28T13:10:00.000Z');
    await changeSupportAiControl(database, { ...action, expectedVersion: 2, action: 'cancel' }, now);
    expect(await row()).toMatchObject({ needsHuman: 1, aiResumeAt: null, aiHoldReason: 'staff_hold' });
  });
  it('keeps ordinary closure and reopen under human control', async () => {
    await changeSupportAiControl(database, schedule, now);
    await database.exec("UPDATE supportConversations SET status='closed' WHERE id=10");
    expect(await row()).toMatchObject({ needsHuman: 1, aiResumeAt: null, aiStateVersion: 2 });
    expect(await changeSupportAiControl(database, { ...action, expectedVersion: 2, action: 'enable' }, now)).toBeNull();
    await database.exec("UPDATE supportConversations SET status='open' WHERE id=10");
    expect(await resumeDueSupportAi(database, due, new Date('2026-11-28T13:00:00Z'))).toBeNull();
    expect((await row()).needsHuman).toBe(1);
  });
  it('resolves and enables AI together while preserving the conversation', async () => {
    await changeSupportAiControl(database, { ...action, action: 'resolve' }, now);
    expect(await row()).toMatchObject({ needsHuman: 0, aiResumeAt: null, status: 'closed', closedAt: now.toISOString(), aiStateVersion: 1 });
    await database.exec("UPDATE supportConversations SET status='open',closedAt=NULL WHERE id=10");
    expect((await row()).needsHuman).toBe(0);
  });
  it('limits a student to enabling their own conversation', async () => {
    expect(await changeSupportAiControl(database, { ...action, actorType: 'student', actorId: 999, action: 'enable' }, now)).toBeNull();
    await expect(changeSupportAiControl(database, { ...schedule, actorType: 'student', actorId: 123 }, now)).rejects.toThrow('not allowed');
    expect(await changeSupportAiControl(database, { ...action, actorType: 'student', actorId: 123, action: 'enable' }, now)).toBeTruthy();
  });
  it('allows only one concurrent versioned action to win', async () => {
    const results = await Promise.all([
      changeSupportAiControl(database, { ...action, action: 'enable' }, now),
      changeSupportAiControl(database, schedule, now),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect((await row()).aiStateVersion).toBe(1);
  });
  it('cannot expire another user or an unreviewed sensitive hold', async () => {
    await changeSupportAiControl(database, schedule, now);
    expect(await resumeDueSupportAi(database, { ...due, userId: 999 }, new Date('2026-11-28T13:00:00Z'))).toBeNull();
    await database.exec("UPDATE supportConversations SET needsHuman=1 WHERE id=10");
    expect(await resumeDueSupportAi(database, { ...due, expectedVersion: 2 }, new Date('2026-11-28T13:00:00Z'))).toBeNull();
  });
  it('uses the winning database state at the real send-boundary helper', async () => {
    await changeSupportAiControl(database, schedule, new Date(Date.now() - 31 * 60_000));
    const stored = await row();
    const resumed = await resumeSupportAiIfDue({ ...stored, needsHuman: true });
    expect(resumed).toMatchObject({ needsHuman: false, aiStateVersion: 2, aiResumeAt: null });
    expect(await resumeSupportAiIfDue(resumed)).toBe(resumed);
  });
  it('preserves the staff actor and cancels the timer through the actual takeover helper', async () => {
    await changeSupportAiControl(database, schedule, now);
    await setNeedsHuman(10, true, false, 'staff_reply', { type: 'support', id: 456 });
    expect(await row()).toMatchObject({ needsHuman: 1, aiResumeAt: null, aiHoldReason: 'staff_reply', aiChangedById: 456, aiStateVersion: 2 });
    expect(await database.prepare('SELECT count(*) AS n FROM support_ai_control_audit').first('n')).toBe(2);
  });
  it('atomically pauses AI with a human message before concurrent expiry', async () => {
    await changeSupportAiControl(database, schedule, now);
    await database.exec("INSERT INTO supportMessages VALUES(99,10,456,'support','2026-11-28T12:05:00Z')");
    expect(await row()).toMatchObject({ needsHuman: 1, aiResumeAt: null, aiHoldReason: 'staff_reply', aiStateVersion: 2, aiChangedById: 456 });
    expect(await resumeDueSupportAi(database, due, new Date('2026-11-28T13:00:00Z'))).toBeNull();
    expect(await database.prepare('SELECT count(*) n FROM support_ai_control_audit').first('n')).toBe(2);
  });
  it('keeps the existing email-session triggers compatible with reviewed return and repeated human requests', async () => {
    await database.exec(`CREATE TABLE IF NOT EXISTS supportMessages(id INTEGER PRIMARY KEY,conversationId INTEGER,senderId INTEGER,senderType TEXT,createdAt TEXT);
      ${readFileSync('database/migrations/144_support_staff_email_sessions.sql', 'utf8')}
      UPDATE support_email_control SET mode='enforce',all_conversations=1 WHERE id=1;`);
    await changeSupportAiControl(database, schedule, now);
    expect(await database.prepare('SELECT count(*) n FROM support_email_events').first('n')).toBe(0);
    await requestSupportStaffEscalation(database, 10, new Date('2026-11-28T12:10:00Z'));
    const count = await database.prepare('SELECT count(*) n FROM support_email_events').first('n');
    expect(count).toBe(1);
    expect(await row()).toMatchObject({ needsHuman: 1, aiResumeAt: null, aiStateVersion: 2 });
    await requestSupportStaffEscalation(database, 10, new Date('2026-11-28T12:11:00Z'));
    expect(await database.prepare('SELECT count(*) n FROM support_email_events').first('n')).toBe(count);
    await database.exec('DELETE FROM support_email_events; DELETE FROM support_email_sessions');
  });
});

describe('AI state and countdown display', () => {
  const conversation = { id: 10, status: 'open', needsHuman: true, aiHoldReason: 'staff_reviewed', aiResumeAt: '2026-11-28T12:30:00.000Z' };
  it('derives timer eligibility without a write or model request', () => {
    expect(supportAiMode(conversation, now.getTime())).toBe('scheduled');
    expect(supportAiMode(conversation, Date.parse(conversation.aiResumeAt))).toBe('enabled');
    expect(supportAiCountdown(conversation.aiResumeAt, now.getTime())).toBe('30:00');
    expect(supportAiCountdown(conversation.aiResumeAt, Date.parse(conversation.aiResumeAt) + 1)).toBe('00:00');
  });
  it('fails closed on invalid deadlines, legacy holds and closure', () => {
    expect(supportAiMode({ ...conversation, aiResumeAt: 'invalid' })).toBe('human');
    expect(supportAiMode({ ...conversation, aiHoldReason: null })).toBe('human');
    expect(supportAiMode({ ...conversation, status: 'closed' })).toBe('closed');
    expect(supportAiCountdown('invalid', now.getTime())).toBe('00:00');
  });
});
