-- Opt-in, additive staff support delivery. No historical message is replayed.
CREATE TABLE IF NOT EXISTS support_email_control (
  id INTEGER PRIMARY KEY CHECK(id=1),
  mode TEXT NOT NULL DEFAULT 'off' CHECK(mode IN ('off','shadow','enforce','rollback')),
  all_conversations INTEGER NOT NULL DEFAULT 0 CHECK(all_conversations IN (0,1)),
  provider_verified INTEGER NOT NULL DEFAULT 0 CHECK(provider_verified IN (0,1)),
  activated_at TEXT
);
INSERT OR IGNORE INTO support_email_control(id) VALUES(1);
CREATE TABLE IF NOT EXISTS support_email_cohort (
  conversation_id INTEGER PRIMARY KEY REFERENCES supportConversations(id)
);
CREATE TRIGGER IF NOT EXISTS trg_support_email_cohort_preserve
BEFORE DELETE ON support_email_cohort
WHEN EXISTS(SELECT 1 FROM support_email_control WHERE activated_at IS NOT NULL)
 AND EXISTS(SELECT 1 FROM support_email_sessions WHERE conversation_id=OLD.conversation_id)
BEGIN SELECT RAISE(ABORT,'Preserve tracked support conversations during rollback'); END;
CREATE TRIGGER IF NOT EXISTS trg_support_email_scope_preserve
BEFORE UPDATE OF all_conversations ON support_email_control
WHEN OLD.activated_at IS NOT NULL AND OLD.all_conversations=1 AND NEW.all_conversations=0
 AND EXISTS(SELECT 1 FROM support_email_sessions s WHERE NOT EXISTS(SELECT 1 FROM support_email_cohort h WHERE h.conversation_id=s.conversation_id))
BEGIN SELECT RAISE(ABORT,'Preserve tracked support conversations during rollback'); END;
CREATE TRIGGER IF NOT EXISTS trg_support_email_control_rollback
BEFORE UPDATE OF mode ON support_email_control
WHEN NEW.mode IN ('off','shadow') AND OLD.activated_at IS NOT NULL
BEGIN SELECT RAISE(ABORT,'Use compatible rollback mode after support email activation'); END;
CREATE TRIGGER IF NOT EXISTS trg_support_email_control_activate
AFTER UPDATE OF mode ON support_email_control
WHEN NEW.mode='enforce' AND NEW.activated_at IS NULL
BEGIN
 UPDATE support_email_control SET activated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=1;
 UPDATE support_email_events SET state='ignored',outcome='observation_cutover'
 WHERE state='evaluating' AND julianday(created_at)<julianday('now');
END;

CREATE TABLE IF NOT EXISTS support_email_sessions (
  conversation_id INTEGER PRIMARY KEY REFERENCES supportConversations(id),
  generation INTEGER NOT NULL DEFAULT 1,
  last_activity_at TEXT NOT NULL,
  latest_client_id INTEGER NOT NULL DEFAULT 0,
  latest_human_id INTEGER NOT NULL DEFAULT 0,
  escalation_version INTEGER NOT NULL DEFAULT 0,
  closed INTEGER NOT NULL DEFAULT 0,
  overdue_at TEXT,
  overdue_generation INTEGER
);
CREATE INDEX IF NOT EXISTS idx_support_email_overdue ON support_email_sessions(overdue_at,conversation_id)
  WHERE overdue_at IS NOT NULL;
