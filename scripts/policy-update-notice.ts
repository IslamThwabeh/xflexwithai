import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import type { D1Database } from "@cloudflare/workers-types";
import { CURRENT_TERMS_VERSION } from "../shared/legal";
import { LEGAL_VERSION_LINKS } from "../shared/legalDocumentVersions";
import {
  POLICY_UPDATE_CAMPAIGN,
  buildPolicyUpdateNotice,
} from "../shared/policyUpdateNotice";
import {
  preparePolicyUpdateNotice,
  queuePolicyUpdateNotice,
} from "../backend/services/policy-update-notice.service";

/** SQL parameters are rendered only for Wrangler's CLI boundary. No shell is
 * involved, and replacements cannot recursively interpret a parameter's '?'. */
export function bindNoticeSql(sql: string, params: unknown[]) {
  let index = 0;
  const bound = sql.replace(/\?/g, () => {
    if (index >= params.length) throw new Error("Missing SQL parameter");
    const value = params[index++];
    if (value === null) return "NULL";
    if (typeof value === "number" && Number.isFinite(value))
      return String(value);
    if (typeof value !== "string") throw new Error("Unsupported SQL parameter");
    return `'${value.replaceAll("'", "''")}'`;
  });
  if (index !== params.length) throw new Error("Unused SQL parameter");
  return bound;
}

/** Remote file imports may print progress before their JSON even with --json.
 * Decode only a complete successful result array; never mistake a banner for
 * failure and blindly recreate a campaign that was already partially queued. */
export function parseNoticeWranglerOutput(output: string): any[] {
  const candidates = [output, ...Array.from(output.matchAll(/^\s*\[/gm), match => output.slice(match.index))];
  for (const candidate of candidates) {
    try {
      const result = JSON.parse(candidate);
      if (Array.isArray(result) && result.length > 0 && result.every(row => row?.success === true)) return result;
    } catch { /* Try the next line-start JSON array after progress output. */ }
  }
  throw new Error("No successful Wrangler notice result was returned");
}

export async function runPolicyNotice(mode: "preview" | "enqueue" | "status") {
  const directory = path.resolve("output/policy-update-notice-v4");
  fs.mkdirSync(directory, { recursive: true });
  const cli = path.resolve(
    process.env.APPDATA ?? "",
    "npm/node_modules/wrangler/bin/wrangler.js"
  );
  if (!fs.existsSync(cli))
    throw new Error("The reviewed Wrangler CLI is unavailable");
  const runSql = (sql: string, mutation = false) => {
    if (
      mutation &&
      (mode !== "enqueue" || !/^INSERT INTO email_outbox\b/i.test(sql.trim()))
    )
      throw new Error("Outside the notice queue write scope");
    if (!mutation && !/^SELECT\b/i.test(sql.trim()))
      throw new Error("Only reviewed notice reads are allowed");
    const sqlFile = mutation
      ? path.join(directory, `queue-${randomUUID()}.sql`)
      : null;
    try {
      if (sqlFile) fs.writeFileSync(sqlFile, sql, "utf8");
      const output = execFileSync(
        process.execPath,
        [
          cli,
          "d1",
          "execute",
          "xflexwithai-db",
          "--remote",
          "--config",
          "wrangler-worker.toml",
          "--env",
          "production",
          "--json",
          ...(sqlFile ? ["--file", sqlFile] : ["--command", sql]),
        ],
        {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
          maxBuffer: 8 * 1024 * 1024,
          env: {
            ...process.env,
            CI: "true",
            WRANGLER_SEND_METRICS: "false",
            WRANGLER_LOG_PATH: path.join(directory, "wrangler-private.log"),
          },
        }
      );
      return parseNoticeWranglerOutput(output);
    } catch {
      // Do not echo SQL bodies, recipient addresses, or raw provider/CLI errors.
      throw new Error(
        "Notice database operation failed; inspect the private Wrangler log"
      );
    } finally {
      if (sqlFile) fs.rmSync(sqlFile, { force: true });
    }
  };
  const statement = (sql: string, params: unknown[] = []) => ({
    sql,
    params,
    bind: (...values: unknown[]) => statement(sql, values),
    all: async () => runSql(bindNoticeSql(sql, params))[0],
    first: async (column?: string) => {
      const row = runSql(bindNoticeSql(sql, params))[0]?.results?.[0] ?? null;
      return row && column ? row[column] : row;
    },
  });
  const database = {
    prepare: statement,
    batch: async (statements: ReturnType<typeof statement>[]) =>
      runSql(
        statements
          .map(item => bindNoticeSql(item.sql, item.params) + ";")
          .join("\n"),
        true
      ),
  } as unknown as D1Database;
  if (mode === "enqueue") {
    // Never announce a substantive update before its exact public documents
    // are reachable. The release operator also verifies Worker and UI version.
    const links = LEGAL_VERSION_LINKS[CURRENT_TERMS_VERSION];
    for (const kind of ["terms", "refund"] as const) {
      const response = await fetch(`https://xflexacademy.com${links[kind]}`, {
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error("Current public policies are not live");
      const hash = createHash("sha256")
        .update(Buffer.from(await response.arrayBuffer()))
        .digest("hex");
      if (hash !== links[kind === "terms" ? "termsSha256" : "refundSha256"])
        throw new Error("Published policy fingerprint mismatch");
    }
    const countQueued = async () => Number(await database.prepare("SELECT count(*) AS total FROM email_outbox WHERE batchId=?").bind(POLICY_UPDATE_CAMPAIGN).first("total"));
    const before = await countQueued();
    const queued = await queuePolicyUpdateNotice(database);
    // Wrangler file imports can return aggregate metadata rather than a change
    // count per INSERT. Reconcile the durable batch instead of trusting that shape.
    const totalQueued = await countQueued();
    const result = { ...queued, inserted: totalQueued - before, totalQueued };
    fs.writeFileSync(
      path.join(directory, "queue-summary.json"),
      JSON.stringify(result, null, 2)
    );
    return result;
  }
  if (mode === "status") {
    const results = await database
      .prepare(
        "SELECT status,count(*) AS recipients FROM email_outbox WHERE batchId=? GROUP BY status"
      )
      .bind(POLICY_UPDATE_CAMPAIGN)
      .all();
    return {
      campaign: POLICY_UPDATE_CAMPAIGN,
      outbox: results.results,
      queuedAndSentDoNotProveInboxDelivery: true,
    };
  }
  const plan = await preparePolicyUpdateNotice(database);
  const message = buildPolicyUpdateNotice();
  fs.writeFileSync(path.join(directory, "notice.html"), message.html);
  fs.writeFileSync(path.join(directory, "notice.txt"), message.text);
  return {
    campaign: POLICY_UPDATE_CAMPAIGN,
    selectedBeforeProviderSuppressions: plan.recipients.length,
    skipped: plan.skipped,
    productionWrites: 0,
  };
}

// Importing this module for SQL safety tests never runs a remote operation.
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const mode = process.argv[2] ?? "preview";
  if (!["preview", "enqueue", "status"].includes(mode))
    throw new Error("Use preview, enqueue or status");
  if (
    mode === "enqueue" &&
    !process.argv.includes(`--confirm-version=${CURRENT_TERMS_VERSION}`)
  )
    throw new Error(
      "Explicit current-version release confirmation is required"
    );
  runPolicyNotice(mode as "preview" | "enqueue" | "status")
    .then(result => console.log(JSON.stringify(result)))
    .catch(error => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
