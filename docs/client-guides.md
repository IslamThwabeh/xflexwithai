# Client how-to guides

`/guides` is a signed-in guide library in the client menu above Support, with a
dashboard shortcut. LexAI and Recommendations each have a contextual help button
that opens the related collection in a dialog without navigating away. Closing
the dialog pauses playback and removes its video source; LexAI draft input stays
in the parent page. No video autoplays or preloads its content.

The eleven Arabic recordings are grouped into Getting started (2), Packages and
subscriptions (4), Recommendations (1) and LexAI (4). English interface labels
describe the same Arabic recordings. The student workspace tour is the first
guide; the existing contextual LexAI and Recommendations collections are retained.
The library is available before service activation and while survey access is
blocked. Normal sign-in, account restrictions and terms requirements still apply.
Watching does not invoke an activation procedure, consume a service day or grant
access to a paid feature. Existing LexAI/recommendation access gates are unchanged.

## Media

- Catalog: `shared/clientGuides.ts`.
- Source mapping and privacy windows: `scripts/client-guides.manifest.json`.
- Additional onboarding mapping: `scripts/client-guides-onboarding.manifest.json`.
- Preparation: `scripts/prepare-client-guides.ps1 -SourceDir '<source directory>'`.
- Additional guides use `-ManifestPath scripts/client-guides-onboarding.manifest.json`
  and a separate `-OutputDir`. Reviewed trims remove personal login/mailbox/OTP,
  activation-key/email, app-switcher contact and personal referral screens. Trimmed
  video is re-encoded so an earlier keyframe cannot reveal removed screens. Source
  files are not modified. The retained clips cover the workspace, package/renewal,
  Live ordering, proof upload and the activated Live workspace.
- Prepared output: ignored `output/client-guides/`; originals are untouched.
- Portrait H.264/AAC video uses MP4 fast-start. The original six guides retain
  their existing preparation: four remuxed and two with gallery thumbnails
  blurred during reviewed photo-picker intervals, with audio copied unchanged.
  New clips with privacy trims are re-encoded; untrimmed additions are remuxed.
- Clean JPEG posters are bundled under `frontend/public/images/client-guides/`.
- Videos are stored in private bucket `xflexacademy-client-guides`, bound as
  `CLIENT_GUIDES_BUCKET`, under `client-guides/v1/<slug>.mp4`.
- `clientGuides.playback` requires a signed-in account and issues a two-hour,
  guide-specific playback token. `/api/client-guides/<slug>/stream` validates it
  before reading storage. It supports GET, HEAD, single byte ranges and CORS;
  responses are private/no-store and noindex. Video URLs are temporary bearer
  links, not DRM, and remain valid until their two-hour expiry.
- Deploy the API Worker before the frontend. No database migration is needed.

## Verification

- TypeScript and production frontend/Worker builds passed.
- 24 focused tests passed for signed-in/no-service guide access, anonymous and
  arbitrary-object rejection, token scope/expiry, range/HEAD/preflight behavior,
  missing files, and the existing recording routes. The SEO middleware checks
  include `/guides` as a private, noindex, no-store application route.
- All six prepared MP4 files played and sought in an isolated Chromium session.
  Browser checks used client fixtures and actual prepared video bytes, covering
  category filters, no autoplay, signed-out redirect, the mobile menu, English UI,
  and a signed-in client without active services and with an outstanding survey.
- Contextual dialog checks verified the four LexAI guides and one recommendation
  guide, retained LexAI draft text, playback cleanup on close, mobile layout, and
  the dashboard shortcut. Screenshots: `output/playwright/client-guides/`.
- All six remote R2 objects were downloaded and their SHA-256 hashes matched the
  reviewed prepared files (`output/client-guides/storage-verification.json`).
- No client subscription, activation, account password, order or payment was
  changed during verification. Existing mobile navigation emits a Radix missing
  description warning; the new guide dialogs include titles and descriptions.

## Additional onboarding guides — 2026-11-30

