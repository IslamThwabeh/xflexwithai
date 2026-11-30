import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createLocalD1Database } from "../backend/_core/localD1";
import { LEGAL_VERSION_LINKS } from "../shared/legalDocumentVersions";

describe("legal acceptance evidence migration", () => {
  it("preserves historical evidence and captures each new order/login acceptance atomically", async () => {
    const db = await createLocalD1Database(":memory:");
    try {
      await db.exec(`CREATE TABLE schema_migrations(migration_name TEXT PRIMARY KEY,source TEXT,notes TEXT);
    CREATE TABLE orders(id INTEGER PRIMARY KEY,userId INTEGER,termsAcceptedAt TEXT,termsAcceptedVersion TEXT,status TEXT);
    CREATE TABLE user_terms_acceptances(id INTEGER PRIMARY KEY,user_id INTEGER,terms_version TEXT,accepted_at TEXT,source TEXT);
    INSERT INTO orders VALUES(1,7,'2026-06-12T09:00:00Z','v2','completed');
    INSERT INTO user_terms_acceptances VALUES(1,7,'v2','2026-06-12T09:00:00Z','order_checkout');`);
      await db.exec(
        readFileSync(
          new URL(
            "../database/migrations/148_legal_document_acceptance_evidence.sql",
            import.meta.url
          ),
          "utf8"
        )
      );
      expect(
        await db
          .prepare("SELECT count(*) AS n FROM legal_acceptance_documents")
          .first("n")
      ).toBe(0);
      expect(
        await db
          .prepare("SELECT termsAcceptedVersion FROM orders WHERE id=1")
          .first("termsAcceptedVersion")
      ).toBe("v2");
      await db.exec(`INSERT INTO orders VALUES(2,7,'2026-11-30T18:00:00Z','v3','pending');
    INSERT INTO user_terms_acceptances VALUES(2,7,'v3','2026-11-30T18:01:00Z','login_gate');`);
      const rows = (
        await db
          .prepare(
            "SELECT * FROM legal_acceptance_documents ORDER BY source_kind"
          )
          .all<any>()
      ).results;
      expect(rows).toHaveLength(2);
      expect(
        rows.every(
          r =>
            r.terms_sha256 === LEGAL_VERSION_LINKS.v3.termsSha256 &&
            r.refund_sha256 === LEGAL_VERSION_LINKS.v3.refundSha256
        )
      ).toBe(true);
      expect(rows.find(r => r.source_kind === "order")?.accepted_at).toBe(
        "2026-11-30T18:00:00Z"
      );
      await expect(
        db.exec(
          "UPDATE legal_document_versions SET terms_sha256='changed' WHERE version='v3'"
        )
      ).rejects.toThrow();
      await expect(
        db.exec(
          "DELETE FROM legal_acceptance_documents WHERE source_kind='order'"
        )
      ).rejects.toThrow();
      await expect(
        db.exec("UPDATE orders SET termsAcceptedVersion='v2' WHERE id=2")
      ).rejects.toThrow();
      await expect(
        db.exec(
          "UPDATE user_terms_acceptances SET accepted_at='changed' WHERE id=2"
        )
      ).rejects.toThrow();
      await db.exec("UPDATE orders SET status='completed' WHERE id=2");
      expect(
        await db.prepare("SELECT status FROM orders WHERE id=2").first("status")
      ).toBe("completed");
      await db.exec(
        `CREATE TRIGGER fail_evidence BEFORE INSERT ON legal_acceptance_documents WHEN NEW.source_id=3 BEGIN SELECT RAISE(ABORT,'synthetic failure'); END;`
      );
      await expect(
        db.exec(
          "INSERT INTO orders VALUES(3,7,'2026-11-30T18:02:00Z','v3','pending')"
        )
      ).rejects.toThrow();
      expect(
        await db
          .prepare("SELECT count(*) AS n FROM orders WHERE id=3")
          .first("n")
      ).toBe(0);
    } finally {
      (db as any).close();
    }
  });
});
