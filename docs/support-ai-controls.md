# Support AI controls

Status: deployed to the current production environment on 28 November 2026 after the owner authorized the careful release. No customer message or artificial production conversation was sent for verification.

## Agreed behaviour

- Show explicit AI status and a clearly named Enable AI now action for full admins and support staff. Other staff retain existing chat access without AI-control authority.
- Human handoffs remain indefinite by default. Staff can review a case and choose a 30- or 60-minute hold, extend it, cancel automatic return, or resume immediately. Scheduling requires an explicit acknowledgement that human review is complete and AI is suitable for subsequent questions.
- Every new human reply or explicit student human request cancels an existing return deadline. Sensitive AI decisions and automatic onboarding retain a human hold. Existing sensitive-topic policy continues after any resumption.
- Provide Resolve and enable AI alongside the existing close-and-preserve-hold action. Ordinary closure cancels a deadline and preserves human ownership. Reopening never independently re-enables AI.
- A deadline enables handling of the next student message. It never creates an unsolicited reply or processes an old unanswered message. Show this clearly to staff and students.
- Countdown uses a stored UTC deadline and a local visible-page clock. No new polling loop or cron. Deadline expiration is applied atomically when the next student message arrives; display can derive eligibility without a database write.
- Use versioned conditional updates, an additive audit log and database guards so an old page/timer cannot release a newer human handoff. Human-message insertion takes ownership atomically; reply routes must not write a second asynchronous handoff over a newer staff decision. Bot publication also checks the generation's AI-control version, including after a takeover followed by re-enabling AI. Closure and reopening advance the version too. Retain existing email-session behaviour.
- Preserve existing conversations, assignment, messages, notification preferences and email safety pilot. Historical holds receive no automatic deadline.

## Implementation and verification plan

1. [x] Add migration 145, AI control metadata, version/audit guards and typed shared status helpers. Rehearse only against disposable local SQLite/D1 fixtures.
2. [x] Add bounded atomic control operations and support/admin-only API, preserve the student resume action, cancel deadlines on takeovers and apply due returns at the student send boundary.
3. [x] Add bilingual controls/status/countdown to support and student screens, update chat settings guidance and preserve mobile layout.
4. [x] Verify permission isolation, stale changes, concurrent takeover/expiry, sensitive routing, closure/reopen, countdown semantics, audit privacy and email-session compatibility. Run TypeScript, focused tests, builds and synthetic bilingual browser checks.
5. [x] Record local results, CPU/D1 impact and remaining release requirements. The original local phase ended without a deployment; the separately authorized release is recorded below.

## Resource and release constraints

Control writes target a single primary-key conversation and append one metadata-only audit row. No model calls, message bodies or credentials belong in audit records. No recurring scans or per-second network calls. Migration is additive; rollback must preserve the email-session ledger and customer records. A future release requires migration before the new Worker, then Pages. Old holds remain indefinite.

The selected staff conversation's existing visible-only 15-second change response now includes its current conversation/control state, adding one primary-key read per existing response. There is no new HTTP polling interval. The local clock stops while hidden and after expiry. A due return adds one conditional primary-key update, one audit append and a winning-state read once at the send boundary. Human-message insertion adds a single conversation update and audit append atomically. This is bounded expected work, not a measured production CPU or D1 billing result.

Existing migration-144 email triggers remain intact. Genuine human requests continue through the existing durable escalation path and repeated requests retain email deduplication. A manual transition from AI to human handling retains the existing escalation-ledger behaviour; changing the AI controls does not bypass or force-drain email delivery. Enable/expiry creates no AI answer or provider request by itself.

## Local verification — 28 November 2026

