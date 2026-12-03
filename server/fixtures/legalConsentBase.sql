-- Production-shaped physical DDL captured 2026-12-03; no customer rows or private configuration.
CREATE TABLE admin_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  settingKey TEXT NOT NULL UNIQUE,
  settingValue TEXT,
  updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
);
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
CREATE TABLE legal_document_versions (
 version TEXT PRIMARY KEY,
 terms_path TEXT NOT NULL CHECK(terms_path='/legal/terms-'||version),
 refund_path TEXT NOT NULL CHECK(refund_path='/legal/refund-'||version),
 terms_sha256 TEXT NOT NULL CHECK(length(terms_sha256)=64 AND terms_sha256 NOT GLOB '*[^0-9a-f]*'),
 refund_sha256 TEXT NOT NULL CHECK(length(refund_sha256)=64 AND refund_sha256 NOT GLOB '*[^0-9a-f]*'),
 archived_on TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  subtotal INTEGER NOT NULL DEFAULT 0,
  discountAmount INTEGER NOT NULL DEFAULT 0,
  vatRate INTEGER NOT NULL DEFAULT 16,
  vatAmount INTEGER NOT NULL DEFAULT 0,
  totalAmount INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  paymentMethod TEXT,
  paymentReference TEXT,
  paymentProofUrl TEXT,
  isGift INTEGER NOT NULL DEFAULT 0,
  giftEmail TEXT,
  giftMessage TEXT,
  notes TEXT,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updatedAt TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
  completedAt TEXT
, isUpgrade INTEGER DEFAULT 0, upgradeFromPackageId INTEGER, termsAcceptedAt TEXT, termsAcceptedVersion TEXT, termsAcceptedIpAddress TEXT, termsAcceptedUserAgent TEXT, transactionPurpose TEXT);
CREATE TABLE `registrationKeys` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`keyCode` text(255) NOT NULL,
	`email` text(320),
	`courseId` integer NOT NULL,
	`activatedAt` text,
	`createdAt` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	`createdBy` integer NOT NULL,
	`isActive` integer DEFAULT 1 NOT NULL,
	`notes` text,
	`expiresAt` text
, price INTEGER DEFAULT 0 NOT NULL, currency TEXT DEFAULT 'USD' NOT NULL, packageId INTEGER, isUpgrade INTEGER DEFAULT 0, referredBy TEXT, entitlementDays INTEGER, isRenewal INTEGER DEFAULT 0, orderId INTEGER, issuanceType TEXT NOT NULL DEFAULT 'manual', assignedAt TEXT, assignedByType TEXT, assignedById INTEGER, configurationNotes TEXT, configurationUpdatedAt TEXT, configurationUpdatedByType TEXT, configurationUpdatedById INTEGER, issuancePurpose TEXT NOT NULL DEFAULT 'legacy', activationPolicy TEXT NOT NULL DEFAULT 'legacy', authorizationReason TEXT, authorizedByType TEXT, authorizedById INTEGER, authorizedAt TEXT, transactionPurpose TEXT, legacyMigrationId INTEGER);
CREATE TABLE schema_migrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  migration_name TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL DEFAULT 'manual',
  notes TEXT,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE user_terms_acceptances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  terms_version TEXT NOT NULL,
  accepted_at TEXT NOT NULL DEFAULT (datetime('now')),
  ip_address TEXT,
  user_agent TEXT,
  source TEXT NOT NULL,
  order_id INTEGER,
  CONSTRAINT uq_user_terms_acceptance_version UNIQUE (user_id, terms_version)
);
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text(320) NOT NULL,
	`passwordHash` text(255) NOT NULL,
	`name` text,
	`phone` text(20),
	`emailVerified` integer DEFAULT 0 NOT NULL,
	`createdAt` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	`updatedAt` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	`lastSignedIn` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	`telegram_user_id` text,
	`user_type` text(20) DEFAULT 'web'
