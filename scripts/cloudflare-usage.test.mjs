import test from "node:test";
import assert from "node:assert/strict";
import { summarize, usageQuery } from "./cloudflare-usage.mjs";

const { start, end, query } = usageQuery(
  "a".repeat(32),
  new Date("2026-12-13T22:00:00Z")
);
function fixture() {
  const rows = Array.from({ length: 30 }, (_, i) => ({
    dimensions: {
      date: new Date(Date.parse(start) + i * 86_400_000)
        .toISOString()
        .slice(0, 10),
      storageClass: "Standard",
    },
    max: { databaseSizeBytes: 600e6, payloadSize: 7e9, metadataSize: 0 },
    sum: { requests: 10, cpuTimeUs: 2000, rowsRead: 40, rowsWritten: 30 },
  }));
  return { workers: rows, db: rows, size: rows, r2: rows, ops: rows };
}

test("analytics only, complete UTC days, scoped account", () => {
  assert.equal(start, "2026-11-13");
  assert.equal(end, "2026-12-13");
  assert.match(query, /datetime_lt:"2026-12-13T00:00:00Z"/);
  assert.doesNotMatch(query, /mutation|queryText|objectKey|recipient/i);
  assert.throws(() => usageQuery("invalid"));
});
test("converts CPU units and aggregates buckets by day", () => {
  const f = fixture();
  const base = summarize(f, start);
  assert.equal(base.meters[1].usage, 60);
  assert.equal(base.r2IncreaseUSD, 0);
  assert.deepEqual(base.notices, []);
  f.r2 = f.r2.concat(f.r2);
  f.size[29].max.databaseSizeBytes += 100e6;
  const high = summarize(f, start);
  assert.equal(high.r2IncreaseUSD, 0.014);
  assert.equal(high.growthMB, 100);
  assert.equal(high.notices.length, 2);
});
test("rejects missing, invalid or unpriced analytics", () => {
  for (const edit of [
    f => (f.db = []),
    f => (f.ops = f.ops.slice(1)),
    f => (f.size[0].max.databaseSizeBytes = null),
    f => (f.r2[0].dimensions.storageClass = "InfrequentAccess"),
    f => (f.workers = Array(5000).fill(f.workers[0])),
  ]) {
    const f = fixture();
    edit(f);
    assert.throws(() => summarize(f, start));
  }
});