- Full suite: 263 files / 1,913 tests passed. Final affected suite after the last backend safeguards: five files / 74 tests passed, including one subsequently added old-page/version regression. No test timeout was increased.
- Final student UI/knowledge/welcome checks: four files / 28 tests passed after compacting the student status notice.
- TypeScript, frontend/server build, Worker build and SEO/private-route checks passed. No dependency, model, secret, schedule or provider setting changed.
- During the local phase, migration 145 was applied only to disposable SQLite/D1 fixtures, including coexistence with migration 144. Six additive columns, one metadata-only audit table/unique index, four triggers and ledger bookkeeping; no historical hold receives a deadline. The existing development database was not migrated. The subsequent authorized production application is recorded below.
- Tests cover exact deadline boundaries, invalid/unreviewed schedules, stale/concurrent actions, repeated human requests, atomic human-message takeover, ordinary closure/reopen, resolve-and-enable, student ownership, support/admin authority, audit privacy, email-session dedupe and suppression of AI generation from an older control version.
- Final browser pass: 24 synthetic cases across Arabic/English, 320×600/390×900/1440×900 and admin/support/analyst/student accounts. Enable, reviewed scheduling, cancellation, resolve-and-enable, both countdowns, student resume and denial of analyst controls passed. Existing analyst navigation still redirects away from support. Small staff-screen checks require a visible composer and usable message scroller; the new panel's details collapse and scroll independently, with narrower assignment controls on mobile. Student state/countdown reuses its existing notice instead of adding a new row above messages.
- The final browser pass recorded zero page errors, zero unknown fixtures, 54 intercepted control mutations, zero real application writes and zero provider calls. Staff countdown ticking added no per-second chat requests. All application traffic was intercepted and external hosts blocked. Results/screenshots and build/test logs are ignored under `output/playwright/support-ai-controls/`. Physical devices and actual signed-in production sessions remain unverified.

## Production release — 28 November 2026

- The owner authorized deployment to the current environment. The exact 18 reviewed source/test/document files were sealed, committed and pushed on the existing branch. Private project memory, recovery details and release artifacts remained excluded. Source and all 798 build-artifact hashes were verified before deployment.
- Fresh release validation passed 263 files / 1,914 tests, TypeScript, frontend/server and Worker builds, SEO/privacy checks, a Worker dry run and 24 intercepted bilingual browser cases. A rehearsal against the actual production table definitions passed eight checks, including migration-144 coexistence, atomic takeover/rollback and two primary-key plans, with synthetic data only.
- Fresh private Time Travel bookmarks and production baselines were captured. Only migration 145 was applied, once; the schema ledger advanced from 88 to 89. All six new columns and four triggers were verified, existing email trigger definitions retained, and no old conversation received an automatic return deadline. The native migration reported 3,854 rows read and 17 rows written for schema/ledger work; this is not a customer-data rewrite or ongoing feature-cost measurement.
- The Worker was deployed first. Its 23 health/authentication checks passed before Pages deployment. The final 69 checks passed on the current domain, including private-route headers, anonymous denial of the three AI-control mutation endpoints, and exact tested frontend asset hashes. The active Worker and clean Pages source matched the release target; 31 bindings, inspected runtime configuration and four schedules were preserved.
- The existing five-conversation email pilot retained its mode, cohort and disabled provider-assisted retry capability. No expansion, forced queue drain, test email, synthetic customer conversation, AI-provider test request, financial/order/key/account operation or historical message rewrite was performed. The post-release audit initially had no natural control events; real staff adoption and production timer outcomes are not yet measured. Signed-in staff interaction and physical-device review remain unverified.
- Private recovery/deployment metadata, sealed source, build hashes and release evidence are under ignored `output/support-ai-release-2026-11-28/`. Deployment identifiers are deliberately excluded from student-facing and support-AI copy.

## Staff handover and recovery

Refresh existing browser tabs before using the new controls. Student resume now carries the displayed control version; old unversioned Clear Escalation calls safely return a refresh conflict. Human handoffs stay indefinite until deliberately enabled or scheduled after staff review. The deadline enables the next student message and never answers an old message on its own.

If a code rollback is needed, restore the recorded compatible post-email-ledger Worker and its matching prior Pages version while retaining migration 145, migration 144, cohort/session history, accepted email records and all customer/business data. The old application treats paused conversations as indefinite; do not delete audit/history, automatically clear live holds, remove additive columns or restore the whole database. Never deploy a pre-email-ledger Worker as a shortcut. Any operational change to the independent email pilot must use its compatible controls and preserve its durable history.