, city TEXT, country TEXT, loginSecurityMode TEXT NOT NULL DEFAULT 'password_or_otp', points_balance INTEGER NOT NULL DEFAULT 0, lastActiveAt TEXT, notificationPrefs TEXT DEFAULT '{}', isStaff INTEGER DEFAULT 0 NOT NULL, referralCode TEXT, brokerOnboardingComplete INTEGER DEFAULT 0, staffNotificationPrefs TEXT DEFAULT '{}', lastInteractiveAt TEXT, firstPackageActivatedAt TEXT, login_blocked_at TEXT, login_blocked_reason TEXT, login_blocked_by_type TEXT, login_blocked_by_id INTEGER, publicSupportName TEXT);
CREATE INDEX idx_legal_acceptance_documents_user ON legal_acceptance_documents(user_id,source_kind,source_id);
CREATE INDEX idx_orders_financial_reconciliation_status_id
  ON orders(status, id)
  WHERE status IN ('paid', 'completed');
CREATE INDEX idx_orders_purpose_created
  ON orders(transactionPurpose, createdAt, id);
CREATE INDEX idx_orders_status_id ON orders(status,id);
CREATE INDEX idx_orders_user_status_id
  ON orders(userId, status, id);
CREATE INDEX idx_registration_keys_assignment
  ON registrationKeys(email, activatedAt, isActive);
CREATE INDEX idx_registration_keys_customer_activation ON registrationKeys(lower(trim(email)),isRenewal)
WHERE packageId IS NOT NULL AND activatedAt IS NOT NULL;
CREATE INDEX idx_registration_keys_financial_reconciliation_free
  ON registrationKeys(id)
  WHERE orderId IS NULL AND price <= 0;
CREATE INDEX idx_registration_keys_financial_reconciliation_manual
  ON registrationKeys(id)
  WHERE orderId IS NULL AND price > 0
    AND COALESCE(isRenewal, 0) = 0 AND COALESCE(isUpgrade, 0) = 0;
CREATE INDEX idx_registration_keys_financial_reconciliation_renewal
  ON registrationKeys(id)
  WHERE orderId IS NULL AND price > 0 AND isRenewal = 1;
CREATE INDEX idx_registration_keys_financial_reconciliation_upgrade
  ON registrationKeys(id)
  WHERE orderId IS NULL AND price > 0
    AND COALESCE(isRenewal, 0) = 0 AND isUpgrade = 1;
CREATE INDEX idx_registration_keys_order_activation_reconciliation
  ON registrationKeys(activatedAt, id)
  WHERE orderId IS NOT NULL;
CREATE INDEX idx_registration_keys_order_guard
  ON registrationKeys(orderId) WHERE orderId IS NOT NULL;
CREATE UNIQUE INDEX idx_registration_keys_order_package
  ON registrationKeys(orderId, packageId)
  WHERE orderId IS NOT NULL AND packageId IS NOT NULL;
CREATE INDEX idx_registration_keys_pending_policy_email
  ON registrationKeys(activationPolicy, email, packageId, isActive, activatedAt, orderId);
CREATE INDEX idx_registration_keys_recent_activation
  ON registrationKeys(activatedAt DESC, id DESC)
  WHERE activatedAt IS NOT NULL AND packageId IS NOT NULL;
CREATE INDEX idx_schema_migrations_applied_at
  ON schema_migrations(applied_at DESC);
CREATE INDEX idx_user_terms_acceptances_user_accepted
  ON user_terms_acceptances(user_id, accepted_at DESC);
CREATE INDEX idx_users_customer_country ON users(isStaff,country);
CREATE INDEX idx_users_customer_registered ON users(isStaff,julianday(createdAt) DESC,id DESC);
CREATE UNIQUE INDEX idx_users_referralCode ON users(referralCode) WHERE referralCode IS NOT NULL;
CREATE INDEX idx_users_support_email_lower
  ON users(lower(email));
CREATE INDEX idx_users_support_name_lower
  ON users(lower(COALESCE(name, '')));
CREATE INDEX idx_users_support_phone
  ON users(COALESCE(phone, ''));
CREATE UNIQUE INDEX `registrationKeys_keyCode_unique` ON `registrationKeys` (`keyCode`);
CREATE UNIQUE INDEX uq_orders_open_renewal_per_user
  ON orders(userId, transactionPurpose)
  WHERE transactionPurpose='renewal' AND status IN ('pending','awaiting_confirmation','paid');
