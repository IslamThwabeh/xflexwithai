# Local database backup and subscription reviews

The owner requested a local production database backup and account reviews whenever they return to this chat. These are **on-demand operator commands**. They do not create a scheduled job, deploy code, activate keys, change accounts, approve payments or send messages.

Migration151 and received-amount/complimentary approvals were deployed December 5, 2026; see [order-settlements.md](order-settlements.md). Fresh reviews now require the settlement dataset when the deployed migration ledger includes151. The documented legacy-registration correction is resolved financial evidence, not a new paid entitlement. Schema changes still require coverage review; retain the original finding/report rather than changing it to make a check appear clear.

## Commands

Use the project's Node 24 runtime from the repository root in PowerShell:

```powershell
# Fresh, small read-only account snapshot and comparison with the last review
.tools\node\node-v24.22.1-win-x64\node.exe scripts/subscription-review.mjs review

# Full production database export, independent local restore, checksums and review
.tools\node\node-v24.22.1-win-x64\node.exe scripts/subscription-review.mjs backup
```

Each future request to review subscriptions should run `review` afresh. Reading yesterday's report alone cannot establish today's state. A review snapshot contains the account/entitlement evidence needed by these checks; it is **not** another complete database backup. Run `backup` when another complete recovery copy is wanted. A full D1 export temporarily blocks other database requests, so do not run it repeatedly for small account checks. See [Cloudflare export documentation](https://developers.cloudflare.com/d1/best-practices/import-export-data/).

## Reusable prompt for a new chat

```text
Review XFlex subscriptions using C:\Users\islamt\website-xflexwithai.
Read AGENTS.md, .codex/project-memory.md and docs/subscription-review-workflow.md first, including any newer release notes they reference.
Use the project's Node 24 runtime to run scripts/subscription-review.mjs review and compare a fresh production snapshot with the previous successful snapshot. Verify the source, checksums, freshness and deployed-schema coverage.
Check expiry and renewal dates, pending/frozen balances, duplicate current access, interrupted activation, unexplained changes, and payment or complimentary-approval evidence supported by the deployed system. Respect documented legacy corrections and resolved exceptions; distinguish actual cash from authorized gifts. Do not assume a planned fix is deployed or hide a genuinely unresolved finding.
Report customer/subscription counts, changes since the prior review, unresolved findings, upcoming expiries within seven days, and coverage limits, with a link to the saved report. Display times in Palestine/Asia-Hebron. If fresh access fails, say current status could not be confirmed.
This is read-only: do not change accounts, approve payments/gifts, renew or cancel services, send messages, deploy, repeat compensation, create scheduled jobs, or run another full database export. Update project memory with the review outcome.
```

Wrangler authentication must have access to the academy's production binding. The private source configuration in `backups/production/source.json` is checked against `wrangler-worker.toml`. It also records the actual rollout time after which redeemed standard keys require durable operations. Authentication is read from Wrangler's local configuration and never copied into snapshots. If authentication fails, obtain a fresh Wrangler login; do not claim current accounts are clear from an older snapshot.

## Artifacts and recovery

All backup and review data stays under Git-ignored `backups/production/`, with separate timestamped directories. `latest-backup.json` identifies the most recent verified **full backup**. `latest.json` identifies the most recent completed account review, including when it has findings. A failed run preserves the prior pointer and cannot produce current assurance. A local lock prevents concurrent operators from overwriting pointers. If an interrupted process leaves `.review.lock`, first verify its recorded process is no longer running before removing that exact lock file.

A full backup retains `database.sql`, its verified compressed `database.sql.gz`, an independently restored `database.sqlite3`, and `restore-verification.json`. `manifest.json` contains SHA-256 checksums, sizes, source identity, capture interval and verification outcome. The restoration runs SQLite integrity and foreign-key checks, verifies the subscription migration, and records row counts for every business table. Triggers are disabled during import to avoid applying already-exported side effects twice; their definitions are retained and re-enabled afterwards. Full backups contain sensitive customer and authentication data. Git exclusion is not encryption: keep the machine/storage protected, and never attach these files to public issues or support-AI knowledge.

If an export has already completed but verification was interrupted, resume locally without another production export:

```powershell
.tools\node\node-v24.22.1-win-x64\node.exe scripts/subscription-review.mjs finish-backup backups/production/<completed-export-directory>
```

This refuses an already reviewed backup or an unrelated/incomplete source. An existing failed local restore must be investigated rather than overwritten. No retention cleanup or automatic restore to production is included. A D1 backup does not contain R2 objects, deployed Worker code or Worker secrets. Production recovery is a separate decision: never restore an old copy over newer paid-time, financial, legal or durable operation evidence.

## What the review establishes

Every review saves a checksummed compressed account snapshot, `queries.sql`, a structured `review.json`, a readable `review.txt`, and query/rule hashes. The fresh remote capture uses a fixed SELECT batch and verifies that every result reports zero database writes. See the [D1 query API](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/query/). Each dataset has an explicit grain, unique primary keys and a 20,000-row cap; truncation or a missing required dataset fails the run. Administrative prose and secret key codes are excluded from the curated snapshot. Full backups remain complete and private.

Checks cover invalid/reversed service dates, actual current duplicate balances, pending protection deadlines, unusable frozen balances, expired unused keys attached to recorded paid orders, durable redemption evidence, interrupted fulfillment, independent receipt arithmetic, recently completed package orders awaiting confirmation/key evidence, and unexplained service/date/status changes since the previous snapshot. Matching receipt chains or exact account/service-specific administrative before/after evidence can explain a change. Merely finding an unrelated audit row cannot. Missing historical records or removed operation evidence are flagged. Upcoming expiries within seven days are listed separately.

Expiry alone is ordinary lifecycle progression. A used key's redemption deadline is not the service expiry. Pending placeholders and frozen calendars are not running paid time. Inactive frozen history is never revived. A matching cancellation audit can explain a historical inactive date anomaly. Permanent course ownership does not require a timed-service end date. An old completed order is not automatically relabelled unpaid because its modern payment-confirmation row is absent. Renewal checkout projections are promises at checkout, not proof of the eventual redemption date.

The result is one of `no_discrepancies_detected`, `review_required`, or `discrepancies_detected`. Report findings and evidence rather than promising that all historical decisions are correct. These checks do not independently reconcile bank statements, prove that every manual decision was authorized, or replace authenticated UI/access tests. Legacy pending balances without explicit durations and the absence of live operation receipts are disclosed as coverage limitations. Freeze/resume changes without exact operator evidence require review even if their arithmetic looks plausible. A changed migration ledger requires reviewing the audit's coverage.

Customer-facing times use `shared/academyLocale.ts`, Palestine and `Asia/Hebron`. Stored timestamps and comparisons remain UTC.

## Validation

```powershell
.tools\node\node-v24.22.1-win-x64\node.exe --test scripts/subscription-review/analyze.test.mjs
python scripts/subscription-review/restore_test.py
```

Tests use synthetic accounts and SQL only. Production work is limited to an authorized full export and read-only review queries.
