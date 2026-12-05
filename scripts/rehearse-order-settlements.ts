// Local-only. Never opens a remote D1 binding or contacts an email/provider.
import fs from "node:fs";
import path from "node:path";
import { createLocalD1Database } from "../backend/_core/localD1";
import { correctLegacyRegistration } from "../backend/services/legacy-registration-correction.service";
import {
  cancelReviewedUnpaidOrder,
  readOrderCancellationReview,
} from "../backend/services/order-cancellation.service";
import {
  approveOrderSettlement,
  readFulfillmentAuthorization,
} from "../backend/services/order-settlement.service";
import {
  claimStandardPackageKey,
  applyStandardPackageOperation,
} from "../backend/services/standard-package-entitlements.service";
import {
  backupRoot,
  insideBackupRoot,
  newRun,
  saveJson,
} from "./subscription-review/backup.mjs";
import assert from "node:assert/strict";
import { drizzle } from "drizzle-orm/d1";
import { updateTradeCopierSubscription } from "../backend/db";
const pointer = JSON.parse(
  fs.readFileSync(path.join(backupRoot, "latest-backup.json"), "utf8")
);
const source = insideBackupRoot(
  path.join(backupRoot, pointer.directory, "database.sqlite3")
);
const { directory } = newRun("settlement-rehearsal");
const target = path.join(directory, "local-copy.sqlite3");
fs.copyFileSync(source, target);
const db = await createLocalD1Database(target);
try {
  const read = async (sql: string, ...params: any[]) =>
    (
      await db
        .prepare(sql)
        .bind(...params)
        .all<any>()
    ).results;
  const before = {
    wafaa: await read("SELECT * FROM lexaiSubscriptions WHERE userId=165"),
    copier224: await read(
      "SELECT * FROM trade_copier_subscriptions WHERE order_id=224"
    ),
    payment224: await read(
      "SELECT * FROM financial_ledger_entries WHERE order_id=224"
    ),
    migrations: await read("SELECT * FROM schema_migrations"),
  };
  await db.exec(
    fs.readFileSync("database/migrations/151_order_settlements.sql", "utf8")
  );
  const owner = (
    await read(
      "SELECT admin_id FROM finance_owner_assignments WHERE is_active=1"
    )
  )[0]?.admin_id;
  assert(
    owner,
    "An actual recorded owner is required for this private local rehearsal"
  );
  const correction = {
    orderId: 111,
    ledgerId: 14,
    adminId: owner,
    reason: "Owner confirms no money received; old customer account setup only",
    lockedPeriodAcknowledged: false,
  };
  await correctLegacyRegistration(db, correction);
  assert.equal(
    (
      await read(
        "SELECT SUM(base_amount_ils_minor) AS n FROM financial_ledger_entries WHERE order_id=111"
      )
    )[0].n,
    0
  );
  assert.equal(
    (await correctLegacyRegistration(db, correction)).idempotent,
    true
  );
  assert.equal(await readFulfillmentAuthorization(db, 111), null);
  const authority = { operational: true, financeReview: true };
  const review = await readOrderCancellationReview(db, 223, authority);
  assert.equal(review.canCancel, true);
  const cancellation = {
    orderId: 223,
    reason:
      "Reviewed unpaid duplicate request; accepted order224 remains unchanged",
    confirmed: true as const,
    version: review.version,
    actorType: "admin" as const,
    actorId: owner,
    authority,
  };
  await cancelReviewedUnpaidOrder(db, cancellation);
  assert.equal(
    (await cancelReviewedUnpaidOrder(db, cancellation)).idempotent,
    true
  );
  assert.deepEqual(
    await read("SELECT * FROM trade_copier_subscriptions WHERE order_id=224"),
    before.copier224
  );
  assert.deepEqual(
    await read("SELECT * FROM financial_ledger_entries WHERE order_id=224"),
    before.payment224
  );
  assert.deepEqual(
    await read("SELECT * FROM lexaiSubscriptions WHERE userId=165"),
    before.wafaa
  );
  // Synthetic approval of a pending renewal on the LOCAL COPY only; same grant engine.
  const user = (await read("SELECT * FROM users WHERE id=165"))[0],
    now = new Date().toISOString();
  const order = (await read("SELECT * FROM orders WHERE id=221"))[0],
    items = await read(
      "SELECT i.*,p.slug FROM orderItems i JOIN packages p ON p.id=i.packageId WHERE orderId=221"
    );
  await approveOrderSettlement(db, {
    order,
    items,
    decision: {
      receivedIlsMinor: 0,
      adjustmentReason: "Synthetic local complimentary renewal",
      waiveRemainder: true,
      complimentaryConfirmed: true,
    },
    rationale: "Synthetic local gift",
    actorType: "admin",
    actorId: owner,
  });
  assert.equal(
    (
      await read(
        "SELECT COUNT(*) AS n FROM financial_ledger_entries WHERE order_id=221"
      )
    )[0].n,
    0
  );
  await db
    .prepare(
      `INSERT INTO registrationKeys(id,keyCode,email,courseId,packageId,orderId,isActive,isRenewal,entitlementDays,issuanceType,issuancePurpose,activationPolicy,transactionPurpose,createdBy,assignedAt)
 VALUES(900001,'XFLEX-LOCAL-GIFT-REHEARSAL',?,0,2,221,1,1,30,'order','commercial','order_required','renewal',?,?)`
    )
    .bind(user.email, owner, now)
    .run();
  const endBefore = (
    await read("SELECT endDate FROM lexaiSubscriptions WHERE id=88")
  )[0].endDate;
  await claimStandardPackageKey(db, {
    keyId: 900001,
    userId: 165,
    packageId: 2,
    email: user.email,
    kind: "renewal",
    days: 30,
    activatedAt: now,
  });
  await applyStandardPackageOperation(db, 900001, 165, new Date(now));
  await applyStandardPackageOperation(db, 900001, 165, new Date(now));
  const endAfter = (
    await read("SELECT endDate FROM lexaiSubscriptions WHERE id=88")
  )[0].endDate;
  assert.equal(Date.parse(endAfter) - Date.parse(endBefore), 30 * 86400000);
  // A separate synthetic Copier order proves Support cannot bypass approval.
  await db
    .prepare(
      `INSERT INTO orders(id,userId,status,totalAmount,currency,paymentMethod,isUpgrade,transactionPurpose,termsAcceptedAt,termsAcceptedVersion,createdAt,updatedAt)
    VALUES(900002,165,'pending',100000,'ILS','bank_transfer',0,'copier_subscription',?,'v4',?,?)`
    )
    .bind(now, now, now)
    .run();
  await db.exec(
    "INSERT INTO orderItems(orderId,itemType,priceAtPurchase,currency,transactionPurpose) VALUES(900002,'service',100000,'ILS','copier_subscription')"
  );
  await db
    .prepare(
      `INSERT INTO trade_copier_subscriptions(id,user_id,order_id,status,service_key,amount_ils_minor,access_days,created_at,updated_at,created_by_type,created_by_id)
    SELECT 900002,165,900002,'pending_payment',service_key,100000,365,?,?,'admin',? FROM trade_copier_subscriptions WHERE id=39`
    )
    .bind(now, now, owner)
    .run();
  const orm = drizzle(db),
    activation = {
      id: 900002,
      status: "active" as const,
      actorType: "admin" as const,
      actorId: owner,
    };
  await assert.rejects(
    () => updateTradeCopierSubscription(activation, orm),
    /Approve the payment/
  );
  const copierOrder = (await read("SELECT * FROM orders WHERE id=900002"))[0],
    copierItems = await read("SELECT * FROM orderItems WHERE orderId=900002");
  await approveOrderSettlement(db, {
    order: copierOrder,
    items: copierItems,
    decision: {
      receivedIlsMinor: 0,
      waiveRemainder: true,
      complimentaryConfirmed: true,
      adjustmentReason: "Synthetic approved Copier gift",
    },
    rationale: "Synthetic local gift",
    actorType: "admin",
    actorId: owner,
  });
  assert.equal(
    (await updateTradeCopierSubscription(activation, orm))?.status,
    "active"
  );
  assert.equal(
    (
      await read(
        "SELECT count(*) AS n FROM financial_ledger_entries WHERE order_id=900002"
      )
    )[0].n,
    0
  );
  assert.equal((await read("PRAGMA integrity_check"))[0].integrity_check, "ok");
  saveJson(path.join(directory, "verification.json"), {
    verified: true,
    productionMutation: false,
    sourceBackup: pointer.directory,
    correctionNetIlsMinor: 0,
    originalReceiptPreserved: true,
    copier223CancelledOnLocalCopy: true,
    copier224Preserved: true,
    giftCashRows: 0,
    renewalDaysAddedExactlyOnce: 30,
    sourceMigrationCount: before.migrations.length,
  });
  console.log(
    JSON.stringify({
      verified: true,
      directory: path.relative(backupRoot, directory),
      productionMutation: false,
    })
  );
} finally {
  (db as any).close();
}
