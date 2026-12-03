# Policy v4 and explicit customer re-consent

The December 2026 policy update adds rules protecting other students' learning,
including Live lessons. Repeated disruption after a warning, abuse, and knowingly
false claims that disrupt teaching can lead to proportionate, documented staff
action. The wording preserves educational questions, respectful criticism,
good-faith complaints, review through Support, and mandatory Palestinian consumer
rights. It adds no automatic misconduct detection or account suspension.

Both public Arabic/English policies change. The Terms amendment section now
requires explicit agreement to material changes rather than implied consent.
Published v1–v3 archives and previous acceptance evidence remain unchanged. v4
has a separate archived pair, registry fingerprints, and additive migration149.

## Consent and access

Every authenticated customer account, including accounts with no purchase or an
expired service, must accept v4 when the existing consent gate is enabled. Staff
and separate administrator accounts remain exempt. Authentication, policy review,
Support API access and sign-out remain available. The production setting must be
verified enabled during release; the migration does not silently toggle it.

The login gate uses account/sign-in-specific query keys, resets its controls on
session change, and binds the checkbox to the displayed version. A failed save
does not unlock services. Consent also carries the displayed account ID; a cookie
changed by another tab cannot record that screen's consent for a different user.
A protected API rejection rechecks the gate without
polling. Old checkout versions are rejected; the v2-to-v3 grace is removed because
consent to old wording cannot be relabelled as agreement to a substantive change.

Server middleware enforces consent independently of the UI. Direct authenticated
student-document and Live-recording requests enforce it too. Playback capability
tokens carry the current policy version, so old capabilities fail without adding
SQL reads to signed media range requests. Already downloaded bytes, public course
asset URLs and external meeting platforms cannot be recalled by this change.

New consent writes check that the exact current fingerprints are registered.
Missing migration/registry state therefore fails closed. Existing evidence
triggers capture document hashes atomically. Concurrent/repeated acceptance keeps
one account/version record and its original time. The activation trigger now
requires v4, using indexed account/email and account/version lookups.

The client profile distinguishes acceptance of v4 from historical versions,
preserves document links and history, shows acceptance time in Palestine, and has
an explicit refresh. The compliance report includes all customer accounts and
prefers a current acceptance even if an older document is imported later.

## Customer email

The owner selected all customer accounts, excluding staff. The bilingual notice
links the exact v4 archives, summarizes the update, and explains that the next
sign-in requires reading and explicitly accepting both policies to continue,
unless the customer has already accepted v4 before the notice arrives.
Receiving/opening the email never records acceptance.

`policy-update-notice.service.ts` provides an operator-only one-off workflow.
Prepare is read-only. Queue requires the registered current fingerprints and an
enabled gate; the operator must also verify the live UI and archive bytes first.
Recipients are normalized and deduplicated by address, with staff/admin aliases,
disabled accounts and invalid addresses excluded. Deleted/changed/staff-converted
accounts are checked again before sending. Existing permanent provider
suppressions remain in force. This required policy notice is transactional, uses
the bulk delivery lane, and does not change marketing preferences.

Each address has one stable version/address-hash outbox key. Retry after a partial
batch cannot create another message for an already queued address. Queueing and
provider acceptance are distinct from recipient-specific delivery confirmation.
Do not resend an accepted notice merely because a delivery webhook is missing.

## Performance and release gates

Normal accepted-customer checks use one indexed account/version read plus the
existing gate-setting lookup. Unaccepted accounts add one indexed history lookup,
but no longer scan six entitlement sources. Explicit consent/checkout writes add
one indexed registry preflight. The on-demand compliance report replaces seven
repeated acceptance subqueries with a current-version lookup and historical
fallback. The audience scan occurs only in the bounded one-off operator workflow;
insertion rechecks each recipient by primary key. No polling or schedule is added.

Required verification includes physical production schema/index reconciliation,
SQLite and native local D1 migration rehearsal, exact ORM query plans, append-only
and rollback cases, direct API/activation denial, stale checkout rejection,
cross-account/session controls, notice retry/suppression tests, Arabic/English
mobile/desktop browser journeys, archive hashes, type checks, builds and SEO routes.

Release in order: reviewed additive migration, Worker, Pages; verify exact live
archives/UI, enabled gate, service denial and staff recovery, then queue the notice.
Production migration/deployment are separate from local implementation approval.
No real customer checkout, key activation, account restriction, refund, or fabricated
acceptance is a release test fixture.

Recovery preserves all document registries, historical acceptances and business
data. Once v4 is accepted, do not revert to code that forgets v4 or allows old
versions to satisfy current consent. Prefer a compatible roll-forward; never
restore the database automatically or edit an archived agreement.

## Local acceptance — December 3, 2026

At the local acceptance checkpoint, production migration, publication and email
queueing had not been performed. Validation passed 281 files / 2,063 tests in the
full regression suite, followed by 14 focused notice/SQL tests after final email
copy and durable-count reporting changes. Application and standalone notice
type checks, frontend/server/Worker builds, Worker dry run and SEO checks passed.

Twenty-one synthetic browser scenarios passed across Arabic/English desktop and
320/390px layouts, including current/historical client-profile evidence, stale
account rejection, failure/retry/decline controls, public archives, final email
copy and a real formula-safe CSV download with a text phone number. Browser QA
also exposed and fixed an authority-refetch/remount loop in the profile sheet.

Actual production-shaped SQLite and native local Cloudflare D1 verified migration
preservation, activation denial/rollback, exact document fingerprints, immutable
capture, repeat acceptance, later historical imports and idempotent notice rows.
Ten live EXPLAIN checks changed no production data and read/wrote zero business
rows. The two intentional audience scans are bounded one-off operator work.
Production email normalization was verified by aggregate only. Physical devices,
signed-in production journeys and provider delivery remain release follow-ups.

## Production release — December 3, 2026

The owner approved commit/push, migration149, Worker then Pages, and the customer
notice. v4 is published and the current-consent gate is enabled. The migration
preserved the existing registry and historical acceptance records and fabricated
no consent. All existing resource/variable bindings, configuration and schedules
were preserved. Seven Worker-stage and 33 final live checks verified health,
anonymous denial, exact policy/archive/application bytes, route privacy and
versioned document links.

The notice campaign contains 211 unique eligible customer addresses, reflecting a
new customer since the earlier preview. Staff/admin recipients are excluded.
Sending has started through the existing bulk lane; its current budget permits
one generic bulk row every five minutes, with priority pauses still respected.
Queueing is not proof of inbox delivery. Already accepted customers are not asked
to accept v4 again when the notice arrives.

A remote Wrangler import printed progress ahead of JSON after successfully
queueing the first 25 rows. The operator parser was repaired and regression-tested
before resuming the same campaign. Address/version deduplication preserved the
existing rows, including any already sent. Fifteen focused notice/SQL tests passed
for this operator-only follow-up; no application redeployment was required.

Read-only verification found real customer v4 acceptances with matching immutable
document fingerprints. No synthetic customer acceptance, order, activation,
restriction or refund was performed in production. Detailed release/recovery and
delivery-progress evidence is kept privately, separate from customer-facing copy.
