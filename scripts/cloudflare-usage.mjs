import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const dayMs = 86_400_000;
const gb = 1e9;
const limit = 5000;

export function usageQuery(account, now = new Date()) {
  if (!/^[a-f0-9]{32}$/i.test(account ?? ""))
    throw Error("Set CLOUDFLARE_ACCOUNT_ID for the intended account.");
  const end = now.toISOString().slice(0, 10);
  const start = new Date(now.getTime() - 30 * dayMs).toISOString().slice(0, 10);
  const args =
    '(limit:5000,filter:{datetime_geq:"' +
    start +
    'T00:00:00Z",datetime_lt:"' +
    end +
    'T00:00:00Z"},orderBy:[date_ASC])';
  // Aggregate analytics only. Never query D1 tables, list objects or fetch request logs.
  const query =
    '{viewer{accounts(filter:{accountTag:"' +
    account +
    '"}){' +
    "workers:workersInvocationsAdaptive" +
    args +
    "{sum{requests cpuTimeUs} dimensions{date}} " +
    "db:d1AnalyticsAdaptiveGroups" +
    args +
    "{sum{rowsRead rowsWritten} dimensions{date}} " +
    "size:d1StorageAdaptiveGroups" +
    args +
    "{max{databaseSizeBytes} dimensions{date databaseId}} " +
    "r2:r2StorageAdaptiveGroups" +
    args +
    "{max{payloadSize metadataSize} dimensions{date bucketName storageClass}} " +
    "ops:r2OperationsAdaptiveGroups" +
    args +
    "{sum{requests} dimensions{date actionType storageClass}}}}}";
  return { start, end, query };
}

export function summarize(data, start) {
  const notices = [];
  const meters = [];
  const dates = Array.from({ length: 30 }, (_, i) =>
    new Date(Date.parse(start) + i * dayMs).toISOString().slice(0, 10)
  );
  const checked = value => {
    if (!Number.isFinite(value) || value < 0)
      throw Error("Invalid metric in analytics response");
    return value;
  };
  function daily(key, metric) {
    const rows = data?.[key];
    if (!Array.isArray(rows) || !rows.length || rows.length >= limit)
      throw Error("Missing or truncated analytics for " + key);
    const days = new Map();
    for (const row of rows) {
      const date = row.dimensions.date;
      if (!dates.includes(date)) throw Error("Unexpected analytics date");
      days.set(date, (days.get(date) ?? 0) + checked(metric(row)));
    }
    if (days.size !== 30)
      throw Error(
        "Incomplete daily coverage for " +
          key +
          ". Check Cloudflare usage manually."
      );
    return dates.map(date => days.get(date));
  }
  function meter(name, usage, included) {
    const percent = (100 * usage) / included;
    meters.push({
      name,
      usage: +usage.toFixed(3),
      included,
      percent: +percent.toFixed(2),
    });
    if (percent >= 80)
      notices.push(
        name + (percent >= 100 ? " at or above allowance" : " at or above 80%")
      );
  }
  const total = values => values.reduce((a, b) => a + b, 0);
  meter("Workers requests", total(daily("workers", r => r.sum.requests)), 10e6);
  meter(
    "Workers CPU ms",
    total(daily("workers", r => r.sum.cpuTimeUs)) / 1000,
    30e6
  );
  meter("D1 reads", total(daily("db", r => r.sum.rowsRead)), 25e9);
  meter("D1 writes", total(daily("db", r => r.sum.rowsWritten)), 50e6);
  const size = daily("size", r => r.max.databaseSizeBytes);
  meter("D1 latest daily high, GB", size.at(-1) / gb, 5);
  const growthMB = (size.at(-1) - size[0]) / 1e6;
  if (growthMB >= 100)
    notices.push(
      "D1 grew by at least 100 MB. Review delivery storage before changing retention."
    );
  const storage = daily(
    "r2",
    r => checked(r.max.payloadSize) + checked(r.max.metadataSize)
  );
  const average = total(storage) / 30 / gb;
  meter("R2 Standard GB-month", average, 10);
  // Counting all requests against the smaller Class A quota is a conservative warning bound.
  const requests = total(daily("ops", r => r.sum.requests));
  if (
    [...data.r2, ...data.ops].some(
      r =>
        r.dimensions.storageClass !== "Standard" &&
        (r.sum?.requests || r.max?.payloadSize || r.max?.metadataSize)
    )
  )
    throw Error("Additional R2 storage classes need separate pricing review.");
  meter("R2 operations, upper bound vs Class A", requests, 1e6);
  const billable = Math.max(0, Math.ceil(average) - 10);
  return {
    meters,
    growthMB: +growthMB.toFixed(2),
    r2IncreaseUSD: +(billable * 0.0035).toFixed(4),
    notices,
  };
}

async function run() {
  const { query, start, end } = usageQuery(process.env.CLOUDFLARE_ACCOUNT_ID);
  let token = process.env.CLOUDFLARE_API_TOKEN;
  if (!token) {
    try {
      const auth = JSON.parse(
        execFileSync("wrangler auth token --json", {
          shell: true,
          windowsHide: true,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"],
        })
      );
      token = auth.token ?? auth.api_token ?? auth.oauth_token;
    } catch {
      throw Error("Wrangler session unavailable.");
    }
  }
  if (!token) throw Error("No Cloudflare session.");
  const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query }),
  });
  if (!res.ok)
    throw Error("Cloudflare analytics unavailable (HTTP " + res.status + ")");
  const response = await res.json();
  if (response.errors?.length || response.data?.viewer?.accounts?.length !== 1)
    throw Error("Incomplete Cloudflare analytics response.");
  const report = summarize(response.data.viewer.accounts[0], start);
  console.log(
    "Account estimates, UTC %s through %s (exclusive). Excludes logs, taxes and other products.",
    start,
    end
  );
  console.table(report.meters);
  console.log(
    "D1 change (MB)",
    report.growthMB,
    "Estimated R2 monthly price increase (USD)",
    report.r2IncreaseUSD
  );
  for (const notice of report.notices) console.warn("REVIEW", notice);
  if (report.notices.length) process.exitCode = 2;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  run().catch(e => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
