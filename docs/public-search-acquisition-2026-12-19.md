# XFlex Academy search, privacy and acquisition audit

19 December 2026 · Internal engineering and marketing review · Local changes only

## Executive summary

Google Web clicks fell from **135 to 71** in consecutive 28-day windows, down 47.4%. The English and Arabic homepages lost 63 clicks between them. The main problem to investigate is reduced visibility for the brand and its homepages. No evidence established a single cause. All 42 current sitemap URLs returned 200 with correct self-canonicals. Google had read all 42. Nine English URLs were still outside the index in the latest coverage report. The single 404 concerned a separate media host.

The most urgent local fixes concern measurement. A visitor previously triggered GA4 before choosing, automatic outbound measurement included a WhatsApp number, localized checkout was missed and a failed email could count as a lead. The new build addresses those issues. **Production still runs the previous code.** No search submissions, account edits, DNS or hosting changes, actual registrations, payments, messages, commits, pushes or deployments were made.

### Scope and architecture

The canonical origin is `https://xflexacademy.com` as defined in `shared/seo.ts`, verified in the signed-in Google domain property, Bing and live responses. The request spelling omits an “e”. The working branch was `codex/live-package-phase-a` at `52c1891`. The one pre-existing untracked text file was left untouched. There is no root README. Reviewed AGENTS, project context, December performance notes, repository SEO tests and build scripts.

React 19, TypeScript, Wouter and Vite serve a bilingual app with localized static HTML generated at build. Public articles combine curated content and the public API. The custom administration system supplies content and packages. There is no separate WordPress installation in this project. Cloudflare Pages serves the frontend and routing middleware. The API is a separate Worker using tRPC, D1 and R2 with a Node server build for the project. Production uses the repository's separate Worker and Pages release scripts. The Pages production branch is main. This release needs **both components**, including the contact mutation. Do not publish the docs, test output or private notes in the web root.

## Findings and priorities

Status key for all tables and sections

- **V** — Completed and verified
- **L** — Implemented but awaiting deployment
- **A** — Requires account access
- **P** — Requires owner approval
- **B** — Requires additional business information
- **N** — Not applicable

| ID | Severity | Area and prior behavior | Action and current result | Status |
|---|---|---|---|---|
| 01 | High | All static pages loaded gtag before a choice | Removed inline initialization, added bilingual opt-in and withdrawal, default-denied consent commands and isolated tag loading | L |
| 02 | High | Enhanced Measurement sent a full WhatsApp destination alongside the intended click | Separate the tag document from site links and form fields. Retest outbound clicks with the real tag and block collection | L |
| 03 | High | Contact returned success even on a provider exception or skipped delivery | Require provider acceptance. Preserve the draft and show a localized retry path. A provider acceptance does not prove inbox receipt | L |
| 04 | High | Production dependency audit reported 10 high and 8 moderate findings | Applied version-scoped pnpm patches and verified the resulting audit. Two low findings remain | L |
| 05 | High | Homepages lost 63 clicks | Clarify Arabic-language teaching in English, local relevance in Arabic and the package comparison action. Monitor brand rankings, country and device mix | L |
| 06 | Medium | Both localized checkout paths were omitted and the anonymous account gate could count as checkout | Recognize known localized slugs. Require authentication, pricing and Live availability. Preserve order reuse guard | L |
| 07 | Medium | Registration impressions counted as starts. Embedded checkout registration missed starts | First field change per mounted form, then successful mutation only. Updated focus, contrast and error announcements | L |
| 08 | Medium | Prerendered schema remained when React appended another set or moved to account pages | Mark and replace schemas, remove public metadata on private navigation, add article organization and breadcrumbs, share FAQ answers | L |
| 09 | Medium | Build date overwrote meaningful sitemap dates | Use known edit dates on eight route pairs. Omit unknown dates and retain article timestamps | L |
| 10 | Medium | Thin public guides, outdated privacy notice and weak internal links | Shared course guides, visible course enquiry links, registration instructions, free lesson descriptions, updated privacy notice and footer controls | L |
| 11 | Medium | Excessive initial mobile images and development file attributes in production | Fetch mobile story images near the viewport and restrict JSX source locations to development. More JavaScript work is needed | L |
| 12 | Medium | Production injects Cloudflare Insights independently of the repository | Review the edge beacon's purpose, disclosure and configuration. Site consent does not control this injected script | P |
| 13 | Medium | GA4 imports, attribution configuration, account destinations and remarketing are unknown | Check linked accounts, auto-tagging, Enhanced Measurement, key events and duplicates in GA4 and Ads | A |
| 14 | Medium | Bing lists 24 discoveries and flags content depth, descriptions and inbound links | Inspect child sitemap counts again after the next crawl. Earn relevant education links. No mass resubmission | V |
| 15 | Low | Some enrollment details, a telephone channel and map pin lack confirmation | Confirm public contact channels, course facts and approved wording before adding them | B |
| 16 | Low | Two KaTeX findings remain | Test a compatible parent-library upgrade separately. The advisory's patched 0.18 line crosses the installed 0.16 compatibility range | P |
| 17 | Low | Video hostname root returns 404 and old URLs appear in coverage | Leave the media root alone. Keep meaningful legacy redirects and private exclusions | V |

