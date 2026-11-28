import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalD1Database } from "../backend/_core/localD1";
import { closeStaleSupportConversations } from "../backend/services/support-auto-close.service";

const directory = mkdtempSync(join(tmpdir(), "support-close-"));
let database: Awaited<ReturnType<typeof createLocalD1Database>>;
const now = new Date("2026-11-28T20:00:00.000Z");
beforeAll(async () => {
  const { default: Sqlite } = await import("better-sqlite3");
  const sqlite = new Sqlite(join(directory, "fixture.db"));
  sqlite.exec(`CREATE TABLE supportConversations(id INTEGER PRIMARY KEY,userId INTEGER,status TEXT,needsHuman INTEGER DEFAULT 0,needsHumanAt TEXT,updatedAt TEXT,closedAt TEXT,assignedTo INTEGER);
    CREATE TABLE supportMessages(id INTEGER PRIMARY KEY,conversationId INTEGER,senderId INTEGER,senderType TEXT,content TEXT,createdAt TEXT);
    CREATE INDEX idx_messages_conversation ON supportMessages(conversationId,id);
    CREATE INDEX idx_conversation_stale ON supportConversations(status,updatedAt);
    CREATE TABLE schema_migrations(migration_name TEXT UNIQUE,source TEXT,notes TEXT);`);
  sqlite.exec(
    readFileSync("database/migrations/145_support_ai_controls.sql", "utf8")
  );
  sqlite.close();
  database = await createLocalD1Database(join(directory, "fixture.db"));
});
beforeEach(async () => {
  await database.exec(
    "DROP TRIGGER IF EXISTS reject_close; DELETE FROM supportMessages; DELETE FROM supportConversations; DELETE FROM support_ai_control_audit;"
  );
});
afterAll(() => {
  (database as any)?.close();
  rmSync(directory, { recursive: true, force: true });
});
async function seed(count = 1) {
  for (let id = 1; id <= count; id++)
    await database
      .prepare(
        `INSERT INTO supportConversations(id,userId,status,needsHuman,needsHumanAt,updatedAt,assignedTo) VALUES(?,?,'open',1,'2026-11-20T00:00:00.000Z','2026-11-20T00:00:00.000Z',456)`
      )
      .bind(id, id)
      .run();
}
const stats = () =>
  database
    .prepare(
      `SELECT (SELECT count(*) FROM supportConversations WHERE status='closed') AS closed,(SELECT count(*) FROM supportMessages) AS messages`
    )
    .first();
