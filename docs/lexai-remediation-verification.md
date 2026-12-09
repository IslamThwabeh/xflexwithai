# LexAI repair: implementation and verification

Status: implemented and verified locally, 10 December 2026. **Not deployed; migration 152 has not been applied to production.** This internal engineering document must stay outside support-AI knowledge and student copy.

The owner authorized all repairs and thorough testing after the [unified investigation](lexai-unified-remediation-plan.md). The owner then explicitly defined gold's five points as **five smallest broker quote increments**. This supersedes the open D01 question in the original investigation. Wafaa's earlier subscription correction, compensation day and apology remain completed; this work makes no further customer or financial adjustment.

## Implemented behavior

| Findings | Repair |
| --- | --- |
| L01–L03: units, instruments, unsupported cap claims | `shared/lexai.ts` owns the versioned output contract and exact decimal arithmetic. FX retains 50 conventional pips, including JPY's 0.01 pip. Gold uses five quote increments derived from readable visible precision, including trailing zeros: 0.01 → 0.05 total price distance; 0.001 → 0.005. The worst edge of an entry interval determines risk. Stops are never tightened to fit. Unknown instruments receive a policy-required result rather than inherited FX/gold limits. |
| L03: abstention and missing confirmation | A grounded candidate awaiting its stated condition is a conditional idea. A genuinely absent setup remains an abstention. A cap rejection includes entry, stop, exact distance and unit for verification; targets from the excluded idea are hidden. No forced trade or automatic provider retry. |
| L04–L05: incorrect scale/screens | Require readable symbol, timeframe, price precision and range; classify order tickets separately. Deterministic checks reject incompatible scale, wrong requested specialized frame, wrong parent instrument, invalid level direction and inconsistent quote precision. These checks cannot independently prove the model read every image correctly. |
| L06: truncated/empty output | Strict structured output, bounded fields and 1,800 completion tokens. Require provider ID, completed finish reason and valid semantic content. Remove the 1,024-character truncation. Empty, refused, malformed and incomplete responses become technical failures. |
| L07: image download failures | Validate owned JPEG/PNG/WebP bytes, cap at 5 MiB and read R2 once with bounded deadlines. Send validated inline bytes instead of asking the provider to download the public URL. Sanitize LexAI transport/provider errors so inline image data is not logged. No pixel decoding or image resizing in Worker. |
| L08: M15/H4 context | Explicit owner/session/request binding, same instrument/subscription, completed readable M15 and four-hour parent freshness for new H4 requests. No last-message inference. A completed identical replay remains recoverable after context expiry. |
| L09: duplicate requests/partial save | Durable logical request identity, payload hash and claim token. One guarded D1 batch persists both messages, usage effect, support-case touch and completion. Cached replay, concurrent requests, ambiguous transport and explicit deletion have distinct states. Deletion blocks late completion and resurrection. |
| L10: rendering/support | Typed result cards on student/admin screens; safely escaped legacy headings/bold. Manual reference/status recovery, retained inputs after errors, controls locked while pending, account-scoped drafts and late-response guards. Support distinguishes conditional ideas, risk rejection and technical faults; repeated complaints escalate. New attempt diagnostics load only on button click. Customer-facing message dates use Palestine helpers. |
| L11: feedback | Feedback prompts answer a question directly and avoid pretending an unwritten plan was graded. Feedback fields and actual answer render separately. |
| L12: usage wording | Remove the unimplemented 100/month promise from active purchase copy. No new quota enforcement, renewal rule, retrospective counter reset or entitlement change. A newly completed valid analysis or justified abstention counts once; technical failures, unsuitable images and unsupported instrument policy do not count. Historical counters remain intact. |

## Verification evidence

Private evidence is ignored under `output/lexai-implementation-2026-12-09/`; intercepted browser evidence is under `output/playwright/lexai-v2/`. Only synthetic material was sent to the provider or used in tests.

