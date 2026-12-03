-- New redemptions only. Historical activated keys are deliberately not
-- labelled as fulfilled and no customer subscription dates are backfilled.
ALTER TABLE lexaiSubscriptions ADD COLUMN pendingDurationDays INTEGER CHECK(pendingDurationDays IS NULL OR pendingDurationDays>0);
ALTER TABLE recommendationSubscriptions ADD COLUMN pendingDurationDays INTEGER CHECK(pendingDurationDays IS NULL OR pendingDurationDays>0);
CREATE TABLE standard_package_entitlement_operations (
  key_id INTEGER PRIMARY KEY REFERENCES registrationKeys(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  package_id INTEGER NOT NULL REFERENCES packages(id),
  operation_kind TEXT NOT NULL CHECK(operation_kind IN ('fresh','upgrade','renewal')),
  entitlement_days INTEGER NOT NULL CHECK(entitlement_days > 0 AND typeof(entitlement_days)='integer'),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','applied')),
  claimed_at TEXT NOT NULL,
  applied_at TEXT,
  apply_token TEXT,
  result_json TEXT,
  CHECK((status='pending' AND applied_at IS NULL AND apply_token IS NULL)
     OR (status='applied' AND applied_at IS NOT NULL AND apply_token IS NOT NULL AND result_json IS NOT NULL))
);
CREATE INDEX idx_standard_package_operations_pending
  ON standard_package_entitlement_operations(user_id,key_id) WHERE status='pending';
CREATE TRIGGER standard_package_operation_identity_immutable
BEFORE UPDATE ON standard_package_entitlement_operations
WHEN OLD.status='applied' OR NEW.key_id<>OLD.key_id OR NEW.user_id<>OLD.user_id
 OR NEW.package_id<>OLD.package_id OR NEW.operation_kind<>OLD.operation_kind
 OR NEW.entitlement_days<>OLD.entitlement_days OR NEW.claimed_at<>OLD.claimed_at
BEGIN SELECT RAISE(ABORT,'standard_package_operation_immutable'); END;
CREATE TRIGGER standard_package_operation_no_delete
BEFORE DELETE ON standard_package_entitlement_operations
BEGIN SELECT RAISE(ABORT,'standard_package_operation_append_only'); END;
INSERT OR IGNORE INTO schema_migrations(migration_name,source,notes)
VALUES('150_standard_package_entitlement_operations.sql','codex_local_release','Atomic new standard-package claims and entitlement application; exact pending balances; no historical date or financial backfill.');
