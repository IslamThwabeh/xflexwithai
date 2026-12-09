import { readFileSync } from "node:fs";
import { createLocalD1Database } from "../../backend/_core/localD1";
export async function lexaiDatabase() {
  const database = await createLocalD1Database(":memory:");
  await database.exec(
    readFileSync(
      new URL("./timed-service-fulfillment-base.sql", import.meta.url),
      "utf8"
    )
  );
  const initial = readFileSync(
    new URL("../../database/0000_salty_turbo.sql", import.meta.url),
    "utf8"
  );
  const messages = initial.match(
    /CREATE TABLE `lexaiMessages` \([\s\S]*?\n\);/
  )?.[0];
  if (!messages) throw Error("Physical baseline LexAI DDL missing");
  await database.exec(messages);
  await database.exec(`CREATE TABLE schema_migrations(migration_name TEXT PRIMARY KEY,source TEXT,notes TEXT);
 CREATE INDEX idx_lexai_messages_user_created_id ON lexaiMessages(userId,createdAt DESC,id DESC);
 INSERT INTO users(id,email,passwordHash) VALUES(42,'synthetic42@example.invalid','offline'),(43,'synthetic43@example.invalid','offline');
 INSERT INTO lexaiSubscriptions(id,userId,isActive,isPaused,isPendingActivation,paymentStatus,startDate,endDate,paymentAmount,messagesUsed)
 VALUES(1,42,1,0,0,'completed','2026-01-01T00:00:00Z','2099-01-01T00:00:00Z',0,7),(2,43,1,0,0,'completed','2026-01-01T00:00:00Z','2099-01-01T00:00:00Z',0,0);`);
  await database.exec(
    readFileSync(
      new URL(
        "../../database/migrations/030_lexai_support_cases.sql",
        import.meta.url
      ),
      "utf8"
    )
  );
  await database.exec(
    readFileSync(
      new URL(
        "../../database/migrations/152_lexai_analysis_requests.sql",
        import.meta.url
      ),
      "utf8"
    )
  );
  return database;
}
