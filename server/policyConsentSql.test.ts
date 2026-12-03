import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { D1Database } from "@cloudflare/workers-types";
import { createLocalD1Database } from "../backend/_core/localD1";
import { getDb, getUserTermsAcceptanceStatus, getClientTermsCompliance, getTermsAcceptancesByUser, recordUserTermsAcceptance, getEmailOutboxRecipientBlockReason } from "../backend/db";
import { LEGAL_VERSION_LINKS } from "../shared/legalDocumentVersions";
import { queuePolicyUpdateNotice } from "../backend/services/policy-update-notice.service";

const base = readFileSync(new URL("./fixtures/legalConsentBase.sql", import.meta.url), "utf8");
const migration = readFileSync(new URL("../database/migrations/149_legal_v4_reconsent.sql", import.meta.url), "utf8");
let database: Awaited<ReturnType<typeof createLocalD1Database>>;
const queries: Array<{ sql: string; args: unknown[] }> = [];
const proxy = new Proxy({} as D1Database, { get(_target, key) {
  if (key === "prepare") return (query: string) => {
    const entry = { sql: query, args: [] as unknown[] }; queries.push(entry);
    const original = database.prepare(query);
    return new Proxy(original, { get(target, property) {
      if (property === "bind") return (...args: unknown[]) => { entry.args = args; return original.bind(...args); };
      const value = Reflect.get(target,property);
      return typeof value === "function" ? value.bind(target) : value;
    } });
  };
  const value = (database as any)[key];
  return typeof value === "function" ? value.bind(database) : value;
} });
const rows = async (sql: string) => (await database.prepare(sql).all<any>()).results;
const seedAcceptance = (id: number, version: string, date = "2026-11-30T12:00:00Z") => database.prepare("INSERT INTO user_terms_acceptances(user_id,terms_version,accepted_at,source) VALUES(?,?,?,'login_gate')").bind(id,version,date).run();
const accept = (id = 7) => recordUserTermsAcceptance({ userId: id, termsVersion: "v4", source: "login_gate", ipAddress: "203.0.113.7", userAgent: "Synthetic QA" });

beforeEach(async () => {
  database = await createLocalD1Database(":memory:");
  await database.exec(base);
  const v3 = LEGAL_VERSION_LINKS.v3;
  await database.prepare("INSERT INTO legal_document_versions(version,terms_path,refund_path,terms_sha256,refund_sha256,archived_on) VALUES('v3',?,?,?,?,?)")
    .bind(v3.terms,v3.refund,v3.termsSha256,v3.refundSha256,v3.publishedAt).run();
  await database.exec(`INSERT INTO admin_settings(settingKey,settingValue) VALUES('terms_acceptance_gate_enabled','true');
    INSERT INTO users(id,email,passwordHash,isStaff) VALUES(7,'legacy@example.com','synthetic',0),(8,'older@example.com','synthetic',0),(9,'staff@example.com','synthetic',1),(10,'new@example.com','synthetic',0);
    INSERT INTO admins(id,email,passwordHash) VALUES(1,'owner@example.com','synthetic');`);
  await seedAcceptance(7,"v3");
  await seedAcceptance(8,"v2");
  await getDb({ DB: proxy });
  queries.length = 0;
});
afterEach(() => { (database as any).close(); });