## Google Search Console and Bing

**V** — Signed-in Chrome, Google domain property, Web (text), reporting through 17 December. Impression totals shown in thousands are Google's rounded values.

| Period | Clicks | Impressions | CTR | Average position |
|---|---:|---:|---:|---:|
| 20 Nov–17 Dec | 71 | 694 | 10.2% | 7.0 |
| Previous 28 days | 135 | 1.06K | 12.8% | 4.8 |
| 18 Sep–17 Dec | 285 | 2.89K | 9.9% | 5.3 |
| Six-month selector, available chart 13 Aug–17 Dec | 432 | 3.51K | 12.3% | 5.5 |

| Landing page | Clicks previous → current | Impressions previous → current | Interpretation |
|---|---:|---:|---|
| /en | 95 → 55 | 734 → 392 | CTR improved from 12.9% to 14%. Position dropped from 4.5 to 6.8. Investigate lost reach first |
| /ar | 38 → 15 | 347 → 284 | CTR dropped from 11% to 5.3%. Position moved from 5.7 to 7.3 |
| /ar/articles/trading-mafia-palestine-arab-world | 2 → 1 | 68 → 61 | Current position 5.4. Small numbers |
| /en/contact | 0 → 0 | 106 → 81 | Current position 2.9. Clarified course enquiries and channels |
| /en/gifts | 0 → 0 | 24 → 69 | Current position 2.2. Named the lessons, articles and events |
| /en/packages/basic | 0 → 0 | 7 → 6 | Position 6.5. Insufficient volume for CTR conclusions |
| /ar/about | 1 → 0 | 18 → 5 | Watch only |

Page impressions can overlap when multiple results appear for a query. High positions and no clicks on secondary pages may reflect sitelinks. The figures alone cannot establish cannibalization.

| Three-month query | Clicks | Impressions | CTR | Position |
|---|---:|---:|---:|---:|
| xflex | 46 | 1,364 | 3.4% | 5.1 |
| xflex academy | 24 | 33 | 72.7% | 1.0 |
| x flex | 7 | 83 | 8.4% | 3.8 |
| flex academy | 2 | 86 | 2.3% | 6.6 |
| اكس فليكس | 0 | 22 | 0% | 2.5 |
| x-flex | 0 | 14 | 0% | 5.7 |

In the latest 28 days “xflex” had 12 clicks from 278 impressions at position 7.5, whereas “xflex academy” held position 1. Focus the homepages on the full academy name and Arabic trading education. Use Basic for beginner intent and Comprehensive for assisted practice. Keep Gifts as a directory and Free Content as the actual library. No evidence justifies creating duplicate spelling pages or merging language versions.

### Indexing

