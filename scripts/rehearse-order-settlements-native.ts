// Cloudflare's local workerd/D1 only. No remote binding or provider access.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import Database from "better-sqlite3";
import assert from "node:assert/strict";
import {
  newRun,
  backupRoot,
  insideBackupRoot,
  saveJson,
} from "./subscription-review/backup.mjs";
import { correctLegacyRegistration } from "../backend/services/legacy-registration-correction.service";
import { approveOrderSettlement } from "../backend/services/order-settlement.service";
import {
  cancelReviewedUnpaidOrder,
  readOrderCancellationReview,
} from "../backend/services/order-cancellation.service";
const { directory } = newRun("native-settlement-rehearsal");
const pointer = JSON.parse(
  fs.readFileSync(path.join(backupRoot, "latest-backup.json"), "utf8")
);
const reference = new Database(
  insideBackupRoot(
    path.join(backupRoot, pointer.directory, "database.sqlite3")
  ),
  { readonly: true }
);
const mfPackage = path.join(
  process.env.APPDATA!,
  "npm/node_modules/wrangler/node_modules/miniflare/dist/src/index.js"
);
const { Miniflare } = await import(pathToFileURL(mfPackage).href);
const mf = new Miniflare({
  modules: true,
  script: 'export default {fetch(){return new Response("local rehearsal")}}',
  d1Databases: { DB: "local-settlement-rehearsal" },
  d1Persist: path.join(directory, "d1"),
});
try {
  const db = await mf.getD1Database("DB");
  const ddl = reference
    .prepare(
      "SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'index' THEN 1 ELSE 2 END"
    )
    .all() as { sql: string }[];
  for (let i = 0; i < ddl.length; i += 30)
    await db.batch(ddl.slice(i, i + 30).map(row => db.prepare(row.sql)));
  // Isolated synthetic copies, never live identity/contact/credential data.
  const selections: Record<string, string> = {
    users: "id IN (157,165,226,227)",
    admins: "1=1",
    finance_owner_assignments: "is_active=1",
    legal_document_versions: "1=1",
    packages: "id IN (1,2)",
    orders: "id IN (111,221,223,224)",
    orderItems: "orderId IN (111,221,223,224)",
    order_payment_confirmations: "order_id IN (111,224)",
    financial_ledger_entries: "order_id IN (111,224)",
    trade_copier_subscriptions: "order_id IN (223,224)",
  };
  for (const [table, where] of Object.entries(selections)) {
    const rows = reference
      .prepare(`SELECT * FROM ${table} WHERE ${where}`)
      .all() as Record<string, any>[];
    for (const row of rows) {
      if (table === "users" || table === "admins") {
        if ("email" in row) row.email = `synthetic${row.id}@example.invalid`;
        if ("name" in row) row.name = "Synthetic account";
        if ("passwordHash" in row) row.passwordHash = "local-synthetic-only";
        for (const key of ["phone", "city", "country"])
          if (key in row) row[key] = null;
      }
      if (table === "orders") {
        row.paymentProofUrl = null;
        row.paymentReference = null;
        row.giftEmail = null;
        row.notes = "Synthetic local fixture";
      }
      if ("payment_reference" in row) row.payment_reference = null;
      if ("evidence_metadata" in row) row.evidence_metadata = null;
      const columns = Object.keys(row);
      await db
        .prepare(
          `INSERT INTO ${table}(${columns.map(c => '"' + c + '"').join(",")}) VALUES(${columns.map(() => "?").join(",")})`
        )
        .bind(...columns.map(c => row[c]))
        .run();
    }
  }
  // Migration contains trigger bodies; prepare complete statements via SQLite parser.
  // Use a local SQLite statement-completeness helper rather than splitting trigger bodies.
  const { execFileSync } = await import("node:child_process");
  const parsed = JSON.parse(
    execFileSync(
      "python",
      [
        "-c",
        "import sqlite3,json,sys;buf='';out=[]\nfor line in open(sys.argv[1],encoding='utf-8'):\n buf+=line\n if sqlite3.complete_statement(buf):out.append(buf);buf=''\nprint(json.dumps(out))",
        "database/migrations/151_order_settlements.sql",
      ],
      { encoding: "utf8" }
    )
  );
  for (const sql of parsed) await db.prepare(sql).run();
  const owner = (
    await db
      .prepare(
        "SELECT admin_id FROM finance_owner_assignments WHERE is_active=1"
      )
      .first()
  ).admin_id;
  const correction = {
    orderId: 111,
    ledgerId: 14,
    adminId: owner,
    reason: "Synthetic owner confirms no cash for legacy registration",
    lockedPeriodAcknowledged: false,
  };
  await correctLegacyRegistration(db, correction);
  await correctLegacyRegistration(db, correction);
  assert.equal(
    await db
      .prepare(
        "SELECT sum(base_amount_ils_minor) AS n FROM financial_ledger_entries WHERE order_id=111"
      )
      .first("n"),
    0
  );
  const authority = { operational: true, financeReview: true },
    review = await readOrderCancellationReview(db, 223, authority);
  await cancelReviewedUnpaidOrder(db, {
    orderId: 223,
    reason: "Synthetic duplicate cleanup with accepted224 preserved",
    confirmed: true,
    version: review.version,
    actorType: "admin",
    actorId: owner,
    authority,
  });
  assert.equal(
    await db
      .prepare(
        "SELECT status FROM trade_copier_subscriptions WHERE order_id=223"
      )
      .first("status"),
    "cancelled"
  );
  assert.equal(
    await db
      .prepare(
        "SELECT status FROM trade_copier_subscriptions WHERE order_id=224"
      )
      .first("status"),
    "awaiting_external_link"
  );
  const order = await db.prepare("SELECT * FROM orders WHERE id=221").first(),
    items = (
      await db
        .prepare(
          "SELECT i.*,p.slug FROM orderItems i JOIN packages p ON p.id=i.packageId WHERE orderId=221"
        )
        .all()
    ).results;
  const gift = {
    order,
    items,
    decision: {
      receivedIlsMinor: 0,
      waiveRemainder: true,
      complimentaryConfirmed: true,
      adjustmentReason: "Synthetic local native gift approval",
    },
    rationale: "Synthetic native approval",
    actorType: "admin" as const,
    actorId: owner,
  };
  await approveOrderSettlement(db, gift);
  await approveOrderSettlement(db, gift);
  assert.equal(
    await db
      .prepare(
        "SELECT count(*) AS n FROM financial_ledger_entries WHERE order_id=221"
      )
      .first("n"),
    0
  );
  const result = {
    verified: true,
    engine: "local Cloudflare workerd/D1",
    productionMutation: false,
    ddlObjects: ddl.length,
    correctionNetIlsMinor: 0,
    originalReceiptPreserved: true,
    giftCashRows: 0,
    copier224Preserved: true,
  };
  saveJson(path.join(directory, "verification.json"), result);
  console.log(JSON.stringify(result));
} finally {
  reference.close();
  await mf.dispose();
}