describe("v4 consent through production-shaped SQLite and the actual ORM", () => {
  it("refuses to persist current acceptance before the registry migration", async () => {
    await expect(accept()).rejects.toThrow(/not registered/);
    expect(await rows("SELECT * FROM user_terms_acceptances WHERE terms_version='v4'")).toEqual([]);
  });
  it("preserves all historical acceptances and fingerprints without a backfill", async () => {
    const before = await rows("SELECT * FROM user_terms_acceptances ORDER BY id");
    const fingerprints = await rows("SELECT * FROM legal_acceptance_documents");
    await database.exec(migration);
    expect(await rows("SELECT * FROM user_terms_acceptances ORDER BY id")).toEqual(before);
    expect(await rows("SELECT * FROM legal_acceptance_documents")).toEqual(fingerprints);
    expect((await rows("SELECT version FROM legal_document_versions ORDER BY version")).map(r => r.version)).toEqual(["v3","v4"]);
    await expect(database.exec(migration)).rejects.toThrow();
    expect((await rows("SELECT sql FROM sqlite_master WHERE name='package_key_activation_requires_terms_acceptance'"))[0].sql).toContain("uta.terms_version='v4'");
  });
  it("requires current consent from older and never-purchased accounts, without entitlement scans", async () => {
    await database.exec(migration);
    for (const userId of [7,8,10]) {
      queries.length = 0;
      expect(await getUserTermsAcceptanceStatus(userId)).toMatchObject({ gateEnabled: true, isClient: true, accepted: false, requiresAcceptance: true });
      expect(queries.length).toBe(3); // current lookup, setting lookup, historical fallback
      expect(queries.map(q => q.sql).join("\n")).not.toMatch(/packageSubscriptions|enrollments|registrationKeys|recommendationSubscriptions/);
      for (const query of [...queries]) {
        const plan = await database.prepare(`EXPLAIN QUERY PLAN ${query.sql}`).bind(...query.args).all<any>();
        expect(plan.results.map(row => row.detail).join("\n")).not.toMatch(/SCAN /);
      }
    }
  });
  it("saves one version-bound immutable acceptance on repeated and concurrent submits", async () => {
    await database.exec(migration);
    const saved = await Promise.all([accept(),accept(),accept()]);
    expect(new Set(saved.map(row => row?.id)).size).toBe(1);
    expect((await getTermsAcceptancesByUser(7)).map(row => row.termsVersion)).toEqual(["v4","v3"]);
    const evidence = await rows("SELECT * FROM legal_acceptance_documents WHERE version='v4'");
    expect(evidence).toHaveLength(1);
    expect(evidence[0]).toMatchObject({ user_id: 7, terms_path: "/legal/terms-v4", refund_path: "/legal/refund-v4", terms_sha256: LEGAL_VERSION_LINKS.v4.termsSha256, refund_sha256: LEGAL_VERSION_LINKS.v4.refundSha256, accepted_at: saved[0]?.acceptedAt });
    queries.length = 0;
    expect(await getUserTermsAcceptanceStatus(7)).toMatchObject({ accepted: true, requiresAcceptance: false });
    expect(queries).toHaveLength(2); // steady state: current unique lookup + existing setting
    await expect(database.exec("UPDATE user_terms_acceptances SET terms_version='v3' WHERE terms_version='v4'")).rejects.toThrow();
    await expect(database.exec("DELETE FROM legal_acceptance_documents WHERE version='v4'")).rejects.toThrow();
  });
  it("does not let a later historical import hide current consent in status or admin reporting", async () => {
    await database.exec(migration);
    await accept();
    await seedAcceptance(7,"v1","2099-01-01T00:00:00Z");
    expect((await getUserTermsAcceptanceStatus(7)).accepted).toBe(true);
    const compliance = await getClientTermsCompliance();
    expect(compliance.find(row => row.userId === 7)?.termsAcceptedVersion).toBe("v4");
    expect(compliance.find(row => row.userId === 8)?.termsAcceptedVersion).toBe("v2");
    expect(compliance.find(row => row.userId === 10)?.termsAcceptedAt).toBeNull();
    expect(compliance.find(row => row.userId === 9)).toBeUndefined();
    expect((await getTermsAcceptancesByUser(7))).toHaveLength(3);
    const query = queries.find(q => q.sql.includes("left join"))!;
    const plan = (await database.prepare(`EXPLAIN QUERY PLAN ${query.sql}`).bind(...query.args).all<any>()).results.map(row => row.detail).join("\n");
    expect(plan).toContain("sqlite_autoindex_user_terms_acceptances_1");
    expect(plan).toContain("idx_user_terms_acceptances_user_accepted");
    expect(plan).not.toMatch(/SCAN (?:current|historical|user_terms_acceptances)/);
  });
  it("rolls back acceptance when evidence capture fails, then allows a clean retry", async () => {
    await database.exec(migration);
    await database.exec("CREATE TRIGGER fail_v4_evidence BEFORE INSERT ON legal_acceptance_documents WHEN NEW.version='v4' BEGIN SELECT RAISE(ABORT,'synthetic failure'); END");
    await expect(accept()).rejects.toThrow();
    expect(await rows("SELECT * FROM user_terms_acceptances WHERE terms_version='v4'")).toEqual([]);
    expect((await getUserTermsAcceptanceStatus(7)).requiresAcceptance).toBe(true);
    await database.exec("DROP TRIGGER fail_v4_evidence");
    expect((await accept())?.termsVersion).toBe("v4");
  });
  it("blocks key consumption with v3 alone and permits it only after v4 consent", async () => {
    await database.exec(migration);
    await database.exec("INSERT INTO registrationKeys(id,keyCode,email,courseId,createdBy,packageId) VALUES(1,'SYNTHETIC-KEY','legacy@example.com',1,1,2)");
    await expect(database.exec("UPDATE registrationKeys SET activatedAt='2026-12-03T13:00:00Z' WHERE id=1")).rejects.toThrow(/package_key_terms/);
    expect((await rows("SELECT activatedAt FROM registrationKeys WHERE id=1"))[0].activatedAt).toBeNull();
    await accept();
    await database.exec("UPDATE registrationKeys SET activatedAt='2026-12-03T13:00:00Z' WHERE id=1");
    expect((await rows("SELECT activatedAt FROM registrationKeys WHERE id=1"))[0].activatedAt).toBe("2026-12-03T13:00:00Z");
    const plan = await database.prepare("EXPLAIN QUERY PLAN SELECT 1 FROM users u WHERE u.email=lower(trim(?)) AND (u.isStaff=1 OR EXISTS(SELECT 1 FROM user_terms_acceptances uta WHERE uta.user_id=u.id AND uta.terms_version='v4'))").bind("legacy@example.com").all<any>();
    expect(plan.results.map(row => row.detail).join("\n")).not.toMatch(/SCAN /);
  });
});