The sitemap index was submitted 15 August and successfully read 17 December with 42 pages and zero videos. The 14 December all-known coverage snapshot showed **33 indexed, 28 excluded**. Comparing its actual examples with the live sitemap yields nine current exclusions and 19 other examples by count. The snapshots differ in date. This reconciliation is not a fresh Google URL Inspection of all 42.

| Reason | Count | Current interpretation |
|---|---:|---|
| Crawled, currently not indexed | 8 | Five current English paths in the inventory below. Three historical paths now 301 to the Arabic equivalents, including the video query |
| Discovered, currently not indexed | 4 | English articles index, editorial author, VIP bot plan and risk disclosure |
| Page with redirect | 7 | Checked representative host, root and legacy redirects. No redirect error category shown |
| Excluded by noindex | 3 | Sign-in and support-entry variants, intentional |
| Blocked by robots | 3 | Older login, register and auth examples. Current robots disallows /api/ for the generic group. Authentication remains private |
| Alternate with correct canonical | 2 | Tagged Arabic homepage variants. Keep clean canonical and campaign links |
| Not found | 1 | videos.xflexacademy.com root reproduced 404. Outside current sitemap |
| Soft 404 | 0 | No separate duplicate or wrong-canonical error category shown |

Google reported no manual actions or security issues, zero non-HTTPS examples and three HTTPS examples. Breadcrumbs displayed zero valid and zero invalid items. Neither mobile nor desktop had enough Chrome UX Report data over 90 days. These are report snapshots, with no guarantee of sitewide security, rich results or good field performance. No validation, indexing, removal or live-inspection request was submitted.

Bing's home chart showed **3 clicks and 111 impressions** from 19 September to 17 December. Its sitemap table reported success on 17 December with 24 discovered URLs. The three-month AI Performance view showed 12 Microsoft Copilot and partner citations and a displayed average of 0 cited pages. Citations are not visits. IndexNow showed introductory information. A verification file and submission script exist, but delivery history was not established. No IndexNow submission was made.

### Complete current URL inventory

**V** — The suffixes below exist under both `/ar` and `/en`. Every pair was fetched without redirect following and compared with the initial local production build. All had matching title, description, self-canonical, robots value, heading count, language links, schema types, visible text length, links and extracted assets. This was a field comparison, not a byte comparison. “—” means absent from the reported current exclusion examples.

| Suffix | Arabic HTTP | English HTTP | English exclusion |
|---|---:|---:|---|
| Home | 200 | 200 | — |
| `/about` | 200 | 200 | — |
| `/articles` | 200 | 200 | Discovered |
| `/articles/trading-mafia-palestine-arab-world` | 200 | 200 | Crawled |
| `/articles/what-sits-behind-trading-profits` | 200 | 200 | — |
| `/articles/when-free-signal-channels-become-a-trap` | 200 | 200 | Crawled |
| `/authors/xflex-editorial-team` | 200 | 200 | Discovered |
| `/careers` | 200 | 200 | — |
| `/contact` | 200 | 200 | — |
| `/editorial-policy` | 200 | 200 | — |
| `/events` | 200 | 200 | — |
| `/faq` | 200 | 200 | — |
| `/free-content` | 200 | 200 | Crawled |
| `/gifts` | 200 | 200 | — |
| `/packages/basic` | 200 | 200 | — |
| `/packages/comprehensive` | 200 | 200 | — |
| `/privacy` | 200 | 200 | — |
| `/project/vip-bot-plan` | 200 | 200 | Discovered |
| `/refund-policy` | 200 | 200 | Crawled |
| `/risk-disclosure` | 200 | 200 | Discovered |
| `/terms` | 200 | 200 | Crawled |

All three child maps plus the index were readable. Each document had one prerendered H1 and three language links including x-default. Each URL had at least one incoming link from another prerender. No separate static pagination was present. The 11 additional same-origin assets extracted from the baseline shells, including icons, article covers, social image, hero variants, CSS and entry JS, returned 200. No broken internal shell link was found. Private login, dashboard, admin and Basic checkout returned noindex. HTTP and www each led to the HTTPS apex, whose root redirects to /ar. The extra root hop is retained because hosting changes were excluded. Dynamic authenticated media, every external social destination and offsite link availability were outside this crawl.

