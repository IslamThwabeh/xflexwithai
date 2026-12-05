-- Explicit noncash authorization; never backfill historical orders or cash.
CREATE TABLE order_settlements (
 order_id INTEGER PRIMARY KEY REFERENCES orders(id),
 user_id INTEGER NOT NULL REFERENCES users(id),
 recipient_email TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('paid','discounted','complimentary','legacy_registration')),
 quoted_ils_minor INTEGER NOT NULL CHECK(typeof(quoted_ils_minor)='integer' AND quoted_ils_minor>0),
 received_ils_minor INTEGER NOT NULL CHECK(typeof(received_ils_minor)='integer' AND received_ils_minor>=0),
 waived_ils_minor INTEGER NOT NULL CHECK(typeof(waived_ils_minor)='integer' AND waived_ils_minor>=0),
 reason TEXT NOT NULL CHECK(length(trim(reason))>=5),
 actor_type TEXT NOT NULL CHECK(actor_type IN ('admin','staff')),
 actor_id INTEGER NOT NULL CHECK(actor_id>0),
 approved_at TEXT NOT NULL,
 source_updated_at TEXT NOT NULL,
 decision_hash TEXT NOT NULL,
 reversal_ledger_id INTEGER REFERENCES financial_ledger_entries(id),
 CHECK(received_ils_minor+waived_ils_minor=quoted_ils_minor),
 CHECK((kind='paid' AND received_ils_minor=quoted_ils_minor) OR
   (kind='discounted' AND received_ils_minor>0 AND waived_ils_minor>0) OR
   (kind IN ('complimentary','legacy_registration') AND received_ils_minor=0))
);
CREATE TRIGGER order_settlements_no_update BEFORE UPDATE ON order_settlements
BEGIN SELECT RAISE(ABORT,'order_settlement_immutable'); END;
CREATE TRIGGER order_settlements_no_delete BEFORE DELETE ON order_settlements
BEGIN SELECT RAISE(ABORT,'order_settlement_append_only'); END;
CREATE TRIGGER order_settlements_source_guard BEFORE INSERT ON order_settlements
WHEN NOT EXISTS(SELECT 1 FROM orders o JOIN users u ON u.id=o.userId
 WHERE o.id=NEW.order_id AND o.userId=NEW.user_id AND o.status='completed'
 AND lower(trim(CASE WHEN o.isGift=1 THEN o.giftEmail ELSE u.email END))=NEW.recipient_email)
 OR (NEW.kind IN ('paid','discounted') AND NOT EXISTS(SELECT 1 FROM order_payment_confirmations c
 JOIN financial_ledger_entries l ON l.order_id=c.order_id AND l.entry_type='payment' AND l.status='approved'
 WHERE c.order_id=NEW.order_id AND l.base_amount_ils_minor=NEW.received_ils_minor))
 OR (NEW.kind='complimentary' AND (EXISTS(SELECT 1 FROM order_payment_confirmations WHERE order_id=NEW.order_id)
   OR EXISTS(SELECT 1 FROM financial_ledger_entries WHERE order_id=NEW.order_id)))
 OR (NEW.kind='legacy_registration' AND NOT EXISTS(SELECT 1 FROM financial_ledger_entries r
   JOIN financial_ledger_entries p ON p.id=r.reversal_of_entry_id WHERE r.id=NEW.reversal_ledger_id
   AND r.order_id=NEW.order_id AND p.order_id=NEW.order_id AND r.entry_type='reversal'
   AND r.status='approved' AND p.status='approved' AND r.base_amount_ils_minor=-p.base_amount_ils_minor))