- Published five additional guides: student workspace tour (6:25), package and
  renewal review (0:23), Live Package order (1:00), payment proof/order follow-up
  (0:36), and the activated Live workspace (0:53). The library now contains eleven
  guides, with a new Packages and subscriptions category. Existing contextual
  LexAI and Recommendations guides remain available.
- Removed personal login/mailbox/OTP, activation-key/email, app-switcher contacts
  and personal referral screens from the additional recordings. Original source
  files remain unchanged. This is a workspace/Live walkthrough, not a publication
  of the omitted personal activation-key demonstration.
- Runtime source `7afd3557e4a53cc4a4724c6018870d1aff992fbe` is pushed and live at
  `https://xflexacademy.com/guides`. The API Worker was deployed before Pages.
  All existing bindings, schedules and configuration were preserved; no database
  migration or customer business-record change was needed.
- Validation passed: 42 existing guide-access/playback/session tests, TypeScript,
  frontend/server/Worker builds, SEO/privacy checks, Worker dry run, and six
  Arabic/English browser cases at 320/390/1440 pixels. The actual five prepared
  videos played and sought in isolated Chromium with a synthetic signed-in
  account. All five uploaded objects were downloaded and matched by SHA-256.
  Twelve Worker-stage and 23 final live endpoint/asset/private-route checks passed.
- Physical-device behavior and signed-in production playback remain unverified.
  These checks do not establish resolution of a customer's device-specific
  browser or home-screen shortcut exit.

## Additional onboarding guides — 2026-11-30

- Published five additional guides: student workspace tour (6:25), package and
  renewal review (0:23), Live Package order (1:00), payment proof/order follow-up
  (0:36), and the activated Live workspace (0:53). The library now contains eleven
  guides, with a new Packages and subscriptions category. Existing contextual
  LexAI and Recommendations guides remain available.
- Removed personal login/mailbox/OTP, activation-key/email, app-switcher contacts
  and personal referral screens from the additional recordings. Original source
  files remain unchanged. This is a workspace/Live walkthrough, not a publication
  of the omitted personal activation-key demonstration.
- Runtime source `7afd3557e4a53cc4a4724c6018870d1aff992fbe` is pushed and live at
  `https://xflexacademy.com/guides`. The API Worker was deployed before Pages.
  All existing bindings, schedules and configuration were preserved; no database
  migration or customer business-record change was needed.
- Validation passed: 42 existing guide-access/playback/session tests, TypeScript,
  frontend/server/Worker builds, SEO/privacy checks, Worker dry run, and six
  Arabic/English browser cases at 320/390/1440 pixels. The actual five prepared
  videos played and sought in isolated Chromium with a synthetic signed-in
  account. All five uploaded objects were downloaded and matched by SHA-256.
  Twelve Worker-stage and 23 final live endpoint/asset/private-route checks passed.
- Physical-device behavior and signed-in production playback remain unverified.
  These checks do not establish resolution of a customer's device-specific
  browser or home-screen shortcut exit.

## Production release — 2026-11-07

- Source `1ed53b8` is pushed to `origin/codex/live-package-phase-a`.
- Worker version `fcae65bf-b33f-4db9-8fc1-b47db737b08d` is active at 100%, with
  `CLIENT_GUIDES_BUCKET` bound to the private guide bucket.
- Pages deployment `f0b91f40-98b2-4866-9cab-124d6e9c9459` reports source `1ed53b8`:
  `https://f0b91f40.xflexwithai.pages.dev` / `https://xflexacademy.com/guides`.
- Production guide, LexAI, Recommendations and dashboard routes returned the new
  application shell with private/no-store and noindex headers. Entry, guide,
  library, help-button and service JavaScript files plus all six posters matched
  local release SHA-256 hashes.
- API health, anonymous playback-query rejection, all six anonymous stream
  rejections and the allowed range-request CORS preflight passed. The R2 public
  development URL is disabled. Signed-in browser playback was tested with
  isolated client fixtures and the actual prepared files; no real customer
  credentials or account changes were used for the production checks.