## Measurement, consent and advertising

**V** — The direct GA4 measurement ID is `G-FF2Z99PWHG`. Kept the existing Vite override and HTML ownership verification, including the Facebook domain-verification meta tag. Verification tokens do not identify an advertising pixel. No other application tracking ID was verified. The gtag.js host does not establish a Tag Manager container. No GTM container, AW conversion label, explicit remarketing snippet, Meta Pixel, Conversions API sender, TikTok Pixel, Snap Pixel or Clarity implementation was found in the acquisition code or sampled live requests. Bing's Clarity menu alone is insufficient evidence of installation. Cloudflare's injected performance beacon was detected and blocked in tests. Google Fonts is a separate third-party request.

**L** — Previously the prerender loaded GA4 before any consent and a separate client initializer covered app-shell routes. The new single client loader uses basic consent mode. No Google measurement script or request until opt-in. Consent defaults to denied before config, then only analytics_storage is granted. ad_storage, ad_user_data and ad_personalization remain denied. There is no advertising opt-in for an inactive integration. Google signals and ad personalization remain disabled. The choice is stored in local storage on that browser until changed or cleared. Withdrawing sets the GA disable flag, updates consent, removes the frame and clears accessible GA cookies and AI session classification. Earlier events cannot be recalled. Storage failures fail closed. Essential functions remain available without analytics consent.

The inline notice uses normal page flow, with equal accept and reject controls, a privacy link and native keyboard-accessible dialog. The two public footers let visitors reopen preferences. The revised Arabic and English privacy notice discusses account, payment, service providers, messaging, analytics and withdrawal. Preserve historical contractual terms and evidence. Obtain a policy review for retention, international transfers, edge analytics and any future advertising use. No legal compliance claim.

**Verification** — A separate clean Chrome session loaded the existing Google library on real public pages and then against the local build. Collection endpoints were intercepted, including www.google-analytics.com and www.google.com. These endpoint observations do not establish two GA properties or two counted conversions. Testing the ordinary tag directly against real link markup caught the automatic click carrying the WhatsApp destination. The final consented build loads the library in a same-origin, non-indexed empty document and queues explicit events. The final intercepted outbound test produced the intended contact events without the automatic link, form or empty-document scroll events. This isolates DOM listeners, not the security privileges of a same-origin third-party script. Recheck the normalized frame URL, cookie continuity and actual account reporting after approval. No GA reports were used to infer account-side deduplication.

### Event reference

Intended parameters include localized page path, content language, safe location, referrer origin or eligible public path, and package identifiers where relevant. Only restricted UTM labels are retained. Raw advertising click IDs, arbitrary query values, fragments, referral codes, free text, passwords, student identifiers and message bodies are excluded from explicit events. Links and redirects retain the original campaign URL where applicable. No pre-consent marketing storage or retroactive tracking. If visitors defer consent until a later page, some source attribution can be lost.

| Event | Trigger and interpretation | Ads recommendation |
|---|---|---|
| page_view | Deduplicated eligible route view. Automatic initial page view disabled. Includes page type and optional AI referrer class | Diagnostic |
| select_item | Click on a known course package, including comparison links | Secondary |
| view_item | Resolved package page with item, course name, language, category and displayed ILS amount | Secondary |
| contact_click | WhatsApp, email, telephone or contact-page click, placement and applicable course ID only | Secondary |
| select_content | Registration CTA | Secondary |
| registration_start | First form change with consent, including embedded registration | Secondary |
| sign_up | Successful registration response, method and referral presence only | Primary for registration campaigns |
| generate_lead | Enquiry accepted by a mail provider. Failed, invalid and suppressed requests excluded | Primary for enquiry campaigns, audit lead quality |
| begin_checkout | Authenticated checkout with package pricing and eligible Live state | Secondary |
| order_request | New accepted order request and actual quoted ILS amount. Existing intent reuse excluded | Secondary pending qualification |
| file_download | Click on a matching free-library document download endpoint when available | Diagnostic only |
| purchase, enrolment | No reliable new payment or activation confirmation in this browser journey | Do not enable now |

