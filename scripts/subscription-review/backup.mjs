import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { parse } from "smol-toml";
import {
  ACADEMY_TIME_ZONE,
  formatAcademyDateTime,
} from "../../shared/academyLocale.ts";

export const workspace = fileURLToPath(new URL("../../", import.meta.url));
export const backupRoot = path.join(workspace, "backups", "production");
export const sourceFile = path.join(backupRoot, "source.json");
export const saveJson = (file, data) =>
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
export function insideBackupRoot(file) {
  const resolved = path.resolve(file),
    relative = path.relative(backupRoot, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative))
    throw Error("Backup path must stay inside the private backup directory");
  return resolved;
}
export function sourceConfig() {
  const config = JSON.parse(fs.readFileSync(sourceFile, "utf8"));
  const wrangler = parse(
    fs.readFileSync(path.join(workspace, "wrangler-worker.toml"), "utf8")
  );
  const database = wrangler.env.production.d1_databases.find(
    db => db.binding === "DB"
  );
  if (
    config.databaseId !== database.database_id ||
    config.databaseName !== database.database_name ||
    !String(config.accountId).match(/^[a-f0-9]{32}$/)
  )
    throw Error(
      "Private backup source does not match the production D1 binding"
    );
  return config;
}
export function wranglerPath() {
  const cli = path.join(
    process.env.APPDATA ?? "",
    "npm",
    "node_modules",
    "wrangler",
    "bin",
    "wrangler.js"
  );
  if (!fs.existsSync(cli))
    throw Error("The installed Wrangler CLI is unavailable");
  return cli;
}
export function runWrangler(args, directory, logName) {
  try {
    const value = execFileSync(process.execPath, [wranglerPath(), ...args], {
      cwd: workspace,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 8 * 1024 * 1024,
      env: {
        ...process.env,
        CLOUDFLARE_ACCOUNT_ID: sourceConfig().accountId,
        WRANGLER_SEND_METRICS: "false",
        WRANGLER_LOG_PATH: path.join(directory, "wrangler-private.log"),
      },
    });
    fs.writeFileSync(path.join(directory, logName), value);
    return value;
  } catch (error) {
    fs.writeFileSync(
      path.join(directory, logName),
      String(error.stdout ?? "") + "\n" + String(error.stderr ?? "")
    );
    throw Error(
      "Cloudflare operation failed. Inspect the private log; do not publish it or retry a completed export blindly."
    );
  }
}
export function newRun(kind) {
  const id =
    new Date()
      .toISOString()
      .replaceAll("-", "")
      .replaceAll(":", "")
      .replace(/\.\d{3}Z$/, "Z") +
    "-" +
    kind;
  const directory = insideBackupRoot(path.join(backupRoot, id));
  execFileSync(
    "git",
    [
      "check-ignore",
      "--quiet",
      path.relative(workspace, path.join(directory, "manifest.json")),
    ],
    { cwd: workspace, stdio: "ignore" }
  );
  fs.mkdirSync(directory, { recursive: false });
  return { id, directory };
}
export function exportProductionBackup() {
  const source = sourceConfig(),
    { id, directory } = newRun("backup"),
    startedAt = new Date().toISOString();
  const manifest = {
    formatVersion: 1,
    runId: id,
    kind: "full-database-backup",
    backupStatus: "in_progress",
    reviewStatus: "not_run",
    startedAt,
    businessTimeZone: ACADEMY_TIME_ZONE,
    startedAtPalestine: formatAcademyDateTime(startedAt, "en"),
    source: {
      accountId: source.accountId,
      databaseId: source.databaseId,
      databaseName: source.databaseName,
    },
    scope:
      "Complete D1 SQL schema and data. R2 objects and Worker secrets are not part of a D1 backup.",
    productionMutation: false,
    artifacts: {},
  };
  const manifestFile = path.join(directory, "manifest.json");
  saveJson(manifestFile, manifest);
  const auth = runWrangler(["whoami"], directory, "auth-private.log");
  if (!auth.includes(source.accountId))
    throw Error("The academy Cloudflare account is not authenticated");
  const output = path.join(directory, "database.sql");
  runWrangler(
    [
      "d1",
      "export",
      source.databaseName,
      "--remote",
      "--config",
      "wrangler-worker.toml",
      "--env",
      "production",
      "--output",
      output,
    ],
    directory,
    "export-private.log"
  );
  if (fs.statSync(output).size < 1000)
    throw Error("The export is unexpectedly empty");
  manifest.exportCompletedAt = new Date().toISOString();
  manifest.backupStatus = "exported_not_verified";
  manifest.exportBytes = fs.statSync(output).size;
  saveJson(manifestFile, manifest);
  return { directory, manifest };
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  if (process.argv[2] !== "--export-only")
    throw Error("Use the subscription review coordinator or --export-only");
  const result = exportProductionBackup();
  console.log(
    JSON.stringify({
      exported: true,
      directory: path.relative(workspace, result.directory),
      bytes: result.manifest.exportBytes,
      verificationPending: true,
    })
  );
}
