-- Preserve every prior document and acceptance. No acceptance backfill.
INSERT INTO legal_document_versions(version,terms_path,refund_path,terms_sha256,refund_sha256,archived_on)
VALUES('v4','/legal/terms-v4','/legal/refund-v4',
 'ebe3a749d79782a6c11b3cd6b09087745d5472f91f13cb2dd13172d3fd9ed453',
 '7b7c5274e4b32672d4cad20aedb345f4a3ef9141a0bcf5a669635058697e1edb','2026-12-03');

-- The existing gate setting is enabled/verified only after the v4 UI and
-- archives are live. Replace its old any-version activation safeguard.
DROP TRIGGER package_key_activation_requires_terms_acceptance;
CREATE TRIGGER package_key_activation_requires_terms_acceptance
BEFORE UPDATE OF activatedAt ON registrationKeys
FOR EACH ROW
WHEN OLD.activatedAt IS NULL AND NEW.activatedAt IS NOT NULL
 AND NEW.packageId IS NOT NULL
 AND COALESCE((SELECT settingValue FROM admin_settings
   WHERE settingKey='terms_acceptance_gate_enabled' LIMIT 1),'false')='true'
 AND NOT EXISTS (
   SELECT 1 FROM users u
   WHERE u.email=lower(trim(COALESCE(NEW.email,'')))
    AND (u.isStaff=1 OR EXISTS (
      SELECT 1 FROM user_terms_acceptances uta
      WHERE uta.user_id=u.id AND uta.terms_version='v4'
    ))
 )
BEGIN SELECT RAISE(ABORT,'package_key_terms_acceptance_required'); END;

INSERT OR IGNORE INTO schema_migrations(migration_name,source,notes)
VALUES('149_legal_v4_reconsent.sql','codex_local_release','v4 immutable registry and current-consent activation guard; preserve all historical evidence.');
