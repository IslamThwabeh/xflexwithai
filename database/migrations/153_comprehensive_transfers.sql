-- Partial bank transfers are real cash. Only the final receipt authorizes fulfillment.
CREATE TABLE comprehensive_deposits(
 id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
 amount INTEGER NOT NULL CHECK(amount>0 AND typeof(amount)='integer'),
 paid_at TEXT NOT NULL, bank_ref TEXT NOT NULL UNIQUE COLLATE NOCASE CHECK(length(trim(bank_ref))>=4),
 proof TEXT, reason TEXT NOT NULL CHECK(length(trim(reason))>=5),
 actor_type TEXT NOT NULL, actor_id INTEGER NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX comprehensive_deposit_order ON comprehensive_deposits(order_id,id);
CREATE TABLE comprehensive_exceptions(
 order_id INTEGER PRIMARY KEY REFERENCES orders(id), amount INTEGER NOT NULL CHECK(amount>0),
 approved INTEGER NOT NULL CHECK(approved IN(0,1)), reason TEXT NOT NULL CHECK(length(trim(reason))>=5),
 actor_type TEXT NOT NULL, actor_id INTEGER NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE comprehensive_settled_prices(
 order_id INTEGER PRIMARY KEY REFERENCES orders(id), total INTEGER NOT NULL, reserved INTEGER NOT NULL,
 deposit_total INTEGER NOT NULL, original_total INTEGER NOT NULL, original_currency TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE comprehensive_checks (id TEXT PRIMARY KEY, ok INTEGER NOT NULL CHECK(ok=1));
-- Keep the indexed lookup and single final payment invariant for every order.
DROP INDEX uq_financial_ledger_payment_order;
CREATE INDEX uq_financial_ledger_payment_order ON financial_ledger_entries(order_id)
 WHERE entry_type='payment' AND order_id IS NOT NULL;
CREATE UNIQUE INDEX uq_final_payment_order ON financial_ledger_entries(order_id)
 WHERE entry_type='payment' AND order_id IS NOT NULL AND coalesce(substr(source_reference,1,8),'')<>'deposit:';
CREATE TRIGGER comprehensive_deposit_ledger_guard BEFORE INSERT ON financial_ledger_entries
WHEN NEW.entry_type='payment' AND substr(NEW.source_reference,1,8)='deposit:' AND NOT EXISTS(
 SELECT 1 FROM comprehensive_deposits d WHERE d.id=CAST(substr(NEW.source_reference,9) AS INTEGER)
 AND NEW.source_reference='deposit:'||d.id AND NEW.entry_type='payment' AND NEW.order_id=d.order_id
 AND NEW.base_amount_ils_minor=d.amount AND NEW.effective_at=d.paid_at)
BEGIN SELECT RAISE(ABORT,'invalid_deposit'); END;
CREATE TRIGGER comprehensive_deposit_scope BEFORE INSERT ON comprehensive_deposits
WHEN NOT EXISTS(SELECT 1 FROM orders o JOIN orderItems i ON i.orderId=o.id JOIN packages p ON p.id=i.packageId
 WHERE o.id=NEW.order_id AND o.status IN ('pending','awaiting_confirmation','paid') AND o.paymentMethod='bank_transfer'
 AND p.slug='comprehensive' AND o.transactionPurpose IN ('new_sale','upgrade')
 AND NOT EXISTS(SELECT 1 FROM order_payment_confirmations WHERE order_id=o.id))
BEGIN SELECT RAISE(ABORT,'ineligible_transfer'); END;
CREATE TRIGGER comprehensive_post AFTER INSERT ON comprehensive_deposits BEGIN
 INSERT INTO financial_ledger_entries(entry_type,status,effective_at,reporting_month,amount_minor,currency,
 base_amount_ils_minor,order_id,source_type,source_reference,payment_method,payment_reference,description,reason,
 created_by_type,created_by_id,approved_by_type,approved_by_id,approved_at,created_at,transaction_purpose)
 SELECT 'payment','approved',NEW.paid_at,substr(NEW.paid_at,1,7),NEW.amount,'ILS',NEW.amount,NEW.order_id,
 'order_payment_'||transactionPurpose,'deposit:'||NEW.id,'bank_transfer',NEW.bank_ref,'Comprehensive deposit',NEW.reason,
 NEW.actor_type,NEW.actor_id,NEW.actor_type,NEW.actor_id,NEW.created_at,NEW.created_at,transactionPurpose
 FROM orders WHERE id=NEW.order_id;
 UPDATE orders SET updatedAt=NEW.created_at WHERE id=NEW.order_id;
END;
CREATE TRIGGER comprehensive_deposit_no_update BEFORE UPDATE ON comprehensive_deposits BEGIN SELECT RAISE(ABORT,'immutable_transfer'); END;
CREATE TRIGGER comprehensive_deposit_no_delete BEFORE DELETE ON comprehensive_deposits BEGIN SELECT RAISE(ABORT,'immutable_transfer'); END;
CREATE TRIGGER comprehensive_exception_no_update BEFORE UPDATE ON comprehensive_exceptions BEGIN SELECT RAISE(ABORT,'immutable_decision'); END;
CREATE TRIGGER comprehensive_exception_no_delete BEFORE DELETE ON comprehensive_exceptions BEGIN SELECT RAISE(ABORT,'immutable_decision'); END;
CREATE TRIGGER comprehensive_unsettled BEFORE UPDATE OF status ON orders
WHEN NEW.status IN ('cancelled','paid','completed','refunded') AND OLD.status IN ('pending','awaiting_confirmation')
 AND EXISTS(SELECT 1 FROM comprehensive_deposits WHERE order_id=OLD.id)
 AND NOT EXISTS(SELECT 1 FROM comprehensive_settled_prices WHERE order_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'unsettled_deposit'); END;
INSERT INTO schema_migrations(migration_name,source,notes) VALUES('153_comprehensive_transfers.sql','release','Verified deposits and audited booking decisions');
