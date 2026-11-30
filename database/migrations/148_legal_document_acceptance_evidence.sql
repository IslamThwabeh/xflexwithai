-- Additive: preserve every existing acceptance. Capture hashes only for future
-- inserts whose version has an explicitly archived document registry entry.
CREATE TABLE legal_document_versions (
 version TEXT PRIMARY KEY,
 terms_path TEXT NOT NULL CHECK(terms_path='/legal/terms-'||version),
 refund_path TEXT NOT NULL CHECK(refund_path='/legal/refund-'||version),
 terms_sha256 TEXT NOT NULL CHECK(length(terms_sha256)=64 AND terms_sha256 NOT GLOB '*[^0-9a-f]*'),
 refund_sha256 TEXT NOT NULL CHECK(length(refund_sha256)=64 AND refund_sha256 NOT GLOB '*[^0-9a-f]*'),
 archived_on TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO legal_document_versions(version,terms_path,refund_path,terms_sha256,refund_sha256,archived_on)
VALUES('v3','/legal/terms-v3','/legal/refund-v3',
 '62b88b713760420010d887da563da5cac43540a1c467878fe40db70f65f15f93',
 '50b4e9e435d63094cfd0b592e7ce7197c00fb0bab3df4c25f298e03dc8a9749c','2026-11-30');

CREATE TABLE legal_acceptance_documents (
 source_kind TEXT NOT NULL CHECK(source_kind IN ('order','account')),
 source_id INTEGER NOT NULL,
 user_id INTEGER NOT NULL,
 version TEXT NOT NULL REFERENCES legal_document_versions(version),
 terms_path TEXT NOT NULL,
 refund_path TEXT NOT NULL,
 terms_sha256 TEXT NOT NULL,
 refund_sha256 TEXT NOT NULL,
 accepted_at TEXT NOT NULL,
 recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
 PRIMARY KEY(source_kind,source_id)
);
CREATE INDEX idx_legal_acceptance_documents_user ON legal_acceptance_documents(user_id,source_kind,source_id);

CREATE TRIGGER trg_legal_version_no_update BEFORE UPDATE ON legal_document_versions
BEGIN SELECT RAISE(ABORT,'legal_document_version_immutable'); END;
CREATE TRIGGER trg_legal_version_no_delete BEFORE DELETE ON legal_document_versions
BEGIN SELECT RAISE(ABORT,'legal_document_version_immutable'); END;
CREATE TRIGGER trg_legal_evidence_no_update BEFORE UPDATE ON legal_acceptance_documents
BEGIN SELECT RAISE(ABORT,'legal_acceptance_evidence_immutable'); END;
CREATE TRIGGER trg_legal_evidence_no_delete BEFORE DELETE ON legal_acceptance_documents
BEGIN SELECT RAISE(ABORT,'legal_acceptance_evidence_immutable'); END;

CREATE TRIGGER trg_legal_order_capture AFTER INSERT ON orders
WHEN length(trim(coalesce(NEW.termsAcceptedAt,'')))>0
 AND EXISTS(SELECT 1 FROM legal_document_versions WHERE version=NEW.termsAcceptedVersion)
BEGIN
 INSERT INTO legal_acceptance_documents(source_kind,source_id,user_id,version,terms_path,refund_path,terms_sha256,refund_sha256,accepted_at)
 SELECT 'order',NEW.id,NEW.userId,version,terms_path,refund_path,terms_sha256,refund_sha256,NEW.termsAcceptedAt
 FROM legal_document_versions WHERE version=NEW.termsAcceptedVersion;
END;
CREATE TRIGGER trg_legal_account_capture AFTER INSERT ON user_terms_acceptances
WHEN length(trim(coalesce(NEW.accepted_at,'')))>0
 AND EXISTS(SELECT 1 FROM legal_document_versions WHERE version=NEW.terms_version)
BEGIN
 INSERT INTO legal_acceptance_documents(source_kind,source_id,user_id,version,terms_path,refund_path,terms_sha256,refund_sha256,accepted_at)
 SELECT 'account',NEW.id,NEW.user_id,version,terms_path,refund_path,terms_sha256,refund_sha256,NEW.accepted_at
 FROM legal_document_versions WHERE version=NEW.terms_version;
END;
CREATE TRIGGER trg_legal_order_acceptance_immutable BEFORE UPDATE OF id,userId,termsAcceptedAt,termsAcceptedVersion ON orders
WHEN EXISTS(SELECT 1 FROM legal_acceptance_documents WHERE source_kind='order' AND source_id=OLD.id)
 AND (NEW.id IS NOT OLD.id OR NEW.userId IS NOT OLD.userId OR NEW.termsAcceptedAt IS NOT OLD.termsAcceptedAt OR NEW.termsAcceptedVersion IS NOT OLD.termsAcceptedVersion)
BEGIN SELECT RAISE(ABORT,'legal_order_acceptance_immutable'); END;
CREATE TRIGGER trg_legal_account_acceptance_immutable BEFORE UPDATE OF id,user_id,terms_version,accepted_at ON user_terms_acceptances
WHEN EXISTS(SELECT 1 FROM legal_acceptance_documents WHERE source_kind='account' AND source_id=OLD.id)
 AND (NEW.id IS NOT OLD.id OR NEW.user_id IS NOT OLD.user_id OR NEW.terms_version IS NOT OLD.terms_version OR NEW.accepted_at IS NOT OLD.accepted_at)
BEGIN SELECT RAISE(ABORT,'legal_account_acceptance_immutable'); END;

INSERT OR IGNORE INTO schema_migrations(migration_name,source,notes)
VALUES('148_legal_document_acceptance_evidence.sql','codex_local_release','Immutable document registry and future acceptance evidence; no historical backfill.');
