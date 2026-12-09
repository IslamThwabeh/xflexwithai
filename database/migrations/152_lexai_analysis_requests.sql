-- New analysis operations only. Preserve all historical messages and counters.
ALTER TABLE lexaiMessages ADD COLUMN analysisRequestKey TEXT;
ALTER TABLE lexaiMessages ADD COLUMN analysisResult TEXT;
CREATE UNIQUE INDEX idx_lexai_messages_request_role
 ON lexaiMessages(userId,analysisRequestKey,role) WHERE analysisRequestKey IS NOT NULL;

CREATE TABLE lexai_analysis_requests (
 user_id INTEGER NOT NULL REFERENCES users(id),
 request_key TEXT NOT NULL,
 request_hash TEXT NOT NULL CHECK(length(request_hash)=64),
 session_key TEXT NOT NULL,
 subscription_id INTEGER NOT NULL REFERENCES lexaiSubscriptions(id),
 flow TEXT NOT NULL CHECK(flow IN ('m15','h4','single','feedback','feedback_with_image')),
 parent_request_key TEXT,
 claim_token TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('claimed','provider_pending','committing','completed','failed','unknown','cleared')),
 user_message_id INTEGER,
 assistant_message_id INTEGER,
 provider_request_id TEXT,
 error_code TEXT,
 policy_version TEXT NOT NULL,
 created_at TEXT NOT NULL,
 completed_at TEXT,
 PRIMARY KEY(user_id,request_key),
 FOREIGN KEY(user_id,parent_request_key) REFERENCES lexai_analysis_requests(user_id,request_key),
 CHECK((flow='h4' AND parent_request_key IS NOT NULL) OR (flow<>'h4' AND parent_request_key IS NULL)),
 CHECK(state<>'completed' OR (user_message_id IS NOT NULL AND assistant_message_id IS NOT NULL AND completed_at IS NOT NULL))
);
CREATE INDEX idx_lexai_requests_user_created ON lexai_analysis_requests(user_id,created_at DESC,request_key DESC);
CREATE TRIGGER lexai_request_identity_immutable BEFORE UPDATE ON lexai_analysis_requests
WHEN NEW.user_id<>OLD.user_id OR NEW.request_key<>OLD.request_key
 OR NEW.request_hash<>OLD.request_hash OR NEW.session_key<>OLD.session_key
 OR NEW.subscription_id<>OLD.subscription_id OR NEW.flow<>OLD.flow
 OR NEW.parent_request_key IS NOT OLD.parent_request_key OR NEW.claim_token<>OLD.claim_token
 OR NEW.created_at<>OLD.created_at
BEGIN SELECT RAISE(ABORT,'lexai_request_identity_immutable'); END;
INSERT OR IGNORE INTO schema_migrations(migration_name,source,notes)
VALUES('152_lexai_analysis_requests.sql','codex_local_release','Bound LexAI requests, atomic messages/counters and replay protection. Additive columns; no historical analysis, usage, subscription or financial backfill.');