| Check | Result and scope |
| --- | --- |
| Full Vitest regression | **293 files, 2,214 tests passed**. SQL contract tests exercise actual production-shaped physical DDL, null/legacy cases, ownership, concurrency, failure rollback, access revocation and query plans. |
| Native local D1 | **5/5 passed** in local workerd using the production compatibility date. Covers atomic completion, replay, rollback, selective indexes and deletion. No production connection or mutation. |
| Actual built browser UI | **8 scenario groups passed**, no page exceptions: guided binding/input lock, reload/manual recovery, known/ambiguous failures, Arabic 320/390, English 1440, account isolation and manual admin diagnostics. Screenshots visually inspected. Local intercepted APIs, installed Chrome; no authenticated production, Safari or physical-phone claim. |
| Synthetic provider acceptance | Final **13/13** acceptance cases passed: 11 chart identity/outcome checks plus two direct educational questions in Arabic/English with an actual answer and no invented grading. Chart cases cover quote precision, FX conditional candidates, strict gold risk rejection, wrong frame, order screen and BTC. Earlier 11-case exploratory run revealed confusion between missing confirmation and absent setup; prompt corrected and final run repeated. Small controlled sample, not a production correctness or profitability rate. |
| TypeScript/build/privacy | TypeScript, application and Worker builds, SEO/private-route checks and diff hygiene passed. Existing bundle-size and dependency annotation build warnings remain nonblocking. |

LexAI retains its existing `gpt-6-luna` default, with a separate `LEXAI_MODEL` setting; support/broker/parser defaults are unchanged. Both image detail levels read the deliberately legible synthetic identities correctly. Higher detail showed no consistent setup improvement in this sample and increased cost, so `low` remains default; `LEXAI_IMAGE_DETAIL=high` is scoped and optional. Estimated provider evaluation costs were $0.003855 exploratory + $0.004098 final = **$0.007953 for the 22 chart calls**, plus $0.000362 for two educational questions: **$0.008315 total for 24 calls**, not an invoice or future cost guarantee. Final per-call latency was roughly 2–6 seconds. Larger completion allowance is bounded and does not imply constant billed tokens.

## Resource and SQL review

- Two new selective indexes serve distinct operations: partial unique `(userId, analysisRequestKey, role)` protects new message identity while permitting historical nulls; `(user_id, created_at DESC, request_key DESC)` serves manual latest-20 diagnostics. Request ownership uses its composite primary key. Plans reject unexpected scans. Reconcile the exact live schema again before any approved migration.
- Normal completion uses seven statements in one D1 batch, plus claim/provider-state work. Native local D1 measured the completion batch at **27 rows read / 15 rows written**, including index effects, on the tiny synthetic fixture. A completed result lookup read two rows and wrote zero. Manual diagnostics read three existing fixture rows; its limit is 20. These measurements exclude auth, access, claim and provider usage logging and do not predict full production billing.
- One redundant admin lookup was removed from analysis access. Bound H4 reads its parent directly instead of fetching up to 100 historical messages. Existing message reads return the new nullable metadata in their existing rows. Clear-history adds an owner-indexed request update only on explicit deletion.
- New image transport adds one bounded R2 object read per new image analysis; replay makes no provider/R2 call. No new polling, cron, background retries, recurring diagnostics or AI feature-wide configuration change.
- Local Node 24 CPU proxy: 1 MiB upload decode ~4.7 ms / inline conversion ~3.2 ms; 5 MiB ~34.4 / ~7.7 ms; structured result validation and stored parsing ~0.062 / ~0.047 ms per call. Coarse Windows CPU accounting and small samples; not Worker CPU measurements. No image decompression. Production resource/latency impact remains a release observation gate, especially at the maximum image size.

## Production release gate

The project memory's Deployment convention requires separate explicit authorization for a production migration. No push, migration, deployment or customer message occurred in this repair. The additive [migration 152](../database/migrations/152_lexai_analysis_requests.sql) and code are ready for review.

After authorization: verify live schema/indexes and a fresh recovery bookmark; rehearse the exact migration against the matching isolated schema; apply only 152 once; deploy the matching Worker before Pages; preserve current bindings/schedules and unrelated support-email controls. Verify anonymous denial/private headers, exact assets and approved authenticated use. Observe natural request failures, duplicates, CPU/D1 rows, latency and cost manually; introduce no monitoring automation or artificial customer trades.

The new Worker requires migration 152. Do not deploy it ahead of the schema, drop additive columns on recovery, reset counters, rewrite old messages, restore an old database over newer customer activity, or revive cleared requests. Recover with schema-compatible code and preserve existing records. Broad rollout remains conditional on measured production behavior; synthetic checks cannot close that gate.
