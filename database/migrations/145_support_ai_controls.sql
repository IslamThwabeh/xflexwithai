-- Additive only. Existing human handoffs have no automatic return deadline.
ALTER TABLE supportConversations ADD COLUMN aiResumeAt TEXT;
ALTER TABLE supportConversations ADD COLUMN aiHoldReason TEXT;
ALTER TABLE supportConversations ADD COLUMN aiStateVersion INTEGER NOT NULL DEFAULT 0;
ALTER TABLE supportConversations ADD COLUMN aiChangedByType TEXT;
ALTER TABLE supportConversations ADD COLUMN aiChangedById INTEGER;
ALTER TABLE supportConversations ADD COLUMN aiChangedAt TEXT;

CREATE TABLE support_ai_control_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL,
  version INTEGER NOT NULL,
  needs_human INTEGER NOT NULL,
  conversation_status TEXT NOT NULL,
  resume_at TEXT,
  reason TEXT,
  actor_type TEXT NOT NULL,
  actor_id INTEGER,
  changed_at TEXT NOT NULL,
  UNIQUE(conversation_id, version)
);

-- Takeover must commit with the human message, before a concurrent student send.
CREATE TRIGGER trg_support_ai_human_message
AFTER INSERT ON supportMessages WHEN NEW.senderType IN ('support','admin')
BEGIN
  UPDATE supportConversations SET needsHuman = 1, needsHumanAt = NEW.createdAt,
    aiResumeAt = NULL, aiHoldReason = 'staff_reply', aiStateVersion = aiStateVersion + 1,
    aiChangedByType = CASE WHEN NEW.senderId = 0 THEN 'system' ELSE NEW.senderType END,
    aiChangedById = CASE WHEN NEW.senderId = 0 THEN NULL ELSE NEW.senderId END,
    aiChangedAt = NEW.createdAt, updatedAt = NEW.createdAt
  WHERE id = NEW.conversationId;
END;

-- Covers legacy writers, onboarding and the durable email escalation helper.
-- Explicit versioned operations supply their own metadata and skip this guard.
CREATE TRIGGER trg_support_ai_handoff_guard
AFTER UPDATE OF needsHuman, needsHumanAt ON supportConversations
WHEN NEW.aiStateVersion = OLD.aiStateVersion
  AND (SELECT aiStateVersion FROM supportConversations WHERE id=NEW.id) = OLD.aiStateVersion
BEGIN
  UPDATE supportConversations SET aiResumeAt = NULL,
    aiHoldReason = CASE WHEN NEW.needsHuman = 1 THEN 'human_review' ELSE NULL END,
    aiStateVersion = aiStateVersion + 1, aiChangedByType = 'system', aiChangedById = NULL,
    aiChangedAt = strftime('%Y-%m-%dT%H:%M:%fZ','now')
  WHERE id = NEW.id;
END;

CREATE TRIGGER trg_support_ai_status_guard
AFTER UPDATE OF status ON supportConversations
WHEN NEW.status <> OLD.status
  AND NEW.aiStateVersion = OLD.aiStateVersion
  AND (SELECT aiStateVersion FROM supportConversations WHERE id=NEW.id) = OLD.aiStateVersion
BEGIN
  UPDATE supportConversations SET aiResumeAt = NULL,
    aiHoldReason = CASE WHEN aiHoldReason = 'staff_reviewed' THEN 'staff_hold' ELSE aiHoldReason END,
    aiStateVersion = aiStateVersion + 1,
    aiChangedByType = 'system', aiChangedById = NULL,
    aiChangedAt = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = NEW.id;
END;

CREATE TRIGGER trg_support_ai_control_audit
AFTER UPDATE OF aiStateVersion ON supportConversations
WHEN NEW.aiStateVersion <> OLD.aiStateVersion
BEGIN
  INSERT INTO support_ai_control_audit
    (conversation_id, version, needs_human, conversation_status, resume_at, reason, actor_type, actor_id, changed_at)
  VALUES (NEW.id, NEW.aiStateVersion, NEW.needsHuman, NEW.status, NEW.aiResumeAt,
    NEW.aiHoldReason, COALESCE(NEW.aiChangedByType,'system'), NEW.aiChangedById,
    COALESCE(NEW.aiChangedAt,strftime('%Y-%m-%dT%H:%M:%fZ','now')));
END;

INSERT OR IGNORE INTO schema_migrations(migration_name,source,notes)
VALUES('145_support_ai_controls.sql','codex_local_release','Versioned support AI holds, reviewed deadlines and metadata-only audit. No historical automatic return.');