CREATE TABLE IF NOT EXISTS support_email_events (
  event_key TEXT PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES supportConversations(id),
  generation INTEGER NOT NULL,
  source_message_id INTEGER,
  escalation_version INTEGER NOT NULL DEFAULT 0,
  event_type TEXT NOT NULL CHECK(event_type IN ('new_support_message','human_escalation','support_unanswered')),
  state TEXT NOT NULL CHECK(state IN ('evaluating','handled','ignored')),
  due_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  dispatch_alert_key TEXT,
  outcome TEXT
);
CREATE INDEX IF NOT EXISTS idx_support_email_events_due ON support_email_events(state,due_at,event_key);
CREATE INDEX IF NOT EXISTS idx_support_email_events_conversation ON support_email_events(conversation_id,event_type,escalation_version);
CREATE TABLE IF NOT EXISTS support_email_alerts (
  alert_key TEXT PRIMARY KEY,
  reservation_token TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS support_email_dispatches (
  id TEXT PRIMARY KEY,
  alert_key TEXT NOT NULL,
  conversation_id INTEGER NOT NULL REFERENCES supportConversations(id),
  generation INTEGER NOT NULL,
  event_type TEXT NOT NULL,
  covered_client_id INTEGER NOT NULL,
  human_id_at_queue INTEGER NOT NULL,
  to_email TEXT NOT NULL,
  recipients_json TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_text TEXT NOT NULL,
  body_html TEXT NOT NULL,
  provider_config TEXT NOT NULL,
  provider_idempotency INTEGER NOT NULL DEFAULT 0 CHECK(provider_idempotency IN (0,1)),
  recipient_count INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('shadow','pending','sending','accepted','review','skipped','failed')),
  next_attempt_at TEXT NOT NULL,
  lease_token TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  first_attempt_at TEXT,
  provider_client_reference TEXT NOT NULL UNIQUE,
  provider_request_id TEXT,
  accepted_at TEXT,
  reason TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_email_dispatch_due ON support_email_dispatches(state,next_attempt_at,id);
CREATE INDEX IF NOT EXISTS idx_support_email_dispatch_alert ON support_email_dispatches(alert_key,state,next_attempt_at,id);
CREATE INDEX IF NOT EXISTS idx_support_email_dispatch_conversation ON support_email_dispatches(conversation_id,generation,event_type);
CREATE TRIGGER IF NOT EXISTS trg_support_email_frozen_request
BEFORE UPDATE ON support_email_dispatches
WHEN OLD.first_attempt_at IS NOT NULL AND (
 NEW.to_email IS NOT OLD.to_email OR NEW.recipients_json IS NOT OLD.recipients_json OR NEW.subject IS NOT OLD.subject
 OR NEW.body_text IS NOT OLD.body_text OR NEW.body_html IS NOT OLD.body_html OR NEW.provider_config IS NOT OLD.provider_config
 OR NEW.provider_idempotency IS NOT OLD.provider_idempotency
 OR NEW.provider_client_reference IS NOT OLD.provider_client_reference OR NEW.id IS NOT OLD.id)
BEGIN SELECT RAISE(ABORT,'A submitted support email request is immutable'); END;

-- Activity state is committed with the message, including when the router crashes
-- before the AI/human routing decision. Bot/system messages never extend sessions.
CREATE TRIGGER IF NOT EXISTS trg_support_email_message_activity
AFTER INSERT ON supportMessages
WHEN NEW.senderType IN ('client','support','admin') AND NEW.senderId<>0
  AND EXISTS(SELECT 1 FROM support_email_control c WHERE c.id=1 AND c.mode<>'off'
    AND (c.all_conversations=1 OR EXISTS(SELECT 1 FROM support_email_cohort h WHERE h.conversation_id=NEW.conversationId)))
BEGIN
  INSERT INTO support_email_sessions(conversation_id,last_activity_at,latest_client_id,latest_human_id)
  VALUES(NEW.conversationId,NEW.createdAt,CASE WHEN NEW.senderType='client' THEN NEW.id ELSE 0 END,
    CASE WHEN NEW.senderType IN ('support','admin') THEN NEW.id ELSE 0 END)
  ON CONFLICT(conversation_id) DO UPDATE SET
    generation=generation+CASE WHEN closed=1 OR ROUND((julianday(NEW.createdAt)-julianday(last_activity_at))*86400000)>=1800000 THEN 1 ELSE 0 END,
    closed=0,
    last_activity_at=CASE WHEN julianday(NEW.createdAt)>julianday(last_activity_at) THEN NEW.createdAt ELSE last_activity_at END,
    latest_client_id=CASE WHEN NEW.senderType='client' THEN max(latest_client_id,NEW.id) ELSE latest_client_id END,
    latest_human_id=CASE WHEN NEW.senderType IN ('support','admin') THEN max(latest_human_id,NEW.id) ELSE latest_human_id END,
    overdue_at=CASE WHEN NEW.senderType IN ('support','admin') OR closed=1 OR ROUND((julianday(NEW.createdAt)-julianday(last_activity_at))*86400000)>=1800000 THEN NULL ELSE overdue_at END;
  INSERT OR IGNORE INTO support_email_events(event_key,conversation_id,generation,source_message_id,event_type,state,due_at,created_at)
  SELECT 'message:'||NEW.id,NEW.conversationId,generation,NEW.id,'new_support_message','evaluating',
    strftime('%Y-%m-%dT%H:%M:%fZ',NEW.createdAt,'+2 minutes'),NEW.createdAt
  FROM support_email_sessions WHERE conversation_id=NEW.conversationId AND NEW.senderType='client';
END;

CREATE TRIGGER IF NOT EXISTS trg_support_email_close
AFTER UPDATE OF status ON supportConversations WHEN NEW.status='closed' AND OLD.status<>'closed'
BEGIN UPDATE support_email_sessions SET closed=1,overdue_at=NULL WHERE conversation_id=NEW.id; END;

CREATE TRIGGER IF NOT EXISTS trg_support_email_escalation
AFTER UPDATE OF needsHuman ON supportConversations
WHEN NEW.needsHuman=1 AND COALESCE(OLD.needsHuman,0)=0
  AND EXISTS(SELECT 1 FROM support_email_control c WHERE c.id=1 AND c.mode<>'off'
    AND (c.all_conversations=1 OR EXISTS(SELECT 1 FROM support_email_cohort h WHERE h.conversation_id=NEW.id)))
BEGIN
  INSERT INTO support_email_sessions(conversation_id,last_activity_at,escalation_version)
  VALUES(NEW.id,COALESCE(NEW.needsHumanAt,NEW.updatedAt),1)
  ON CONFLICT(conversation_id) DO UPDATE SET escalation_version=escalation_version+1;
  INSERT OR IGNORE INTO support_email_events(event_key,conversation_id,generation,escalation_version,event_type,state,due_at,created_at)
  SELECT 'escalation:'||NEW.id||':'||escalation_version,NEW.id,generation,escalation_version,'human_escalation','evaluating',
    strftime('%Y-%m-%dT%H:%M:%fZ',COALESCE(NEW.needsHumanAt,NEW.updatedAt),'+2 minutes'),COALESCE(NEW.needsHumanAt,NEW.updatedAt)
  FROM support_email_sessions WHERE conversation_id=NEW.id;
END;

INSERT OR IGNORE INTO schema_migrations(migration_name,source,notes)
VALUES('144_support_staff_email_sessions.sql','codex_local_release','Opt-in durable staff support sessions, recovery intents and immutable BCC dispatches; default off.');