describe("one-off notice queue through production-shaped SQL", () => {
  it("queues each eligible address once and preserves normal queue state on a retry", async () => {
    await database.exec(migration);
    await database.exec("INSERT INTO users(id,email,passwordHash) VALUES(11,'owner@example.com','synthetic'),(12,'disabled@example.com','synthetic'); UPDATE users SET login_blocked_at='now' WHERE id=12");
    const first = await queuePolicyUpdateNotice(proxy);
    expect(first).toMatchObject({ selected: 3, inserted: 3, skipped: { staff: 2, disabled: 1 } });
    const insertion = queries.find(query => query.sql.startsWith("INSERT INTO email_outbox"))!;
    const insertionPlan = (await database.prepare(`EXPLAIN QUERY PLAN ${insertion.sql}`).bind(...insertion.args).all<any>()).results.map(row => row.detail).join("\n");
    expect(insertionPlan).toContain("INTEGER PRIMARY KEY");
    expect(insertionPlan).toContain("admins_email_unique");
    expect(insertionPlan).not.toMatch(/SCAN /);
    expect((await queuePolicyUpdateNotice(database)).inserted).toBe(0);
    expect(await database.prepare("SELECT count(*) AS total FROM email_outbox WHERE batchId=?").bind("policy-update:v4").first("total")).toBe(3);
    const batchCountPlan = (await database.prepare("EXPLAIN QUERY PLAN SELECT count(*) AS total FROM email_outbox WHERE batchId=?").bind("policy-update:v4").all<any>()).results.map(row => row.detail).join("\n");
    expect(batchCountPlan).toContain("idx_email_outbox_batch");
    expect(batchCountPlan).not.toMatch(/SCAN /);
    const outbox = await rows("SELECT * FROM email_outbox ORDER BY recipientUserId");
    expect(outbox.map(row => row.recipientUserId)).toEqual([7,8,10]);
    expect(outbox.every(row => row.status === "pending" && row.deliveryClass === "bulk" && row.emailCategory === "transactional" && row.attempts === 0)).toBe(true);
    await database.exec("UPDATE email_outbox SET status='sent',attempts=1 WHERE recipientUserId=7");
    expect((await queuePolicyUpdateNotice(database)).inserted).toBe(0);
    expect((await rows("SELECT status,attempts FROM email_outbox WHERE recipientUserId=7"))[0]).toEqual({ status: "sent", attempts: 1 });
    expect(await getEmailOutboxRecipientBlockReason(outbox[0])).toBeNull();
    await database.exec("UPDATE users SET isStaff=1 WHERE id=7");
    expect(await getEmailOutboxRecipientBlockReason(outbox[0])).toBe("recipient_account_disabled");
    await database.exec("UPDATE users SET email='changed@example.com' WHERE id=8");
    expect(await getEmailOutboxRecipientBlockReason(outbox[1])).toBe("recipient_changed");
    await database.exec("DELETE FROM users WHERE id=10");
    expect(await getEmailOutboxRecipientBlockReason(outbox[2])).toBe("recipient_account_missing");
  });
  it("does not queue before the exact registry and active gate are ready", async () => {
    await expect(queuePolicyUpdateNotice(database)).rejects.toThrow(/verified/);
    await database.exec(migration);
    await database.exec("UPDATE admin_settings SET settingValue='false' WHERE settingKey='terms_acceptance_gate_enabled'");
    await expect(queuePolicyUpdateNotice(database)).rejects.toThrow(/verified/);
    expect(await rows("SELECT * FROM email_outbox")).toEqual([]);
  });
});
