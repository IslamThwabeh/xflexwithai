# Staff support email safety

This feature groups ordinary staff support alerts by conversation activity session. Every support message and dashboard task remains available. Student reply digests, login codes, payments, key delivery, activation and recommendation delivery retain their existing behavior.

Deployed on November 28, 2026 after the owner approved the release and migrations. Migration 144 is applied. Application-only protection is active for a pilot of five recent open conversations, after a non-suppressing observation stage; other conversations retain the existing behavior. `all_conversations=0` and `provider_verified=0`. New installations still default to off. Account billing and provider-assisted retries are outside this release.

The initial observation interval had no incoming pilot activity. Technical deployment checks passed, but real notification coverage, latency and savings remain unmeasured. The pilot is not approval for broader activation.

## Notification policy

- One ordinary staff alert per conversation session. Thirty minutes of inactivity between real client/staff messages starts a new session; a genuine close followed by new activity also starts a new session. Bot messages, reads, assignment changes, refreshes and reconnects do not reset the session.
- A newly required human escalation promotes an untouched pending alert, or creates a separate priority alert if submission already started. Repeated requests for the same active handoff share one identity. Explicit human requests remain durable on conversations that were already escalated before joining the rollout cohort.
- One overdue follow-up is eligible after thirty minutes when further unread client activity exists and no human has replied. It does not repeat within the session and is not a periodic reminder for an unchanged conversation.
- The first alert gets a bounded post-response delivery attempt using Worker `waitUntil`. The existing minute priority lane is the fallback. Coalesced messages do not start extra immediate drains.
- Existing global preferences, staff preferences, role eligibility and permanent suppression remain in force. New staff are not appended to a frozen retry manifest.

## Durable state and recovery

Migration `144_support_staff_email_sessions.sql` adds six tables: control, cohort, current sessions, source events, logical alert reservations and immutable BCC dispatches. Message activity/evaluation markers are created by transactional SQLite triggers with the support message. This covers a worker crash before routing or queuing completes. No old support message is backfilled.

Successful AI-only routing closes its ordinary evaluation marker. A failed enqueue leaves the eligible marker recoverable. The scheduler examines at most two due source events per run; answered, deleted, closed or stale-session events are recorded as no longer actionable. Portal coalescing remains independent of email suppression.

Each BCC batch retains the company To mailbox and at most fifty hidden staff recipients. Unique reservations freeze the complete batch set, preventing concurrent requests with different recipient snapshots from mixing their audiences. Queue creation and reservation commit atomically. A submitted request's recipients, sender configuration, content, client reference and key cannot be changed by a later update.

Application-only mode is the default delivery strategy (`provider_verified=0`). It uses the established sending API without a provider idempotency parameter. Local unique reservations, atomic claims, immutable batches and accepted-send records prevent repeated application submissions for the same event/session. A crashed claim can be reclaimed before its first submission marker; once submission may have started, a timeout, server uncertainty or expired lease enters visible review instead of being automatically submitted again. No second-provider fallback is attempted. Authenticated correlated callbacks can resolve acceptance without another send. Permanent rejection remains visible as failed. This prioritizes avoiding duplicate email while retaining messages, dashboard tasks and review visibility; it cannot prove external delivery and some uncertain alerts may need manual handling.