BEGIN SELECT RAISE(ABORT,'order_settlement_source_conflict'); END;
CREATE TABLE order_settlement_checks(id TEXT PRIMARY KEY,valid INTEGER NOT NULL CHECK(valid=1));
-- A gift has no cash to refund; a discount cannot refund the catalogue price.
CREATE TRIGGER settlement_refund_actual_cash_guard BEFORE INSERT ON account_refunds
WHEN EXISTS(SELECT 1 FROM order_settlements WHERE order_id=NEW.order_id)
 AND NEW.amount_ils_agorot>MAX(0,
   COALESCE((SELECT SUM(l.base_amount_ils_minor) FROM financial_ledger_entries l
     WHERE l.order_id=NEW.order_id AND l.status='approved' AND
       (l.entry_type='payment' OR (l.entry_type='reversal' AND EXISTS(SELECT 1 FROM financial_ledger_entries p WHERE p.id=l.reversal_of_entry_id AND p.entry_type='payment'))
        OR (l.source_type='financial_replacement' AND EXISTS(SELECT 1 FROM financial_ledger_entries p WHERE l.source_reference='ledger:'||p.id||':replacement' AND p.entry_type='payment')))),0)
   -COALESCE((SELECT SUM(amount_ils_agorot) FROM account_refunds WHERE order_id=NEW.order_id),0))
BEGIN SELECT RAISE(ABORT,'refund_exceeds_actual_received_cash'); END;
CREATE TRIGGER complimentary_confirmation_no_cash BEFORE INSERT ON order_payment_confirmations
WHEN EXISTS(SELECT 1 FROM order_settlements WHERE order_id=NEW.order_id AND kind IN ('complimentary','legacy_registration'))
BEGIN SELECT RAISE(ABORT,'noncash_order_cannot_receive_payment'); END;
-- Operational approval is deliberately distinct from receipt/payment evidence.
CREATE VIEW order_fulfillment_authorizations AS
 SELECT c.order_id,c.id,'payment' AS authorization_kind FROM order_payment_confirmations c
 WHERE NOT EXISTS(SELECT 1 FROM order_settlements s WHERE s.order_id=c.order_id AND s.kind='legacy_registration')
 UNION ALL SELECT s.order_id,-s.order_id,'complimentary' FROM order_settlements s WHERE s.kind='complimentary';
DROP TRIGGER IF EXISTS trg_order_key_delivery_insert;
DROP TRIGGER IF EXISTS trg_order_key_delivery_link;
CREATE TRIGGER trg_order_key_delivery_insert AFTER INSERT ON registrationKeys
WHEN NEW.orderId IS NOT NULL AND NEW.packageId IS NOT NULL AND NEW.issuanceType='order' AND NEW.activatedAt IS NULL
BEGIN
 INSERT OR IGNORE INTO order_key_delivery_jobs(order_id,next_attempt_at,created_at,updated_at)
 SELECT NEW.orderId,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
 FROM orders o WHERE o.id=NEW.orderId AND o.status='completed'
 AND EXISTS(SELECT 1 FROM order_fulfillment_authorizations a WHERE a.order_id=o.id);
END;
CREATE TRIGGER trg_order_key_delivery_link AFTER UPDATE OF orderId,issuanceType ON registrationKeys
WHEN NEW.orderId IS NOT NULL AND NEW.packageId IS NOT NULL AND NEW.issuanceType='order' AND NEW.activatedAt IS NULL
BEGIN
 INSERT OR IGNORE INTO order_key_delivery_jobs(order_id,next_attempt_at,created_at,updated_at)
 SELECT NEW.orderId,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
 FROM orders o WHERE o.id=NEW.orderId AND o.status='completed'
 AND EXISTS(SELECT 1 FROM order_fulfillment_authorizations a WHERE a.order_id=o.id);
END;
CREATE TRIGGER order_legacy_registration_key_guard BEFORE INSERT ON registrationKeys
WHEN NEW.orderId IS NOT NULL AND EXISTS(SELECT 1 FROM order_settlements WHERE order_id=NEW.orderId AND kind='legacy_registration')
BEGIN SELECT RAISE(ABORT,'legacy_registration_has_no_new_entitlement'); END;
CREATE TRIGGER order_legacy_registration_key_update_guard BEFORE UPDATE ON registrationKeys
WHEN NEW.orderId IS NOT NULL AND (NEW.isActive=1 OR NEW.activatedAt IS NOT OLD.activatedAt)
 AND EXISTS(SELECT 1 FROM order_settlements WHERE order_id=NEW.orderId AND kind='legacy_registration')
BEGIN SELECT RAISE(ABORT,'legacy_registration_has_no_new_entitlement'); END;
INSERT OR IGNORE INTO schema_migrations(migration_name,source,notes)
VALUES('151_order_settlements.sql','codex_local_release','Explicit cash/discount/complimentary approval and corrected registration evidence; no historical backfill.');
