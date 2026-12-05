import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { gzipSync, gunzipSync } from "node:zlib";
import {
  projections,
  settlementProjection,
  assertProjectionShape,
  sanitizeAdministrativeEvidence,
} from "./projections.mjs";
import {
  backupRoot,
  insideBackupRoot,
  sourceConfig,
  runWrangler,
  saveJson,
} from "./backup.mjs";

export const digest = bytes =>
  crypto.createHash("sha256").update(bytes).digest("hex");
export function queryArchive(directory, snapshot) {
  const text = [
    ...projections,
    ...(snapshot?.tables.settlements ? [settlementProjection] : []),
  ]
    .map(p => `-- ${p.name}: ${p.grain}\n${p.sql};`)
    .join("\n\n");
  fs.writeFileSync(path.join(directory, "queries.sql"), text);
  return digest(text);
}
export function localSnapshot(database, manifest) {
  const db = new DatabaseSync(database, { readOnly: true });
  try {
    db.exec("PRAGMA query_only=ON; BEGIN");
    const snapshot = {
      formatVersion: 1,
      capturedAt: manifest.exportCompletedAt,
      source: sourceConfig(),
      capture: {
        method: "verified-full-export",
        intervalStart: manifest.startedAt,
        intervalEnd: manifest.exportCompletedAt,
      },
      tables: {},
    };
    const selected = [
      ...projections,
      ...(db
        .prepare(
          "SELECT 1 FROM sqlite_master WHERE name='order_settlements' AND type='table'"
        )
        .get()
        ? [settlementProjection]
        : []),
    ];
    for (const p of selected)
      snapshot.tables[p.name] = db
        .prepare(p.sql)
        .all()
        .map(row => ({ ...row }));
    assertProjectionShape(snapshot);
    return sanitizeAdministrativeEvidence(snapshot);
  } finally {
    db.close();
  }
}
export async function remoteSnapshot(directory) {
  const source = sourceConfig();
  if (!Number.isFinite(Date.parse(source.operationsRequiredSince)))
    throw Error("Missing recorded entitlement-operation rollout boundary");
  const auth = runWrangler(["whoami"], directory, "auth-private.log");
  if (!auth.includes(source.accountId))
    throw Error("The academy Cloudflare account is not authenticated");
  const config = fs.readFileSync(
    path.join(
      process.env.APPDATA,
      "xdg.config",
      ".wrangler",
      "config",
      "default.toml"
    ),
    "utf8"
  );
  const token = config.match(/^oauth_token\s*=\s*"([^"]+)"/m)?.[1];
  if (!token)
    throw Error("Cloudflare authentication unavailable; log in using Wrangler");
  const stamp = "SELECT strftime('%Y-%m-%dT%H:%M:%fZ','now') AS capturedAt";
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${source.accountId}/d1/database/${source.databaseId}/query`;
  const capability = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      sql: "SELECT name FROM sqlite_master WHERE name='order_settlements' AND type='table'",
    }),
    signal: AbortSignal.timeout(45000),
  });
  const capabilityData = await capability.json();
  if (
    !capability.ok ||
    !capabilityData.success ||
    capabilityData.result[0]?.meta?.rows_written !== 0 ||
    capabilityData.result[0]?.meta?.changed_db !== false
  )
    throw Error("Schema capability verification failed");
  const selected = [
    ...projections,
    ...(capabilityData.result[0].results.length ? [settlementProjection] : []),
  ];
  const sql = [stamp, ...selected.map(p => p.sql), stamp];
  if (sql.some(query => !/^SELECT\b/.test(query) || query.includes(";")))
    throw Error("Snapshot accepts only the fixed single SELECT projections");
  const startedAt = new Date().toISOString();
  const response = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${source.accountId}/d1/database/${source.databaseId}/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ batch: sql.map(sql => ({ sql, params: [] })) }),
      signal: AbortSignal.timeout(60_000),
    }
  );
  const body = await response.json();
  if (!response.ok || !body.success)
    throw Error(
      `Fresh Cloudflare SELECT snapshot failed (HTTP ${response.status}); no current assurance is available`
    );
  const results = body.result;
  if (
    !Array.isArray(results) ||
    results.length !== sql.length ||
    results.some(
      r =>
        r.success !== true ||
        !Array.isArray(r.results) ||
        r.meta?.rows_written !== 0 ||
        r.meta?.changed_db !== false
    )
  )
    throw Error("Incomplete or non-read-only snapshot response");
  const snapshot = {
    formatVersion: 1,
    capturedAt: results.at(-1).results[0]?.capturedAt,
    source,
    capture: {
      method: "remote-select-batch",
      startedAt,
      completedAt: new Date().toISOString(),
      databaseFirstReadAt: results[0].results[0]?.capturedAt,
      queryMeta: results.map(r => r.meta),
    },
    tables: {},
  };
  for (const [i, p] of selected.entries())
    snapshot.tables[p.name] = results[i + 1].results;
  if (
    Date.parse(snapshot.capturedAt) -
      Date.parse(snapshot.capture.databaseFirstReadAt) >
    60_000
  )
    throw Error("Snapshot capture interval is too wide");
  assertProjectionShape(snapshot);
  return sanitizeAdministrativeEvidence(snapshot);
}
export function writeSnapshot(directory, snapshot) {
  const bytes = Buffer.from(JSON.stringify(snapshot)),
    compressed = gzipSync(bytes);
  if (!gunzipSync(compressed).equals(bytes))
    throw Error("Snapshot compression verification failed");
  const file = path.join(directory, "accounts.json.gz");
  fs.writeFileSync(file, compressed, { flag: "wx" });
  return {
    path: path.relative(backupRoot, file),
    bytes: compressed.length,
    sha256: digest(compressed),
    uncompressedSha256: digest(bytes),
    capturedAt: snapshot.capturedAt,
    databaseId: snapshot.source.databaseId,
  };
}
export function readPrevious() {
  const pointer = path.join(backupRoot, "latest.json");
  if (!fs.existsSync(pointer)) return null;
  const reference = JSON.parse(fs.readFileSync(pointer, "utf8"));
  const bytes = fs.readFileSync(
    insideBackupRoot(path.join(backupRoot, reference.snapshot.path))
  );
  if (digest(bytes) !== reference.snapshot.sha256)
    throw Error("Previous snapshot checksum failed");
  const uncompressed = gunzipSync(bytes);
  if (digest(uncompressed) !== reference.snapshot.uncompressedSha256)
    throw Error("Previous snapshot contents checksum failed");
  const snapshot = JSON.parse(uncompressed);
  assertProjectionShape(snapshot);
  if (snapshot.source.databaseId !== sourceConfig().databaseId)
    throw Error("Previous snapshot belongs to another database");
  return { snapshot, reference };
}
export function updatePointer(name, value) {
  const temporary = insideBackupRoot(path.join(backupRoot, name + ".tmp"));
  saveJson(temporary, value);
  fs.renameSync(temporary, path.join(backupRoot, name));
}