**A** — In GA4 and Ads confirm the property owner, linked destinations, currency, retention, Enhanced Measurement, key events, import source, auto-tagging, counting method and campaign-specific goals. A missing direct Ads tag does not rule out GA4 imports. Avoid counting both a direct and imported outcome as primary. Use one objective per campaign and keep clicks separate from accepted outcomes. Do not optimize to order amount as paid revenue. Before a purchase integration, require auditable payment confirmation, a stable non-personal transaction ID, deduplication, refund handling and a consent basis. Enrollment may follow a separate activation step. The isolated frame changes automatic engagement and scroll semantics, so annotate the release in reporting.

**B / N** — The published telephone number is labeled for WhatsApp. Telephone behavior was checked with a synthetic link only. Obtain confirmation before offering voice calls or a map pin. No independent consultation booking, trial request or brochure was verified. No document is currently listed in the public free-library document registry. No new Meta integration without a verified ID and approval. Review advertising eligibility for trading-related services, target regions and claims in each platform before spending.

## Content, structured data and discovery

**L** — The homepage now names the Arabic learning path and leads to the comparison section. Basic targets beginners and explains chart reading and planning. Comprehensive covers practice, conditions and support. Both retain dynamic price, VAT, payment and eligibility logic, with links to compare, enquire, try lessons, review terms and read risk information. Anonymous checkout retains the account gate. Back links keep the selected language. The free library reads the actual video query and its static summary uses the three published library definitions. FAQ answers now share their source with schema for the marked subset. An unsupported LexAI success-rate claim was removed.

**B** — Confirm instructor names and bios, evidence for licensing and qualifications, exact lesson duration, schedules, certificate details, required experience for specific cohorts and publishable outcomes. The existing Live campaign and private course readers remain intentionally outside the canonical inventory. No invented Offer, CourseInstance, Event, LocalBusiness, rating, review or fixed fee was added. Dynamic courses and promotions must never be presented as permanent guarantees.

**V / L** — EducationalOrganization, WebSite, WebPage, Course and BreadcrumbList remain on the appropriate public pages. Course language reflects Arabic instruction, independently of page language. Articles identify the organization publisher and breadcrumb trail. Only existing published reviewer data is used. JSON parsing and DOM checks establish syntax and page consistency, not Google rich-result eligibility. The course-list feature has separate list requirements. Two published package pages do not justify inventing a third course. Do not forecast FAQ rich results. Verify representative public URLs after deployment with Google's Rich Results Test and URL Inspection.

Robots policy, sitemaps, bilingual alternates, x-default, feeds, verification file, llms.txt and IndexNow support were retained. The existing rules allow public reading by search and named AI agents. No claim that llms.txt confers ranking or citation benefits. The strongest next content opportunity is an original Arabic beginner guide linked to the free videos, risk disclosure and Basic course, reviewed by a named educator where evidence permits.

## Performance and usability

**V** — Lighthouse 13.6.0 mobile on the Arabic homepage, local uncompressed production files, simulated throttling, external HTTPS blocked, live API unavailable to the lab. One before run and one isolated final run. Unavailable API calls, font delivery, local caching and CPU variability limit comparability with production.

| Lab metric | Before | Final |
|---|---:|---:|
| Performance | 52 | 49 |
| Accessibility / SEO | 100 / 100 | 100 / 100 |
| First contentful paint | 2.73 s | 2.73 s |
| Largest contentful paint | 10.56 s | 8.03 s |
| Cumulative layout shift | 0 | 0 |
| Total blocking time | 522 ms | 931 ms |
| Total transfer | 1,905,097 B | 1,248,765 B |
| Estimated image opportunity | 537,835 B | 41,595 B |
| Entry JS, Vite raw / gzip | 735.56 / 215.57 kB | 709.47 / 215.31 kB |
| Home JS, Vite raw / gzip | 144.55 / 32.27 kB | 111.62 / 29.13 kB |

