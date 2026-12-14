import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { CURRENT_TERMS_VERSION } from "../shared/legal";
import { CURATED_ARTICLES } from "../shared/curatedArticles";
import { DEFAULT_GA_MEASUREMENT_ID, INDEXNOW_KEY, SEO_ROUTES, localizedPath, type SeoLanguage } from "../shared/seo";

const outputRoot = path.resolve(process.cwd(), "dist/public");
const languages: SeoLanguage[] = ["ar", "en"];

async function readPublicPath(publicPath: string) {
  return fs.readFile(path.join(outputRoot, publicPath.replace(/^\/+/, ""), "index.html"), "utf8");
}

function countMatches(value: string, pattern: RegExp) {
  return [...value.matchAll(pattern)].length;
}

const logo = await fs.stat(path.join(outputRoot, "images/landing/brand-552.webp"));
assert(logo.size > 0 && logo.size < 80_000, "Keep the public logo below 80 KB");
const shell = await readPublicPath("/app-shell");
assert(!/hero-960|\/assets\/(Home|PackageDetails)-|seo-prerender/.test(shell), "Private app shell must not include public route content or hints");
const titles = new Set<string>();
for (const route of SEO_ROUTES) {
  for (const language of languages) {
    const publicPath = localizedPath(route.path, language);
    const html = await readPublicPath(publicPath);
    const title = html.match(/<title>(.*?)<\/title>/i)?.[1];
    const description = html.match(/<meta name="description" content="(.*?)"/i)?.[1];
    assert(title, `${publicPath} must have a title`);
    assert(description && description.length >= 100, `${publicPath} must have a substantive meta description`);
    assert(!html.includes("maximum-scale="), `${publicPath} must allow zoom`);
    assert.equal(html.includes('rel="preload" as="image"'), route.key === "home");
    if (route.key === "home") {
      for (const image of ["hero-960.webp", "HERO%20SECTION%20IMAGE.webp"]) {
        assert(html.includes(`href="/images/landing/${image}"`));
        await fs.access(path.join(outputRoot, "images/landing", decodeURIComponent(image)));
      }
    }
    if (route.key === "terms" || route.key === "refund-policy") {
      assert(html.includes(CURRENT_TERMS_VERSION + " — "), `${publicPath} must label the current version`);
      const kind = route.key === "terms" ? "terms" : "refund";
      const archive = await fs.readFile(path.join(outputRoot, "legal", `${kind}-${CURRENT_TERMS_VERSION}.html`), "utf8");
      const body = html.match(/<article>\s*<h1>[^<]*<\/h1>\s*<p>[^<]*<\/p>\s*([\s\S]*?)\s*<\/article>/)?.[1];
      assert(body && body.includes("<h2"), `${publicPath} missing policy sections`);
      const normalized = body
        .replaceAll(`/${language}/terms`, `/legal/terms-${CURRENT_TERMS_VERSION}`)
        .replaceAll(`/${language}/refund-policy`, `/legal/refund-${CURRENT_TERMS_VERSION}`);
      assert(archive.includes(normalized), `${publicPath} disagrees with the approved policy`);
    }
    if (route.key === "package-basic" || route.key === "package-comprehensive") {
      const body = html.match(/<article>([\s\S]*?)<\/article>/)?.[1];
      assert(body?.includes(`href="/${language}/refund-policy"`));
      assert(!/₪|\bILS\b|\/checkout\//.test(body), "Never bake prices or checkout into the public package summary");
    }
    assert(!titles.has(title), `${publicPath} title must be unique`);
    titles.add(title);
    assert.equal(countMatches(html, /<h1\b/gi), 1, `${publicPath} must contain exactly one prerendered h1`);
    assert(html.includes(`<html lang="${language}"`), `${publicPath} must declare its language`);
    assert(html.includes(`rel="canonical" href="https://xflexacademy.com${publicPath}"`), `${publicPath} canonical mismatch`);
    assert(html.includes('hreflang="ar"'), `${publicPath} missing Arabic hreflang`);
    assert(html.includes('hreflang="en"'), `${publicPath} missing English hreflang`);
    assert(html.includes('hreflang="x-default"'), `${publicPath} missing x-default hreflang`);
    assert(html.includes('application/ld+json'), `${publicPath} missing structured data`);
    for (const match of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      JSON.parse(match[1]);
    }
  }
}

for (const language of languages) {
  const home = await readPublicPath(`/${language}`);
  for (const route of SEO_ROUTES) {
    const href = localizedPath(route.path, language);
    assert(home.includes(`href="${href}"`), `/${language} crawlable shell must link to ${href}`);
  }
}
const arabicHome = await readPublicPath("/ar");
assert(
  arabicHome.includes(`googletagmanager.com/gtag/js?id=${DEFAULT_GA_MEASUREMENT_ID}`),
  "Arabic home must include the configured GA4 loader",
);
assert(
  arabicHome.includes(`gtag('config', '${DEFAULT_GA_MEASUREMENT_ID}'`),
  "Arabic home must initialize the configured GA4 property",
);
assert(
  arabicHome.includes("send_page_view: false"),
  "Public pages must disable the automatic GA4 page view before manual SPA tracking",
);
assert(
  arabicHome.includes("allow_google_signals: false")
    && arabicHome.includes("allow_ad_personalization_signals: false"),
  "Public pages must keep advertising signals disabled",
);
assert(
  arabicHome.includes("page_location: window.location.origin + window.location.pathname")
    && arabicHome.includes("return referrer.origin + referrer.pathname"),
  "The initial GA4 configuration must not expose query parameters",
);

for (const article of CURATED_ARTICLES) {
  for (const language of languages) {
    const publicPath = `/${language}/articles/${article.slug}`;
    const html = await readPublicPath(publicPath);
    assert.equal(countMatches(html, /<h1\b/gi), 1, `${publicPath} must contain exactly one h1`);
    assert(html.includes('"@type":"Article"'), `${publicPath} must contain Article schema`);
    assert(html.includes(article.slug), `${publicPath} must reference its slug`);
  }
}

const sitemap = await fs.readFile(path.join(outputRoot, "sitemap.xml"), "utf8");
assert(sitemap.includes("sitemap-ar.xml") && sitemap.includes("sitemap-en.xml") && sitemap.includes("sitemap-articles.xml"));
const articleSitemap = await fs.readFile(path.join(outputRoot, "sitemap-articles.xml"), "utf8");
for (const article of CURATED_ARTICLES) assert(articleSitemap.includes(article.slug));

const robots = await fs.readFile(path.join(outputRoot, "robots.txt"), "utf8");
assert(!robots.includes("Disallow: /admin"));
assert(!robots.includes("Disallow: /community"));
assert(robots.includes("Disallow: /api/"));
assert(robots.includes("OAI-SearchBot"));
assert(robots.includes("Sitemap: https://xflexacademy.com/sitemap.xml"));

const indexNowKey = await fs.readFile(path.join(outputRoot, `${INDEXNOW_KEY}.txt`), "utf8");
assert.equal(indexNowKey, INDEXNOW_KEY, "IndexNow key file must match its public URL");

const notFound = await fs.readFile(path.join(outputRoot, "404.html"), "utf8");
assert(notFound.includes("noindex,nofollow"));
assert.equal(countMatches(notFound, /<h1\b/gi), 1);

const llms = await fs.readFile(path.join(outputRoot, "llms.txt"), "utf8");
assert(llms.includes("Trading is high risk"));

console.log(`[seo:test] Validated ${SEO_ROUTES.length * languages.length} static pages and ${CURATED_ARTICLES.length * languages.length} curated article pages.`);
