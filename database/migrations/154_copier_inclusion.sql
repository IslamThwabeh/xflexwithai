-- Rebuild the legacy positive-only price constraint in one D1 transaction.
ALTER TABLE trade_copier_subscriptions RENAME TO copier_pre_bundle;
DROP INDEX uq_trade_copier_open_per_user;
DROP INDEX idx_trade_copier_subscriptions_user_status;
DROP INDEX idx_trade_copier_subscriptions_status_updated;
CREATE TABLE IF NOT EXISTS trade_copier_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  order_id INTEGER NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment','awaiting_external_link','active','suspended','expired','cancelled')),
  service_key TEXT NOT NULL DEFAULT 'trade_copier',
  amount_ils_minor INTEGER NOT NULL DEFAULT 100000 CHECK ((amount_ils_minor > 0 AND service_key='trade_copier') OR (amount_ils_minor=0 AND service_key IN ('december_gift','comprehensive'))),
  access_days INTEGER NOT NULL DEFAULT 365 CHECK (access_days BETWEEN 1 AND 3650),
  starts_at TEXT,
  ends_at TEXT,
  external_provider TEXT,
  trading_account_ref TEXT,
  external_linked_at TEXT,
  support_notes TEXT,
  created_by_type TEXT NOT NULL DEFAULT 'user',
  created_by_id INTEGER NOT NULL,
  activated_by_type TEXT,
  activated_by_id INTEGER,
  activated_at TEXT,
  cancelled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_trade_copier_open_per_user
  ON trade_copier_subscriptions(user_id)
  WHERE status IN ('pending_payment','awaiting_external_link','active','suspended');
CREATE INDEX IF NOT EXISTS idx_trade_copier_subscriptions_user_status
  ON trade_copier_subscriptions(user_id, status, id);
CREATE INDEX IF NOT EXISTS idx_trade_copier_subscriptions_status_updated
  ON trade_copier_subscriptions(status, updated_at, id);


INSERT INTO trade_copier_subscriptions SELECT * FROM copier_pre_bundle;
INSERT INTO comprehensive_checks SELECT 'copier-copy', NOT EXISTS(SELECT * FROM copier_pre_bundle EXCEPT SELECT * FROM trade_copier_subscriptions);
DROP TABLE copier_pre_bundle;
CREATE TABLE copier_renewal_policy (
 subscription_id INTEGER PRIMARY KEY, enabled INTEGER NOT NULL CHECK(enabled IN(0,1)),
 updated_at TEXT NOT NULL, actor TEXT NOT NULL);
CREATE TABLE copier_term_events (
 id INTEGER PRIMARY KEY, subscription_id INTEGER NOT NULL, action TEXT NOT NULL, actor TEXT NOT NULL,
 previous_end TEXT, new_end TEXT, created_at TEXT NOT NULL, UNIQUE(subscription_id,previous_end,new_end));
CREATE INDEX copier_renew_due ON trade_copier_subscriptions(status,ends_at);
CREATE TRIGGER copier_bundle_no_payment_status BEFORE UPDATE OF status ON trade_copier_subscriptions
 WHEN OLD.amount_ils_minor=0 AND NEW.status='pending_payment' BEGIN SELECT RAISE(ABORT,'included_copier'); END;
-- Gift recipients can register after payment. A pending private request can
-- also be cancelled after a qualifying order. Retry only unresolved grants.
CREATE TABLE copier_pending_grants(order_id INTEGER PRIMARY KEY REFERENCES orders(id),checked_at TEXT);
CREATE TRIGGER copier_queue_grant AFTER INSERT ON comprehensive_settled_prices BEGIN
 INSERT INTO copier_pending_grants(order_id) VALUES(NEW.order_id);
END;
CREATE TRIGGER copier_finish_grant AFTER INSERT ON trade_copier_subscriptions WHEN NEW.amount_ils_minor=0 BEGIN
 DELETE FROM copier_pending_grants WHERE order_id=NEW.order_id;
END;
CREATE TRIGGER copier_refund AFTER INSERT ON account_refunds BEGIN
 UPDATE trade_copier_subscriptions SET status='suspended',updated_at=NEW.created_at
 WHERE (order_id=NEW.order_id OR order_id=(SELECT orderId FROM registrationKeys WHERE id=NEW.registration_key_id)) AND amount_ils_minor=0 AND status IN ('active','awaiting_external_link');
END;
CREATE TRIGGER copier_order_closed AFTER UPDATE OF status ON orders WHEN NEW.status IN ('cancelled','refunded') BEGIN
 UPDATE trade_copier_subscriptions SET status='cancelled',cancelled_at=NEW.updatedAt,updated_at=NEW.updatedAt
 WHERE order_id=NEW.id AND amount_ils_minor=0 AND status IN ('active','awaiting_external_link','suspended');
END;
INSERT INTO schema_migrations(migration_name,source,notes) VALUES('154_copier_inclusion.sql','release','Bundled zero-price copier and automatic annual renewal');