The final lab page transferred about 34% fewer bytes. LCP was still well above 2.5 seconds. The score and blocking time worsened. An additional concurrent run scored 39 with 3.68 s blocking time, demonstrating sensitivity to local load. No claim of a consistent speed gain. The final audit estimated 294 KiB unused JS and 24 KiB unused CSS. The main bundle still exceeds Vite's warning threshold. Profile main-thread work and defer noncritical dependencies before further code splitting. Font CSS is render-blocking with display swap. Consider a measured font-subsetting experiment. Hashed production assets support long-lived caching and HTML revalidates.

Single live Chrome navigation timings with blocked telemetry and API calls gave approximate document response starts of 487 ms on Arabic mobile and 297 ms on English desktop. These are isolated network samples. Real-user LCP, CLS and INP were unavailable. No independent PageSpeed field score, physical device, full assistive technology assessment or payment test is claimed. Use field targets of 2.5 s LCP, 200 ms INP and 0.1 CLS at the 75th percentile when volume permits.

## Defensive review and validation

The public server returned nosniff and strict-origin-when-cross-origin. The sampled HTML response did not show a sitewide enforced CSP or HSTS. Evaluate both separately with hosting approval and an inventory of media and third-party origins. The analytics document has a same-origin frame ancestor rule. No intrusive production probing. A limited tracked-source pattern check found no matching private keys or common cloud, GitHub or live payment key patterns in the reviewed code. This does not certify the entire history or environment.

The production pnpm audit moved from 22 reported findings (10 high, 8 moderate, 4 low) to two low KaTeX findings. The counts concern dependency resolution, not confirmed production exploitability. Scoped upgrades cover body-parser, path-to-regexp, DOMPurify, qs, uuid, ws, form-data, follow-redirects, semver, lodash and nanoid. The initial outdated check found 78 entries with a different latest version. Avoid broad upgrades alongside a conversion release. Existing peer warnings involve the development JSX plugin with Vite and OpenAI with Zod. Review those migrations separately.

| Local check | Outcome |
|---|---|
| Node 24.22.1, frozen pnpm install, install scripts disabled | Passed |
| Production build, Worker build, TypeScript | Passed with a Vite bundle-size warning and existing Zod annotation warnings |
| Sitemap and middleware | 36 localized static pages, six article pages, canonical and private routes, redirects, noindex and 404 checks passed |
| Vitest | Final rerun passed all 2,227 tests across 295 files. The 22 focused checks also passed and are included in that total |
| Final static HTML | Parsed 132 JSON-LD blocks on 42 pages. Each page had one H1, no development source attributes and no early Google tag |
| Chrome with simulated requests | 96 route checks across Arabic and English at 375, 390, 768 and 1440 pixels. All eight scenarios passed with mocked API and media responses |
| Actual GA tag, blocked collection | English 390 px outbound test passed. No real leads or payment data submitted |
| Git diff hygiene | Passed |

Reproduce with the project runtime and installed Chrome. Run `npm run build`, `npm run build:worker`, `npm run check`, `npm run test:seo`, `npm test -- --maxWorkers=4` and `node scripts/test-public-acquisition.mjs`. The browser suite serves local artifacts on an intercepted test origin, supplies fictional API responses and prevents all network forwarding. It exercises accept, reject, persistence, withdrawal, keyboard dismissal, menu navigation, both courses, the free-content screen, FAQ, privacy, article list and detail, contact failure and success, registration, checkout gating and a simulated unpaid order. Video playback and real staff delivery are excluded.

### Changed files