CREATE UNIQUE INDEX uq_registration_keys_legacy_migration
  ON registrationKeys(legacyMigrationId)
  WHERE legacyMigrationId IS NOT NULL;
CREATE UNIQUE INDEX uq_registration_keys_renewal_order
  ON registrationKeys(orderId)
  WHERE transactionPurpose='renewal' AND orderId IS NOT NULL;
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);
CREATE UNIQUE INDEX `users_telegram_user_id_unique` ON `users` (`telegram_user_id`);
CREATE TRIGGER orders_sync_account_terms_acceptance_insert
AFTER INSERT ON orders
FOR EACH ROW
WHEN NEW.termsAcceptedAt IS NOT NULL
  AND trim(NEW.termsAcceptedAt) <> ''
  AND NEW.termsAcceptedVersion IS NOT NULL
  AND trim(NEW.termsAcceptedVersion) <> ''
BEGIN
  INSERT OR IGNORE INTO user_terms_acceptances (
    user_id, terms_version, accepted_at, ip_address, user_agent, source, order_id
  ) VALUES (
    NEW.userId,
    NEW.termsAcceptedVersion,
    NEW.termsAcceptedAt,
    NEW.termsAcceptedIpAddress,
    NEW.termsAcceptedUserAgent,
    'order_checkout',
    NEW.id
  );
END;
CREATE TRIGGER orders_sync_account_terms_acceptance_update
AFTER UPDATE OF termsAcceptedAt, termsAcceptedVersion ON orders
FOR EACH ROW
WHEN NEW.termsAcceptedAt IS NOT NULL
  AND trim(NEW.termsAcceptedAt) <> ''
  AND NEW.termsAcceptedVersion IS NOT NULL
  AND trim(NEW.termsAcceptedVersion) <> ''
BEGIN
  INSERT OR IGNORE INTO user_terms_acceptances (
    user_id, terms_version, accepted_at, ip_address, user_agent, source, order_id
  ) VALUES (
    NEW.userId,
    NEW.termsAcceptedVersion,
    NEW.termsAcceptedAt,
    NEW.termsAcceptedIpAddress,
    NEW.termsAcceptedUserAgent,
    'order_checkout',
    NEW.id
  );
END;
CREATE TRIGGER package_key_activation_requires_terms_acceptance
BEFORE UPDATE OF activatedAt ON registrationKeys
FOR EACH ROW
WHEN OLD.activatedAt IS NULL
  AND NEW.activatedAt IS NOT NULL
  AND NEW.packageId IS NOT NULL
  AND COALESCE((
    SELECT settingValue FROM admin_settings
    WHERE settingKey = 'terms_acceptance_gate_enabled'
    LIMIT 1
  ), 'false') = 'true'
  AND NOT EXISTS (
    SELECT 1
    FROM users u
    JOIN user_terms_acceptances uta ON uta.user_id = u.id
    WHERE lower(trim(u.email)) = lower(trim(COALESCE(NEW.email, '')))
  )
BEGIN
  SELECT RAISE(ABORT, 'package_key_terms_acceptance_required');
END;
CREATE TRIGGER trg_legal_account_acceptance_immutable BEFORE UPDATE OF id,user_id,terms_version,accepted_at ON user_terms_acceptances
WHEN EXISTS(SELECT 1 FROM legal_acceptance_documents WHERE source_kind='account' AND source_id=OLD.id)
 AND (NEW.id IS NOT OLD.id OR NEW.user_id IS NOT OLD.user_id OR NEW.terms_version IS NOT OLD.terms_version OR NEW.accepted_at IS NOT OLD.accepted_at)
BEGIN SELECT RAISE(ABORT,'legal_account_acceptance_immutable'); END;
CREATE TRIGGER trg_legal_account_capture AFTER INSERT ON user_terms_acceptances
WHEN length(trim(coalesce(NEW.accepted_at,'')))>0
 AND EXISTS(SELECT 1 FROM legal_document_versions WHERE version=NEW.terms_version)