Provider-assisted retry protection remains optional. Only explicitly verified capability enables `provider_verified=1` for newly queued dispatches. Those dispatches send one stable idempotency key and may retry an unchanged request within a conservative 23-hour application window; Zoho documents a 24-hour duplicate window. The capability is frozen per dispatch and is never retrofitted to an already submitted application-only request. Withdrawing verification holds previously keyed dispatches for review. [Official idempotency documentation](https://www.zoho.com/cpaas/help/idempotency_key.html).

A duplicate-key response enters review; it does not claim inbox delivery. Authenticated, correlated webhooks can resolve processing uncertainty. Provider acceptance and final delivery remain different states. Audit/reporting persistence failures never become fresh logical sends. Expired uncertainty, changed retry recipients or changed provider configuration require review instead of blind replay.

The stored configuration comparison covers sender, provider mode and endpoint; credentials are never stored in dispatch records. Before rotating credentials or changing the provider account/MailAgent, withdraw any optional provider retry verification and reconcile unknown submissions. Application-only protection does not require restoring that verification. Account changes must not carry uncertain retries into another provider identity.

## Controls and rollout

`support_email_control` contains the singleton mode, cohort scope and optional provider retry capability. New installations use `off`, no cohort and application-only delivery. An absent migration also leaves the new code on the legacy path.

| Mode | Behavior |
| --- | --- |
| `off` | Existing sending behavior; no session grouping. |
| `shadow` | Observe candidate decisions while retaining legacy sending. Candidate records contain counts and identifiers, not recipients, subjects or message bodies. |
| `enforce` | Apply session grouping and deliver through the durable queue. Application-only mode needs no provider account verification. |
| `rollback` | Keep the compatible ledger and accepted-send protection; new source events get individual identities instead of session grouping. Existing accepted/coalesced history is never replayed. |

Select a small authorized cohort first. Incomplete observation events are retired at enforcement cutover rather than replayed. Once enforcement has occurred, database guards prevent returning to `off`/`shadow` or removing tracked conversations from scope in a way that would bypass the ledger. Existing cohort history and additive schema must survive a rollback. Do not redeploy an older worker that ignores this ledger after activation.

Leave `provider_verified=0` for this application-side release. No account-console access, purchase record or billing change is required for session grouping. If provider-assisted automatic retries are considered later, do not set `provider_verified=1` based only on mocked tests. Actual account/endpoint compatibility would then require separate evidence. Account billing remains an independent investigation and does not block this release.

The staff drain reserves at most one of the existing five urgent/critical queue slots per scheduled invocation; the recommendation lane still runs first. No cron, frontend polling interval or bulk-lane policy was added. Immediate first-alert attempts target only their own reserved alert.

## Monitoring and operational review

The existing admin email-health refresh includes staff pending, processing, failed, review and stale counts when the feature is active. Up to ten review/failure records link to the affected support conversations. The projection omits message bodies, recipient addresses, credentials and raw provider errors. Observation mode is explicitly labeled.

Review provider evidence before any resend of an uncertain request. Never reset an accepted dispatch to pending to repair an audit entry. A deliberate authorized resend must be a distinct business action, with evidence that a duplicate is acceptable. This patch adds no automatic retry/drain button for review records.

Stop expansion for a missed initial alert, an incorrectly suppressed genuine escalation, lost message, recipient exposure, delayed legitimate notification or growing unresolved queue. Revert grouping through the compatible rollback mode and retain all business data and delivery history. Storage and D1 write overhead must also be observed: email savings do not imply lower database costs.

## Verification and rollout gates

Local verification uses real transactional SQLite/local D1 fixtures, mocked providers and intercepted synthetic browser traffic. Coverage includes concurrent messages and claimers, exact session boundaries, manual handoffs, promotion versus in-flight dispatches, multiple BCC batches, partial failure, crashes, uncertain acceptance, immutable retries, role/preference changes, suppressions, observation privacy, cutover, rollback and authenticated webhook reconciliation. Student reply and adjacent notification regressions remain required checks.

Completed release checks and remaining operational gates:

1. Completed: reviewed the tested patch and additive migration, captured fresh deployment metadata and D1 recovery bookmarks, committed and pushed the implementation.
2. Completed: applied only migration 144, verified its six tables, six indexes, eight triggers and unique ledger entry. The feature remained off through deployment; no historical message was backfilled.
3. Completed: deployed Worker then Pages, preserved all 31 binding descriptors and four schedules, and passed 18 Worker-stage plus 60 final health, authorization, privacy and exact-asset checks. Two live EXPLAIN claim plans use the intended indexes without reading business rows or writing data.
4. Limited pilot active: five recent open conversations, selected with bounded indexed reads and valid UTC activity. Observation produced no source events or dispatches before cutover. No test email, queue replay or forced queue drain was used. Normal scheduled delivery continues.
5. Pending before expansion: inspect naturally arriving first alerts, coalesced messages, genuine escalations, applicable follow-ups and uncertain submissions. Compare complete UTC-day coverage, first-alert latency, unresolved work, recipient volume and database/storage overhead. Reduced email count alone is not a pass. No savings percentage is established.
6. Student session suppression and broader notification changes are separate later phases. An authenticated production admin UI journey and physical-device checks remain unverified; no signed-in browser session was available for the release check.

The pre-change investigation's 6,240 burst-recipient rows are a review population, not promised savings. Production observation, physical-device checks and actual account billing reconciliation are not established by local verification.

## Local verification checkpoint

- Final application-only checkpoint: 261 files and 1,884 tests passed, including 50 support safety tests. No timeout threshold was increased. One parallel run hit the existing five-second financial-test timeout; that unchanged file passed independently and the full rerun passed with two workers. Both the failure and successful rerun evidence are retained locally.
- Migration 144 applied twice to disposable local D1 fixtures; the singleton remains off by default and the ledger entry stays unique. Updated tests demonstrate application-only enforcement without claiming provider verification.
- TypeScript, frontend/server and Worker builds, SEO and private-route checks are part of the local release gate. The frontend build retains the existing large-chunk warning.
- Eighteen intercepted browser cases passed across Arabic/English and 320, 390 and 1440 pixel widths. Off, observation, review/failure and delayed states plus conversation links were checked. Arabic 320 and English desktop captures were inspected. All API responses were synthetic and external network traffic was blocked.
- The exact queue claim SQL was profiled against 5,000 synthetic terminal dispatches. Each candidate state uses an indexed limit-one probe, immediate delivery uses the alert-specific index, and recovery/overdue/correlation paths use their respective indexes. The small final ordering operation covers at most two candidates.
- The fixture measured six additional logical row changes for a first eligible message plus queue creation and four for a coalesced eligible message. These exclude the original message write, dashboard writes, index amplification and real D1 billing; observe production storage and write headroom before expansion.

The local checkpoint above preceded the production release and used no real email or production mutation. Private evidence is under `output/email-credit-investigation-2026-11-28/`; browser artifacts are under `output/playwright/support-email-safety/`. Release metadata, migration verification, read-only operational checks and pilot control evidence are preserved privately under `output/support-email-release-2026-11-28/`. Do not redeploy a pre-ledger worker after activation; use the compatible rollback mode and preserve additive schema, messages and delivery history.

## December 23, 2026 · Time-sensitive replies to students

An authorized staff reply starting with `عاجل:` or `Urgent:`, or containing a supported HTTPS Zoom, Google Meet or Teams link, is eligible for an immediate send attempt. Pending replies in the same conversation are grouped with it when possible. The background task targets that outbox record. Ordinary replies retain their 60-second grouping window and scheduled processing. A send attempt does not guarantee a delivery time.

This applies to staff-to-student reply emails, including a staff-initiated conversation. The separate staff notification controls, suppression policy and human ownership rules are unchanged. For the new staff draft workflow see [support AI improvements](support-ai-improvements.md).
