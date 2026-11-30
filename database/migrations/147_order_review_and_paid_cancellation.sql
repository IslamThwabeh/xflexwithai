-- Additive, no historical backfill or business-value rewrite.
CREATE TABLE order_review_checks (
 id TEXT PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
 kind TEXT NOT NULL CHECK(kind IN ('approval','paid_cancellation')),
 actor_type TEXT NOT NULL CHECK(actor_type IN ('admin','staff')), actor_id INTEGER NOT NULL,
 review_hash TEXT NOT NULL, comment TEXT NOT NULL, created_at TEXT NOT NULL,
 valid INTEGER NOT NULL CHECK(valid=1)
);
CREATE INDEX idx_order_review_checks_order ON order_review_checks(order_id,created_at);
CREATE TABLE order_paid_cancellations (
 order_id INTEGER PRIMARY KEY REFERENCES orders(id), linked_order_id INTEGER NOT NULL REFERENCES orders(id),
 mode TEXT NOT NULL CHECK(mode IN ('duplicate','transfer')), actual_paid_minor INTEGER NOT NULL,
 source_ledger_id INTEGER NOT NULL UNIQUE REFERENCES financial_ledger_entries(id),
 comment TEXT NOT NULL CHECK(length(trim(comment))>=5), actor_admin_id INTEGER NOT NULL REFERENCES admins(id),
 request_hash TEXT NOT NULL, created_at TEXT NOT NULL,
 CHECK(order_id<>linked_order_id),
 CHECK((mode='duplicate' AND actual_paid_minor=0) OR (mode='transfer' AND actual_paid_minor>0))
);
CREATE UNIQUE INDEX uq_paid_cancellation_transfer ON order_paid_cancellations(linked_order_id) WHERE mode='transfer';
CREATE TABLE order_cancellation_requests (
 id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL REFERENCES orders(id),
 comment TEXT NOT NULL CHECK(length(trim(comment))>=5), actor_type TEXT NOT NULL CHECK(actor_type IN ('admin','staff')),
 actor_id INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','applied')),
 created_at TEXT NOT NULL, resolved_at TEXT
);
CREATE UNIQUE INDEX uq_pending_order_cancellation ON order_cancellation_requests(order_id) WHERE status='pending';
CREATE INDEX idx_order_cancellation_requests_pending ON order_cancellation_requests(status,id);
CREATE TRIGGER trg_paid_cancellation_no_update BEFORE UPDATE ON order_paid_cancellations
BEGIN SELECT RAISE(ABORT,'paid_cancellation_append_only'); END;
CREATE TRIGGER trg_paid_cancellation_no_delete BEFORE DELETE ON order_paid_cancellations
BEGIN SELECT RAISE(ABORT,'paid_cancellation_append_only'); END;
CREATE TRIGGER trg_order_review_no_update BEFORE UPDATE ON order_review_checks
BEGIN SELECT RAISE(ABORT,'order_review_append_only'); END;
CREATE TRIGGER trg_order_review_no_delete BEFORE DELETE ON order_review_checks
BEGIN SELECT RAISE(ABORT,'order_review_append_only'); END;
CREATE TRIGGER trg_cancelled_order_no_reopen BEFORE UPDATE OF status ON orders
WHEN NEW.status<>'cancelled' AND EXISTS(SELECT 1 FROM order_paid_cancellations c WHERE c.order_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'paid_cancelled_order_closed'); END;
CREATE TRIGGER trg_cancelled_order_key_no_reactivate BEFORE UPDATE OF isActive ON registrationKeys
WHEN NEW.isActive=1 AND EXISTS(SELECT 1 FROM order_paid_cancellations c WHERE c.order_id=NEW.orderId)
BEGIN SELECT RAISE(ABORT,'paid_cancelled_order_closed'); END;
CREATE TRIGGER trg_cancelled_order_key_no_insert BEFORE INSERT ON registrationKeys
WHEN EXISTS(SELECT 1 FROM order_paid_cancellations c WHERE c.order_id=NEW.orderId)
BEGIN SELECT RAISE(ABORT,'paid_cancelled_order_closed'); END;
CREATE TRIGGER trg_cancelled_order_key_no_redeem BEFORE UPDATE OF activatedAt,orderId ON registrationKeys
WHEN (NEW.activatedAt IS NOT NULL OR NEW.isActive=1) AND EXISTS(SELECT 1 FROM order_paid_cancellations c WHERE c.order_id=NEW.orderId)
BEGIN SELECT RAISE(ABORT,'paid_cancelled_order_closed'); END;
INSERT OR IGNORE INTO schema_migrations(migration_name,source,notes)
VALUES('147_order_review_and_paid_cancellation.sql','codex_local_release','Guarded order review, paid cancellation allocation and Support requests; no backfill.');
