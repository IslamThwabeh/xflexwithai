// Local operator commands. No cron, account mutation, deployment or messages.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createGzip, createGunzip } from "node:zlib";
import { pipeline } from "node:stream/promises";
import { Writable } from "node:stream";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  ACADEMY_TIME_ZONE,
  formatAcademyDateTime,
} from "../shared/academyLocale.ts";
import {
  workspace,
  backupRoot,
  insideBackupRoot,
  saveJson,
  newRun,
  exportProductionBackup,
  sourceConfig,
} from "./subscription-review/backup.mjs";
import {
  localSnapshot,
  remoteSnapshot,
  writeSnapshot,
  readPrevious,
  updatePointer,
  queryArchive,
  digest,
} from "./subscription-review/capture.mjs";
import { analyzeSnapshot } from "./subscription-review/analyze.mjs";

async function hashStream(stream) {
  const hash = crypto.createHash("sha256");
  for await (const chunk of stream) hash.update(chunk);
  return hash.digest("hex");
}
async function finishBackup(directory) {
  directory = insideBackupRoot(directory);
  const manifestFile = path.join(directory, "manifest.json"),
    manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  if (manifest.backupStatus === "verified" && manifest.snapshot)
    throw Error(
      "This backup is already verified and reviewed; run review for a fresh check"
    );
  if (
    manifest.source.databaseId !== sourceConfig().databaseId ||
    !["exported_not_verified", "verified"].includes(manifest.backupStatus)
  )
    throw Error("Not an eligible completed production export");
  const sql = path.join(directory, "database.sql"),
    database = path.join(directory, "database.sqlite3"),
    verificationFile = path.join(directory, "restore-verification.json");
  if (!fs.existsSync(verificationFile)) {
    execFileSync(
      "python",
      [
        path.join(workspace, "scripts/subscription-review/restore.py"),
        sql,
        database,
        verificationFile,
      ],
      {
        cwd: workspace,
        stdio: ["ignore", "pipe", "pipe"],
        maxBuffer: 1024 * 1024,
      }
    );
  }
  const verification = JSON.parse(fs.readFileSync(verificationFile, "utf8"));
  if (
    !verification.verified ||
    verification.integrityCheck !== "ok" ||
    Object.keys(verification.foreignKeyViolationCounts).length
  )
    throw Error(
      "Restoration verification failed or foreign-key violations require review"
    );
  const sqlHash = await hashStream(fs.createReadStream(sql));
  if (sqlHash !== verification.sqlSha256)
    throw Error("SQL no longer matches the tested restoration");
  const archive = path.join(directory, "database.sql.gz");
  if (!fs.existsSync(archive))
    await pipeline(
      fs.createReadStream(sql),
      createGzip({ level: 6 }),
      fs.createWriteStream(archive, { flags: "wx" })
    );
  const unpackedHash = crypto.createHash("sha256");
  await pipeline(
    fs.createReadStream(archive),
    createGunzip(),
    new Writable({
      write(chunk, encoding, callback) {
        unpackedHash.update(chunk);
        callback();
      },
    })
  );
  if (unpackedHash.digest("hex") !== sqlHash)
    throw Error("Full backup archive verification failed");
  const artifacts = {};
  for (const name of [
    "database.sql",
    "database.sql.gz",
    "database.sqlite3",
    "restore-verification.json",
  ]) {
    const file = path.join(directory, name);
    artifacts[name] = {
      bytes: fs.statSync(file).size,
      sha256: await hashStream(fs.createReadStream(file)),
    };
  }
  manifest.backupStatus = "verified";
  manifest.verifiedAt = new Date().toISOString();
  manifest.artifacts = artifacts;
  manifest.verification = {
    integrityCheck: "ok",
    foreignKeyViolations: 0,
    tables: Object.keys(verification.tableCounts).length,
    schemaMigrations: verification.schemaMigrationCount,
  };
  // Save the backup result independently: a later review failure must not erase it.
  saveJson(manifestFile, manifest);
  updatePointer("latest-backup.json", {
    directory: path.relative(backupRoot, directory),
    manifest: "manifest.json",
    verifiedAt: manifest.verifiedAt,
    artifacts,
  });
  return { directory, manifest, snapshot: localSnapshot(database, manifest) };
}
function reportText(report) {
  const lines = [
    `Subscription review: ${report.status}`,
    `Captured: ${formatAcademyDateTime(report.capturedAt, "en")} (${ACADEMY_TIME_ZONE})`,
    `Previous: ${report.previousCapturedAt ?? "First baseline"}`,
    `Customers: ${report.customers}; LexAI: ${report.serviceRecords.lexai}; Recommendations: ${report.serviceRecords.recommendations}`,
    `High-priority findings: ${report.highPriority}; review candidates: ${report.reviewRequired}; changed subscriptions: ${report.changes.length}`,
    report.conclusionScope,
    "",
    "Findings:",
  ];
  for (const f of report.findings)
    lines.push(
      `[${f.severity}] ${f.code} | ${f.scope} #${f.id} | user ${f.userId ?? "-"} | ${f.message}`
    );
  if (!report.findings.length)
    lines.push("No discrepancies detected by the implemented checks.");
  lines.push(
    "",
    "Expiries within seven days (ordinary upcoming expiry is not itself an error):"
  );
  for (const item of report.watch)
    lines.push(
      `${item.service} #${item.subscriptionId} | ${item.name} | ${formatAcademyDateTime(item.endDate, "en")} Palestine`
    );
  lines.push(
    "",
    "Coverage and limitations:",
    ...report.coverage.map(item => "- " + item)
  );
  return lines.join("\n") + "\n";
}
async function main() {
  const [command, arg] = process.argv.slice(2);
  if (!["backup", "finish-backup", "review"].includes(command))
    throw Error(
      "Usage: node scripts/subscription-review.mjs backup | review | finish-backup <private-directory>"
    );
  if (command === "finish-backup" && !arg)
    throw Error("A completed private export directory is required");
  const lock = insideBackupRoot(path.join(backupRoot, ".review.lock"));
  const lockFd = fs.openSync(lock, "wx");
  fs.writeFileSync(
    lockFd,
    JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() })
  );
  let directory;
  try {
    const prior = readPrevious();
    let manifest, snapshot;
    if (command === "review") {
      ({ directory } = newRun("review"));
      manifest = {
        formatVersion: 1,
        kind: "account-review",
        reviewStatus: "in_progress",
        productionMutation: false,
        startedAt: new Date().toISOString(),
      };
      saveJson(path.join(directory, "manifest.json"), manifest);
      snapshot = await remoteSnapshot(directory);
    } else {
      const existing =
        command === "backup"
          ? exportProductionBackup().directory
          : path.resolve(arg);
      ({ directory, manifest, snapshot } = await finishBackup(existing));
    }
    const report = analyzeSnapshot(snapshot, prior?.snapshot ?? null);
    const snapshotArtifact = writeSnapshot(directory, snapshot);
    report.provenance = {
      querySha256: queryArchive(directory,snapshot),
      ruleSha256: digest(
        fs.readFileSync(
          path.join(workspace, "scripts/subscription-review/analyze.mjs")
        )
      ),
      snapshot: snapshotArtifact,
      previousSnapshot: prior?.reference.snapshot ?? null,
    };
    saveJson(path.join(directory, "review.json"), report);
    fs.writeFileSync(path.join(directory, "review.txt"), reportText(report));
    manifest.reviewStatus = report.status;
    manifest.reviewedAt = report.generatedAt;
    manifest.snapshot = snapshotArtifact;
    manifest.report = {
      path: "review.json",
      sha256: digest(fs.readFileSync(path.join(directory, "review.json"))),
    };
    saveJson(path.join(directory, "manifest.json"), manifest);
    updatePointer("latest.json", {
      directory: path.relative(backupRoot, directory),
      snapshot: snapshotArtifact,
      report: manifest.report,
      status: report.status,
    });
    console.log(
      JSON.stringify({
        directory: path.relative(workspace, directory),
        backupStatus: manifest.backupStatus ?? null,
        status: report.status,
        capturedAt: report.capturedAt,
        customers: report.customers,
        serviceRecords: report.serviceRecords,
        highPriority: report.highPriority,
        reviewRequired: report.reviewRequired,
        changedSubscriptions: report.changes.length,
      })
    );
  } catch (error) {
    if (directory)
      saveJson(path.join(directory, "failure.json"), {
        failedAt: new Date().toISOString(),
        error: error.message,
        currentAssuranceAvailable: false,
      });
    throw error;
  } finally {
    fs.closeSync(lockFd);
    fs.unlinkSync(lock);
  }
}
if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url))
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
