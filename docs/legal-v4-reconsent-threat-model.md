# Policy re-consent threat model

## Scope and confirmed context

This change covers React consent controls, tRPC customer authorization, direct
Worker document/recording access, immutable D1 acceptance evidence, staff review,
and a one-off customer email queue. The existing public academy runs on Pages,
Workers, D1 and R2. The owner requires v4 acceptance to continue customer services
and selected all customer accounts excluding staff for the notice. Provider
credentials, unrelated account permissions, finance decisions and external Live
meeting moderation are outside this implementation.

## System and boundaries

```mermaid
flowchart LR
  Customer["Customer browser"] --> API["Authenticated Worker"]
  Staff["Authorized staff browser"] --> API
  API --> Evidence["D1 consent and registry"]
  API --> Media["Private media access"]
  Operator["Reviewed one off operator"] --> Queue["Audited outbox"]
  Queue --> Provider["Email provider"]
```

The browser is untrusted. Server identity, accepted version and server timestamps
bind evidence; browser IDs/timestamps cannot choose another customer. D1 registry
and capture triggers form an integrity boundary. Staff authorization controls
private evidence visibility. The operator's recipient snapshot crosses into the
queue; addresses and account roles may change before the provider accepts a send.

Evidence anchors: `backend/_core/trpc.ts` (`requireCustomerTerms`),
`backend/routers.ts` (`auth.termsStatus`, `auth.acceptTerms`, checkout procedures),
`backend/db.ts` (`getUserTermsAcceptanceStatus`,
`requireCurrentLegalDocumentRegistry`, `recordUserTermsAcceptance`,
`getClientTermsCompliance`, `getEmailOutboxRecipientBlockReason`),
`database/migrations/148_legal_document_acceptance_evidence.sql`, migration149,
`frontend/src/components/TermsAcceptanceGate.tsx`,
`backend/_core/worker.ts`, both playback token modules, and
`backend/services/policy-update-notice.service.ts`.

## Assets and attacker capabilities

Protect agreement/version integrity, customer identity and evidence privacy,
service access, staff recovery, recipient privacy, email capacity and history.
A customer can bypass React, submit arbitrary RPC inputs, replay requests, keep
stale tabs/tokens and switch accounts. They cannot create a staff/admin server
identity, sign media tokens, invoke the operator's D1 workflow, or edit D1 triggers
without a separate compromise. No browser-controlled policy or email HTML is used.

## Prioritized abuse paths

| Threat | Likelihood / impact | Controls and residual limit |
| --- | --- | --- |
| Use v1–v3 consent or a direct RPC call to bypass v4 | High / high | Current-version server gate, literal version input, removed checkout grace, indexed current-consent activation guard. Auth/Support recovery exemptions are deliberate. |
| Reuse another account/session's cached status or checked checkbox | Medium / high | Account/sign-in query keys, server account validation on status and consent writes, keyed component state, version-bound checkbox, API enforcement. A cookie changed in another tab cannot accept for the newly signed-in account. Browser cache is never authorization. |
| Forge acceptance for another identity/time or replay concurrent submits | Medium / high | Trusted server identity/time, affirmative literal input, unique account/version row and atomic immutable hash evidence. Repeats return original evidence. |
| Save v4 before its exact document registry exists | Medium / high | Fingerprint preflight before consent/checkout writes; missing database/registry fails closed. Archives and registry are immutable. |
| Bypass through direct documents or an older playback capability | Medium / high | Cookie-based media checks and policy-version-bound signed tokens. Existing public asset URLs/downloaded bytes and external meeting links are outside revocation coverage. |
| Change or erase what an earlier customer accepted | Low / high | Preserve v1–v3 bytes; append-only registry/evidence and source identity/version/time triggers. Recovery must preserve v4 evidence and compatible code. |
| Duplicate a notice after partial failure, or expose the audience | Medium / medium | One version/address-hash dedupe key; individual audited queue rows; no recipient lists in bodies; bounded batches. Existing provider timeout ambiguity remains subject to the established outbox behavior. |
| Send to staff, changed/deleted accounts, or a suppressed mailbox | Medium / medium | Normalized staff/admin exclusions, per-insert account check, send-time account/role/address recheck and existing provider suppression. No override or forced drain. |
| Make a campaign delay login/payment mail or add per-range SQL work | Medium / medium | Bulk lane; no new schedule/polling. Signed media verifies version without SQL. Indexed status/registry reads; bounded one-off audience work. |

## Validation and remaining limits

Targeted route tests exercise stale/forged versions, failed persistence, anonymous
and cross-account calls, protected-service denial and staff/admin access. Actual
ORM/SQLite tests exercise schema names, indexed queries, historical imports,
concurrent idempotence, activation rollback, immutable capture and queue retries.
Browser QA must cover both languages, narrow layouts, account/session switches,
error/retry/decline paths and current versus historical staff evidence.

Publication must verify live document bytes, code, schema and gate configuration
before queueing. Test/provider acceptance cannot establish inbox delivery or legal
enforceability. Staff misconduct decisions remain human, documented actions.
