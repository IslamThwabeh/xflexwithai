# XFLEX public website and cost review · December 13, 2026

Internal engineering record. Frontend deployed and verified on December 14, 2026. Keep this file outside student and support knowledge.

## Production release · December 14, 2026

The owner approved the frontend release. Source commit `a5be56a0b2f10b0996f57b31e0542f7873890c55` was pushed to the existing `codex/live-package-phase-a` branch and published to the production Pages project on its `main` deployment branch. Cloudflare reported success with matching source metadata. The preceding Pages release is recorded privately for rollback.

The production domain served all 42 sitemap pages with the expected canonical URLs, current entry script and matching article markup. All four sitemap XML files and 13 tested assets matched the build. Both public redirects, a true 404, API health and 14 private route checks across production and the deployment URL passed. The two v4 archives matched the preceding release and remained excluded from indexing. The API Worker version, settings, binding fingerprint and four schedules matched the pre-release snapshot. No API deployment, migration, business-data write, billing change or indexing request was performed.

Twelve signed-out Chrome checks at 390 px passed in Arabic and English with zero JavaScript exceptions. Both homepages loaded the mobile hero and optimized logo. Basic and Comprehensive showed prices, VAT and localized checkout links. The terms and refund pages showed the current version and full sections. A representative article in each language displayed the new links. External analytics and write methods were blocked. No authenticated checkout or payment was attempted.

## Cost review

Run `npm run cloudflare:usage` with the project Node 24 release, the intended account in `CLOUDFLARE_ACCOUNT_ID` and a read-only analytics session. The command uses an existing Cloudflare API token from the environment or the existing Wrangler session. It only requests grouped analytics. Do not store credentials or raw analytics in source control.

Review monthly and after significant media uploads. The window is the last 30 complete UTC days. The script emits local warnings at 80% of a published allowance and at 100 MB of D1 growth between the first and last daily highs. These are proposed review thresholds. Exit code 0 means no local warning, 2 means review, and 1 means unreliable or missing data. Daily coverage is required for this active account. R2 operations use all requests as an upper bound against the smaller Class A allowance. New storage classes require a fresh review. No scheduled job, email, automatic cutoff or billing action was enabled.

November 13 through December 12 inclusive showed about 7.04 GB of Standard storage and an estimated $0 monthly increase under the [R2 price change](https://developers.cloudflare.com/changelog/post/2026-12-08-r2-pricing-update/). D1 account storage grew by 184.51 MB across daily highs. The monitor correctly returned a review warning. The estimates exclude logs, taxes and other products. Verify actual billing and [observability usage](https://developers.cloudflare.com/observability/pricing/) separately. Compare allowances to [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/) and [R2](https://developers.cloudflare.com/r2/pricing/) before changing plans.

Five one-time, indexed aggregate diagnostics on December 10–12 UTC returned only counts and selected text byte totals. Local schema and production EXPLAIN checks passed before execution. Each cohort was below 6,000 rows. Cloudflare reported 6,014 reads, zero writes and unchanged database state.

| Area | Rows | Selected text bytes |
| --- | ---: | ---: |
| Recommendation deliveries | 1,485 | 10,361,057 |
| Email outbox | 28 | 86,669 |
| Email delivery logs | 1,899 | 547,923 |
| User notifications | 1,661 | 317,349 |
| Engagement events | 937 | 64,758 |

This sample does not measure physical file growth or reclaimable space. First investigate duplicate delivery payloads using [the earlier assessment](paid-plan-efficiency-investigation-2026-11-18.md). Leave retention, delivery history, financial evidence, customer records and jobs intact.

## Website release scope

Only public assets, display components, metadata and local tooling change. The build renders the existing Arabic and English terms and refund components. The public headers now use the same version and date as the approved document registry. Never use the current header as evidence of a customer's historical acceptance. Prices and checkout remain runtime decisions. Static package summaries contain no prices or checkout links.

No new SQL reads, writes, Worker code, scheduled calls or application API requests were added. The image variants and generated HTML are static. The monitor runs separately from the application. No pricing rule, accounting, consent workflow, staff permissions, support workflow or customer entitlement has changed.

Run `node --test scripts/cloudflare-usage.test.mjs`, `npm run check`, `npm run build` and `npm run test:seo`. The SEO build uses its own JSX setting, so use the package command. Check policy text against both current archives and preserve the historical hashes. Review Arabic and English mobile layouts, links and price displays with synthetic API data, including a delayed package response.

## Follow-up

Recheck mobile Lighthouse under matching conditions, then monitor organic clicks, enquiries and the nine outstanding English pages on comparable 28-day windows. Avoid submitting private pages or assuming that a crawler will index every URL. If necessary, revert the Pages artifact alone.

## Verified locally

The production build, type check, 128 focused tests, three monitor tests, 42 generated pages and middleware tests passed. Fourteen isolated Chrome scenarios used local files, intercepted synthetic API responses and blocked external traffic. The eight paired home and package cases retained the same displayed prices, renewal and VAT text, checkout links and API procedure sequence with no horizontal overflow or JavaScript exceptions. The six additional 320 px cases covered bilingual policy labels, policy sections and article links. Evidence is local under output/playwright/public-dec13.

With a 700 ms delayed package response, mobile package CLS went from 0.785–0.818 to 0.000. The logo decreased from 610,395 to 47,148 bytes. In the final paired run, initial mobile home image requests fell from 1,429,565 to 517,252 bytes. Lazy loading varies with the browser and viewport. One mobile run did not report LCP, so no stable LCP improvement, Lighthouse score or real-user performance is claimed. The main bundle still triggers a Vite size warning. No authenticated production checkout or physical-device testing was performed.