- `backend/routers.ts`
- `frontend/index.html`
- `frontend/public/analytics-frame.html`
- `frontend/src/App.tsx`
- `frontend/src/main.tsx`
- `frontend/src/contexts/LanguageContext.tsx`
- `frontend/src/lib/analytics.ts`
- `frontend/src/components/AnalyticsTracker.tsx`
- `frontend/src/components/CookiePreferences.tsx`
- `frontend/src/components/LocalizedPublicPage.tsx`
- `frontend/src/components/RegisterForm.tsx`
- `frontend/src/components/public/CinematicPublicLayout.tsx`
- `frontend/src/components/public/PackageGuide.tsx`
- `frontend/src/components/public/PrivacyNotice.tsx`
- `frontend/src/pages/ArticleDetail.tsx`
- `frontend/src/pages/Auth.tsx`
- `frontend/src/pages/Checkout.tsx`
- `frontend/src/pages/CinematicHomePage.tsx`
- `frontend/src/pages/Contact.tsx`
- `frontend/src/pages/FAQ.tsx`
- `frontend/src/pages/FreeContent.tsx`
- `frontend/src/pages/Gifts.tsx`
- `frontend/src/pages/PackageDetails.tsx`
- `frontend/src/pages/PrivacyPolicy.tsx`
- `functions/_middleware.js`
- `package.json`
- `pnpm-lock.yaml`
- `scripts/generate-seo.ts`
- `scripts/test-public-acquisition.mjs`
- `scripts/test-seo-middleware.mjs`
- `scripts/test-seo.ts`
- `server/analyticsIntegrationUi.test.ts`
- `server/analyticsTracking.test.ts`
- `server/contactDelivery.test.ts`
- `shared/academyFaq.ts`
- `shared/seo.ts`
- `vite.config.ts`
- `docs/public-search-acquisition-2026-12-19.md`

The audit itself lives under docs. Diagnostic logs and screenshots are local under output/playwright and are excluded from the Pages artifact.

## Next 30 days

1. **Days 1–3 · P** — Review the bilingual copy and privacy notice. Review the remaining KaTeX risk and Cloudflare beacon setting. Approve a source push and coordinated Worker and Pages release separately. Keep the previous releases available for rollback.
2. **Days 4–7 · P / A** — After approval, deploy the Worker first so delivery failures are reported correctly, then Pages. Verify the exact build, real frame routing, all 42 URLs, noindex controls and both languages. Confirm Analytics and Ads configurations. Do not submit indexing requests without separate authorization.
3. **Days 8–14 · B** — Collect verified instructor, course and schedule evidence. Improve the beginner guide and the four discovered English pages with genuinely useful material. Review the Bing child maps and relevant editorial partnerships.
4. **Days 15–21 · V / A** — Measure LCP and main-thread tasks on a consistent test profile. Investigate brand query loss by page, country, device and search appearance. Check provider-accepted enquiries against actual inbox follow-up in aggregate.
5. **Days 22–30 · A** — Compare equivalent 28-day periods while separating pre-consent and post-consent measurement. Review English indexing, clicks, CTR, qualified enquiries, registrations and verified payments independently. Decide whether the next priority is content, performance or conversion optimization.

## Official references checked

- [Google consent mode setup](https://developers.google.com/tag-platform/security/guides/consent) and [GA4 Enhanced Measurement](https://support.google.com/analytics/answer/9216061) inform the tag gate and automatic-click tests.
- [GA4 event reference](https://developers.google.com/analytics/devguides/collection/protocol/ga4/reference/events), [Ads conversion imports](https://support.google.com/google-ads/answer/2375435) and [primary and secondary actions](https://support.google.com/google-ads/answer/11461796) inform the measurement plan.
- [Search Console indexing](https://support.google.com/webmasters/answer/7440203) and [sitemap dates](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) guide coverage interpretation and lastmod handling.
- [Google structured data gallery](https://developers.google.com/search/docs/appearance/structured-data/search-gallery), [courses](https://developers.google.com/search/docs/appearance/structured-data/course), [breadcrumbs](https://developers.google.com/search/docs/appearance/structured-data/breadcrumb) and [AI discovery](https://developers.google.com/search/docs/appearance/ai-features) distinguish markup from feature eligibility.
- [Meta Pixel overview](https://business-auth.facebook.com/business/tools/meta-pixel) and [Conversions API parameters](https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/v25.0/) inform the deferred integration review.
