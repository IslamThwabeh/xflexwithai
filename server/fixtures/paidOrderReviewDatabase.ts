import { readFileSync } from "node:fs";
import { createLocalD1Database } from "../../backend/_core/localD1";
export async function paidOrderReviewDatabase() {
  const client = await createLocalD1Database(":memory:");
  await client.exec(`
 CREATE TABLE schema_migrations(migration_name TEXT PRIMARY KEY,source TEXT,notes TEXT);
 CREATE TABLE users(id INTEGER PRIMARY KEY,email TEXT,name TEXT);
 CREATE TABLE admins(id INTEGER PRIMARY KEY,name TEXT);
 CREATE TABLE finance_owner_assignments(admin_id INTEGER PRIMARY KEY,is_active INTEGER);
 CREATE TABLE userRoles(userId INTEGER,role TEXT);
 INSERT INTO users VALUES(7,'student@example.test','Synthetic student'),(8,'other@example.test','Other');
 INSERT INTO admins VALUES(1,'Admin'),(2,'Non-owner admin');
 INSERT INTO finance_owner_assignments VALUES(1,1);
 CREATE TABLE orders(id INTEGER PRIMARY KEY,userId INTEGER,status TEXT,updatedAt TEXT,paymentProofUrl TEXT,paymentReference TEXT,
 totalAmount INTEGER,currency TEXT,isGift INTEGER DEFAULT 0,giftEmail TEXT,isUpgrade INTEGER DEFAULT 0,upgradeFromPackageId INTEGER,
 transactionPurpose TEXT,termsAcceptedAt TEXT,termsAcceptedVersion TEXT,createdAt TEXT,completedAt TEXT,paymentMethod TEXT);
 CREATE TABLE packages(id INTEGER PRIMARY KEY,slug TEXT,packageType TEXT,nameEn TEXT,nameAr TEXT);
 INSERT INTO packages VALUES(1,'comprehensive','standard','Comprehensive','الشاملة'),(2,'live-package','live','Live','لايف'),(3,'basic','standard','Basic','الأساسية');
 CREATE TABLE orderItems(id INTEGER PRIMARY KEY,orderId INTEGER,itemType TEXT,packageId INTEGER,courseId INTEGER,priceAtPurchase INTEGER,currency TEXT,transactionPurpose TEXT);
 CREATE TABLE registrationKeys(id INTEGER PRIMARY KEY,orderId INTEGER,packageId INTEGER,isActive INTEGER,activatedAt TEXT,email TEXT,entitlementDays INTEGER,expiresAt TEXT,notes TEXT);
 CREATE TABLE packageSubscriptions(id INTEGER PRIMARY KEY,userId INTEGER,orderId INTEGER,isActive INTEGER);
 CREATE TABLE lexaiSubscriptions(id INTEGER PRIMARY KEY,userId INTEGER,isActive INTEGER);
 CREATE TABLE recommendationSubscriptions(id INTEGER PRIMARY KEY,userId INTEGER,registrationKeyId INTEGER,isActive INTEGER);
 CREATE TABLE live_package_entitlements(id INTEGER PRIMARY KEY,userId INTEGER,orderId INTEGER,isActive INTEGER);
 CREATE TABLE trade_copier_subscriptions(id INTEGER PRIMARY KEY,order_id INTEGER,status TEXT);
 CREATE TABLE enrollments(id INTEGER PRIMARY KEY,registrationKeyId INTEGER);
 CREATE TABLE order_retirements(order_id INTEGER PRIMARY KEY);
 CREATE TABLE account_refunds(id INTEGER PRIMARY KEY,order_id INTEGER,registration_key_id INTEGER,amount_ils_agorot INTEGER DEFAULT 0);
 CREATE TABLE order_status_history(id INTEGER PRIMARY KEY,order_id INTEGER,user_id INTEGER,previous_status TEXT,new_status TEXT,actor_type TEXT,actor_id INTEGER,reason TEXT,created_at TEXT);
 `);
  for (const name of [
    "106_financial_management_foundation.sql",
    "108_financial_ledger_source_idempotency.sql",
    "111_financial_reporting_indexes.sql",
    "112_financial_controls.sql",
    "147_order_review_and_paid_cancellation.sql",
  ]) {
    await client.exec(
      readFileSync(
        new URL("../../database/migrations/" + name, import.meta.url),
        "utf8"
      )
    );
  }
  await client.exec(`
 ALTER TABLE order_payment_confirmations ADD COLUMN transaction_purpose TEXT;
 ALTER TABLE financial_ledger_entries ADD COLUMN transaction_purpose TEXT;
 INSERT INTO orders(id,userId,status,updatedAt,totalAmount,currency,transactionPurpose,termsAcceptedAt,termsAcceptedVersion,createdAt,completedAt,paymentMethod)
 VALUES(51,7,'completed','2026-11-20T10:00:00Z',50000,'USD','new_sale','2026-11-19T10:00:00Z','v1','2026-11-19T10:00:00Z','2026-11-20T10:00:00Z','bank_transfer'),
 (52,7,'completed','2026-11-21T10:00:00Z',50000,'USD','new_sale','2026-11-19T10:00:00Z','v1','2026-11-19T10:00:00Z','2026-11-21T10:00:00Z','bank_transfer'),
 (53,7,'pending','2026-11-22T10:00:00Z',35000,'ILS','upgrade','2026-11-22T10:00:00Z','v1','2026-11-22T10:00:00Z',NULL,'bank_transfer');
 UPDATE orders SET isUpgrade=1,upgradeFromPackageId=1 WHERE id=53;
 INSERT INTO orderItems VALUES(1,51,'package',1,NULL,50000,'USD','new_sale'),(2,52,'package',1,NULL,50000,'USD','new_sale'),(3,53,'package',2,NULL,35000,'ILS','upgrade');
 INSERT INTO registrationKeys VALUES(70,51,1,1,'2026-11-20T12:00:00Z','student@example.test',30,NULL,NULL),(71,52,1,1,NULL,'student@example.test',30,NULL,NULL);
 INSERT INTO packageSubscriptions VALUES(1,7,51,1);
 INSERT INTO lexaiSubscriptions VALUES(1,7,1);
 INSERT INTO recommendationSubscriptions VALUES(1,7,70,1);
 INSERT INTO order_payment_confirmations(order_id,paid_at,rationale,confirmed_by_type,confirmed_by_id,source_type,transaction_purpose)
 VALUES(51,'2026-11-20T10:00:00Z','Original receipt','admin',1,'order_payment_new_sale','new_sale'),(52,'2026-11-21T10:00:00Z','Incorrect receipt amount','admin',1,'order_payment_new_sale','new_sale');
 INSERT INTO financial_ledger_entries(entry_type,status,effective_at,reporting_month,amount_minor,currency,base_amount_ils_minor,order_id,source_type,source_reference,created_by_type,approved_by_type,approved_by_id,approved_at,transaction_purpose)
 VALUES('payment','approved','2026-11-20T10:00:00Z','2026-11',170000,'ILS',170000,51,'order_payment_new_sale','order:51','admin','admin',1,'2026-11-20T10:00:00Z','new_sale'),
 ('payment','approved','2026-11-21T10:00:00Z','2026-11',170000,'ILS',170000,52,'order_payment_new_sale','order:52','admin','admin',1,'2026-11-21T10:00:00Z','new_sale');
 `);
  await client.exec("ALTER TABLE registrationKeys ADD COLUMN issuanceType TEXT DEFAULT 'order'");
  for(const name of ['137_order_key_dual_delivery.sql','151_order_settlements.sql'])await client.exec(readFileSync(new URL('../../database/migrations/'+name,import.meta.url),'utf8'));
  return client;
}