BEGIN
 INSERT INTO legal_acceptance_documents(source_kind,source_id,user_id,version,terms_path,refund_path,terms_sha256,refund_sha256,accepted_at)
 SELECT 'account',NEW.id,NEW.user_id,version,terms_path,refund_path,terms_sha256,refund_sha256,NEW.accepted_at
 FROM legal_document_versions WHERE version=NEW.terms_version;
END;
CREATE TRIGGER trg_legal_evidence_no_delete BEFORE DELETE ON legal_acceptance_documents
BEGIN SELECT RAISE(ABORT,'legal_acceptance_evidence_immutable'); END;
CREATE TRIGGER trg_legal_evidence_no_update BEFORE UPDATE ON legal_acceptance_documents
BEGIN SELECT RAISE(ABORT,'legal_acceptance_evidence_immutable'); END;
CREATE TRIGGER trg_legal_order_acceptance_immutable BEFORE UPDATE OF id,userId,termsAcceptedAt,termsAcceptedVersion ON orders
WHEN EXISTS(SELECT 1 FROM legal_acceptance_documents WHERE source_kind='order' AND source_id=OLD.id)
 AND (NEW.id IS NOT OLD.id OR NEW.userId IS NOT OLD.userId OR NEW.termsAcceptedAt IS NOT OLD.termsAcceptedAt OR NEW.termsAcceptedVersion IS NOT OLD.termsAcceptedVersion)
BEGIN SELECT RAISE(ABORT,'legal_order_acceptance_immutable'); END;
CREATE TRIGGER trg_legal_order_capture AFTER INSERT ON orders
WHEN length(trim(coalesce(NEW.termsAcceptedAt,'')))>0
 AND EXISTS(SELECT 1 FROM legal_document_versions WHERE version=NEW.termsAcceptedVersion)
BEGIN
 INSERT INTO legal_acceptance_documents(source_kind,source_id,user_id,version,terms_path,refund_path,terms_sha256,refund_sha256,accepted_at)
 SELECT 'order',NEW.id,NEW.userId,version,terms_path,refund_path,terms_sha256,refund_sha256,NEW.termsAcceptedAt
 FROM legal_document_versions WHERE version=NEW.termsAcceptedVersion;
END;
CREATE TRIGGER trg_legal_version_no_delete BEFORE DELETE ON legal_document_versions
BEGIN SELECT RAISE(ABORT,'legal_document_version_immutable'); END;
CREATE TRIGGER trg_legal_version_no_update BEFORE UPDATE ON legal_document_versions
BEGIN SELECT RAISE(ABORT,'legal_document_version_immutable'); END;
CREATE TABLE `admins` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text(320) NOT NULL,
	`passwordHash` text(255) NOT NULL,
	`name` text,
	`createdAt` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	`updatedAt` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	`lastSignedIn` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL
, passwordChangedAt TEXT);

CREATE TABLE email_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dedupeKey TEXT NOT NULL UNIQUE,
  batchId TEXT,
  recipientUserId INTEGER,
  recipientEmail TEXT NOT NULL,
  eventType TEXT NOT NULL,
  templateId TEXT,
  emailCategory TEXT,
  subject TEXT NOT NULL,
  bodyText TEXT NOT NULL,
  bodyHtml TEXT,
  metadataJson TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  nextAttemptAt TEXT NOT NULL,
  lockedAt TEXT,
  provider TEXT,
  attemptedProviders TEXT,
  errorCategory TEXT,
  errorMessage TEXT,
  sentAt TEXT,
  createdAt TEXT NOT NULL DEFAULT (datetime('now')),
  updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
, deliveryClass TEXT NOT NULL DEFAULT 'urgent'
  CHECK (deliveryClass IN ('critical', 'urgent', 'bulk')), payloadId INTEGER);
CREATE UNIQUE INDEX `admins_email_unique` ON `admins` (`email`);
CREATE INDEX idx_email_outbox_batch
  ON email_outbox(batchId);
CREATE INDEX idx_email_outbox_created_status
  ON email_outbox(createdAt, status);
CREATE INDEX idx_email_outbox_status_class_due
  ON email_outbox(status, deliveryClass, nextAttemptAt, createdAt, id);
CREATE INDEX idx_email_outbox_status_next_attempt
  ON email_outbox(status, nextAttemptAt);