// Inject a genuine change after the snapshot read, just before the first transaction.
function racing(mutate: () => Promise<unknown>) {
  let first = true;
  return new Proxy(database, {
    get(target, key) {
      if (key === "batch")
        return async (statements: any[]) => {
          if (first) {
            first = false;
            await mutate();
          }
          return target.batch(statements);
        };
      const value = (target as any)[key];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

describe("atomic bounded inactivity closure", () => {
  it("closes 144 conversations under the D1 100-parameter limit and cannot repeat", async () => {
    await seed(144);
    let batches = 0;
    const limited = new Proxy(database, {
      get(target, key) {
        if (key === "prepare")
          return (sql: string) => {
            const statement = target.prepare(sql);
            return new Proxy(statement, {
              get(target, key) {
                if (key === "bind")
                  return (...args: any[]) => {
                    expect(args.length).toBeLessThanOrEqual(100);
                    return target.bind(...args);
                  };
                const value = (target as any)[key];
                return typeof value === "function" ? value.bind(target) : value;
              },
            });
          };
        if (key === "batch")
          return (statements: any[]) => {
            expect(statements.length).toBeLessThanOrEqual(50);
            batches++;
            return target.batch(statements);
          };
        const value = (target as any)[key];
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    expect(await closeStaleSupportConversations(limited, 3, now)).toBe(144);
    expect(await stats()).toEqual({ closed: 144, messages: 144 });
    expect(batches).toBe(6);
    expect(await closeStaleSupportConversations(limited, 3, now)).toBe(0);
    expect(
      await database
        .prepare(
          "SELECT needsHuman,assignedTo,aiStateVersion,aiResumeAt FROM supportConversations WHERE id=1"
        )
        .first()
    ).toEqual({
      needsHuman: 1,
      assignedTo: 456,
      aiStateVersion: 1,
      aiResumeAt: null,
    });
    expect(
      (
        await database
          .prepare("SELECT count(*) AS count FROM support_ai_control_audit")
          .first<any>()
      ).count
    ).toBe(144);
  });
  it("bounds one scheduler run and drains the remainder without duplicates", async () => {
    await seed(205);
    expect(await closeStaleSupportConversations(database, 3, now)).toBe(200);
    expect(await closeStaleSupportConversations(database, 3, now)).toBe(5);
    expect(await stats()).toEqual({ closed: 205, messages: 205 });
  });
  it("rolls back the closure and audit when its message insert fails", async () => {
    await seed(2);
    await database.exec(
      `CREATE TRIGGER reject_close BEFORE INSERT ON supportMessages WHEN NEW.conversationId=2 BEGIN SELECT RAISE(ABORT,'synthetic failure'); END;`
    );
    await expect(
      closeStaleSupportConversations(database, 3, now)
    ).rejects.toThrow();
    expect(await stats()).toEqual({ closed: 0, messages: 0 });
    expect(
      (
        await database
          .prepare("SELECT count(*) AS count FROM support_ai_control_audit")
          .first<any>()
      ).count
    ).toBe(0);
  });
  it.each(["client", "support", "admin"])(
    "does not close over a newer %s message before updatedAt catches up",
    async sender => {
      await seed();
      const client = racing(() =>
        database
          .prepare(
            "INSERT INTO supportMessages(conversationId,senderId,senderType,content,createdAt) VALUES(1,123,?,?,?)"
          )
          .bind(sender, "Synthetic new activity", now.toISOString())
          .run()
      );
      expect(await closeStaleSupportConversations(client, 3, now)).toBe(0);
      expect(await stats()).toEqual({ closed: 0, messages: 1 });
    }
  );
  it("preserves a newer staff control decision", async () => {
    await seed();
    expect(
      await closeStaleSupportConversations(
        racing(() =>
          database.exec(
            "UPDATE supportConversations SET aiStateVersion=aiStateVersion+1 WHERE id=1"
          )
        ),
        3,
        now
      )
    ).toBe(0);
  });
  it("does not add an automatic message to a concurrent manual closure at the same timestamp", async () => {
    await seed();
    expect(
      await closeStaleSupportConversations(
        racing(() =>
          database
            .prepare(
              `UPDATE supportConversations SET status='closed',closedAt=?,updatedAt=? WHERE id=1`
            )
            .bind(now.toISOString(), now.toISOString())
            .run()
        ),
        3,
        now
      )
    ).toBe(0);
    expect(await stats()).toEqual({ closed: 1, messages: 0 });
  });
  it("ignores fresh, boundary, malformed and already closed rows", async () => {
    await seed(4);
    await database.exec(
      `UPDATE supportConversations SET updatedAt='2026-11-25T20:00:00.000Z' WHERE id=1;UPDATE supportConversations SET updatedAt='2026-11-28T19:00:00.000Z' WHERE id=2;UPDATE supportConversations SET updatedAt='CURRENT_TIMESTAMP' WHERE id=3;UPDATE supportConversations SET status='closed' WHERE id=4;`
    );
    expect(await closeStaleSupportConversations(database, 3, now)).toBe(0);
    expect(((await stats()) as any).messages).toBe(0);
  });
  it("accepts only an explicit valid inactivity window", async () => {
    await expect(
      closeStaleSupportConversations(database, 0, now)
    ).rejects.toThrow();
    await expect(
      closeStaleSupportConversations(database, 3, new Date("invalid"))
    ).rejects.toThrow();
  });
});
