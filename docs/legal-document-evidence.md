# Versioned legal documents and acceptance evidence

The archived terms/refund links previously redirected from `.html` to an
extensionless Pages URL which the routing middleware returned as 404. Known
v1/v2/v3 archive routes now fall through to Pages Assets. Legacy `.html` links
remain compatible; unsupported document/version paths remain 404.

## Customer and staff review

Customer Order Details includes “Documents you agreed to”, using that order's
stored version and acceptance timestamp. The timestamp is displayed in Palestine
time through the shared academy locale; the stored UTC value is not changed.
Both documents can be opened independently or viewed in a print dialog. Printing
targets only the selected document iframe; customers can choose Save as PDF in
their browser's print dialog. No acceptance, purchase or order write occurs while
reviewing or printing a document.

Admin orders, the acceptance report and the customer profile share the same
strict version resolver. Missing/unknown versions show an unavailable notice;
they never silently fall back to v1. An order without an acceptance timestamp
does not receive a fabricated agreement panel. Public archives contain legal text,
not customer identity or request metadata.

## Version consistency

v1/v2 archive text is unchanged. The current public Arabic/English policy bodies
already included newer wording, including copier clauses absent from the June
v2 snapshot, while checkout still recorded v2. That historical mismatch cannot be
repaired by rewriting an old acceptance or replacing the v2 archive.

v3 archives preserve the currently published policy wording, with archive metadata
dated November 30, 2026 and version-bound cross-links. No legal clauses were added
or removed in this release. All new purchase, renewal, upgrade, copier and login
gate acceptances refer directly to the v3 archives and record v3. Existing recorded
v1/v2 acceptances remain valid under `any_recorded_version`; this release does not
force existing customers through another acceptance gate.

The v3 files are byte-preserved by `.gitattributes`. `shared/legalDocumentVersions.ts`
defines the known document paths and v3 SHA-256 values. Tests compare the rendered
current public policy bodies with their v3 archives and verify the archive hashes
against the database migration. Any future change to agreement wording needs a
new archive/version rather than an edit to a published document.

## New acceptance evidence

Additive migration148 creates `legal_document_versions` and
`legal_acceptance_documents`. The registry contains only the new v3 document pair,
paths and hashes. It does not assert acceptance-time hashes for historical records.

AFTER INSERT triggers record the document pair, source identity, customer ID,
accepted timestamp and evidence-recorded timestamp for new registered-version
order/account acceptances in the same transaction as the source insert. The
existing order-to-account synchronization trigger is retained. Each order has its
own evidence, while account acceptance keeps the existing one-row-per-version
semantics. Failure to save the evidence rolls back the source insert.

Registry/evidence rows are append-only. New fingerprinted source acceptances
cannot later change their identity, version or acceptance time; ordinary order
status/payment/fulfillment operations are unaffected. The migration does not
backfill hashes, modify old acceptances, create customers/orders/payments, issue
keys or grant services. No additional polling, scheduled job or provider message
is introduced.

## Recovery and verification

Deploy the additive migration before the v3 API Worker and then the frontend.
Preserve registered archives, evidence and existing business data during compatible
recovery. After v3 acceptances exist, an older frontend that lacks v3 documents or
silently maps unknown versions to v1 is not a compatible recovery. Prefer a
reviewed roll-forward repair; never restore the database automatically.

Validation covers unchanged historical archives, strict version resolution,
document hash/body consistency, existing acceptance-policy behavior, atomic
capture/rollback, native local D1 using fresh production DDL, actual local Pages
redirect handling, and customer/checkout/print UI with synthetic accounts.
Production business actions and actual customer acceptance are not test fixtures.
