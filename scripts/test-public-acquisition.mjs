import { FREE_LIBRARY_VIDEOS } from "../shared/freeLibrary.ts";
import { CURATED_ARTICLES } from "../shared/curatedArticles.ts";
import { chromium } from "playwright";
import { access, mkdir, writeFile } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import assert from "node:assert/strict";
// Run after npm run build. No requests may reach an external destination.
const root = resolve("dist/public"),
  dir = "output/playwright/acquisition/",
  base = "https://academy.example.test";
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" }),
  results = [];
async function scenario(lang, width) {
  const p = await browser.newPage({
    viewport: { width, height: 850 },
    isMobile: width <= 390,
    hasTouch: width < 1000,
    serviceWorkers: "block",
  });
  const s = {
      lang,
      width,
      errors: [],
      miss: [],
      posts: [],
      events: [],
      tags: 0,
      checks: [],
    },
    home = base + "/" + lang,
    ar = lang === "ar";
  p.setDefaultTimeout(12000);
  let phase = "home",
    signedIn = false,
    fail = false;
  const button = name => p.getByRole("button", { name, exact: true });
  const matches = name => s.events.filter(e => e[0] === name).length;
  const waitEvent = async name => {
    for (let i = 0; i < 35 && !matches(name); i++) await p.waitForTimeout(100);
    assert(matches(name), name);
  };
  await p.exposeFunction("recordTag", (name, data) => {
    s.events.push([name, data?.contact_method, data?.course_id]);
    if (
      /dummy|12345678|970599|private|@|wa\.me|mailto:|tel:/i.test(
        JSON.stringify(data)
      )
    )
      s.errors.push("unsafe " + name);
  });
  await p.addInitScript(() => {
    if (window !== top) return;
    let queue;
    Object.defineProperty(window, "dataLayer", {
      configurable: true,
      get: () => queue,
      set: next => {
        if (next === queue) return;
        queue = next;
        if (!Array.isArray(next)) return;
        const push = next.push.bind(next);
        next.push = (...args) => {
          for (const entry of args)
            if (entry[0] === "event") window.recordTag(entry[1], entry[2]);
          return push(...args);
        };
      },
    });
    window.addEventListener(
      "click",
      e => {
        if (
          e.target.closest?.(
            'a[href^="mailto:"],a[href^="tel:"],a[href*="wa.me"]'
          )
        )
          e.preventDefault();
      },
      true
    );
  });
  p.on("pageerror", e => s.errors.push(e.message.slice(0, 100)));
  await p.context().route("**/*", async route => {
    const req = route.request(),
      u = new URL(req.url()),
      path = decodeURIComponent(u.pathname);
    if (u.hostname === "www.googletagmanager.com" && path === "/gtag/js") {
      s.tags++;
      return route.fulfill({
        contentType: "application/javascript",
        body: "/* intercepted */",
      });
    }
    // No real media or signed streaming URLs enter this UI test.
    if (path === "/api/mock-stream") return route.fulfill({ status: 204 });
    if (path.includes("/api/trpc/")) {
      const names = path.split("/api/trpc/")[1].split(",");
      if (req.method() !== "GET") {
        s.posts.push(...names);
        if (
          !names.every(n =>
            ["contactSupport", "auth.register", "orders.create"].includes(n)
          )
        )
          return route.abort();
      }
      const slug = p.url().includes("/comprehensive")
        ? "comprehensive"
        : "basic";
      const pkg = {
        id: 1,
        slug,
        nameEn: "Course",
        nameAr: "باقة",
        descriptionEn: "Course example",
        descriptionAr: "باقة",
        price: 120000,
        currency: "ILS",
        includesSupport: true,
        includesPdf: true,
        renewalPrice: 30000,
      };
      function fixture(name) {
        switch (name) {
          case "freeLibrary.list":
            return {
              videos: FREE_LIBRARY_VIDEOS.map(v => ({
                ...v,
                streamPath: "/api/mock-stream",
              })),
              documents: [],
            };
          case "articles.bySlug":
            return CURATED_ARTICLES.find(a => p.url().includes(a.slug));
          case "articles.list":
            return CURATED_ARTICLES;
          case "orders.create":
            return {
              id: 99999,
              totalAmount: 120000,
              currency: "ILS",
              checkoutIntentReused: false,
            };
          case "packages.bySlug":
            return pkg;
          case "auth.me":
            return signedIn
              ? {
                  id: 1,
                  name: "Dummy",
                  role: "user",
                  email: "dummy@example.com",
                }
              : null;
          case "packages.list":
            return [pkg];
          case "contactSupport":
          case "auth.register":
            return { success: !fail };
          default:
            return name.includes("list") || name === "packages.courses"
              ? []
              : null;
        }
      }
      const out = names.map(name => ({
        result: { data: { json: fixture(name) } },
      }));
      return route.fulfill({
        json: u.searchParams.has("batch") ? out : out[0],
      });
    }
    if (u.origin !== base || req.method() !== "GET") return route.abort();
    const f = resolve(root, "." + path + (extname(path) ? "" : "/index.html"));
    if (!f.startsWith(root + sep)) return route.abort();
    try {
      await access(f);
      return route.fulfill({ path: f });
    } catch {
      if (
        req.resourceType() === "document" &&
        /^\/(ar|en)\/(register|checkout|auth|login)/.test(path)
      )
        return route.fulfill({ path: resolve(root, "app-shell/index.html") });
      s.miss.push(path);
      return route.fulfill({ status: 404 });
    }
  });
  const audit = async key => {
    await p.waitForTimeout(750);
    const row = await p.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      lang: document.documentElement.lang,
      canon: document.querySelector("link[rel=canonical]")?.href,
      h1: document.querySelectorAll("h1").length,
      types: [
        ...document.querySelectorAll('script[type="application/ld+json"]'),
      ].map(x => JSON.parse(x.textContent)["@type"]),
      broken: [...document.images].filter(i => i.complete && !i.naturalWidth)
        .length,
    }));
    if (row.overflow > 1 || row.lang !== lang || row.broken)
      s.errors.push([key, row]);
    if (
      !/checkout|register/.test(key) &&
      (row.canon !== "https://xflexacademy.com" + new URL(p.url()).pathname ||
        new Set(row.types).size !== row.types.length ||
        row.h1 !== 1)
    )
      s.errors.push([key, row]);
    s.checks.push(key);
  };
  try {
    await p.goto(home + "?utm_source=google&email=dummy%40example.com", {
      waitUntil: "domcontentloaded",
    });
    const accept = button(ar ? "قبول" : "Accept"),
      reject = button(ar ? "رفض" : "Reject"),
      manage = button(ar ? "تفضيلات ملفات الارتباط" : "Cookie preferences"),
      save = button(ar ? "حفظ التفضيلات" : "Save preferences");
    await reject.waitFor();
    await p.locator("header").first().waitFor();
    await audit("home");
    if (width === 375 || width === 1440)
      await p.screenshot({ path: dir + lang + width + ".png" });
    assert.equal(s.tags, 0);
    assert.equal(s.events.length, 0);
    await reject.click();
    await p.reload({ waitUntil: "domcontentloaded" });
    await manage.first().waitFor();
    await p.waitForTimeout(650);
    assert.equal(s.tags, 0);
    assert.equal(await accept.count(), 0);
    phase = "consent";
    await manage.first().click();
    await p.keyboard.press("Escape");
    await manage.first().click();
    await p.getByRole("checkbox").check();
    await save.click();
    await waitEvent("page_view");
    await p.waitForTimeout(550);
    assert.equal(s.tags, 1);
    await manage.first().click();
    await p.getByRole("checkbox").uncheck();
    await save.click();
    assert.equal(
      await p.evaluate(() => window["ga-disable-G-FF2Z99PWHG"]),
      true
    );
    await p.reload({ waitUntil: "domcontentloaded" });
    await manage.first().waitFor();
    await p.waitForTimeout(650);
    assert.equal(s.tags, 1);
    await p.evaluate(() => localStorage.removeItem("xflex.analytics.v1"));
    await p.reload({ waitUntil: "domcontentloaded" });
    await accept.click();
    await p.waitForTimeout(1450);
    assert.equal(s.tags, 2);
    phase = "navigation";
    if (width < 1280) {
      const menu = p.locator(
        'header button[aria-controls="cin-home-mobile-menu"]'
      );
      await menu.click();
      assert.equal(await menu.getAttribute("aria-expanded"), "true");
      await p.keyboard.press("Escape");
      await p.waitForTimeout(180);
      assert.equal(await menu.getAttribute("aria-expanded"), "false");
    }
    const basic = p
      .locator('#packages a[href="/' + lang + '/packages/basic"]')
      .first();
    await basic.click();
    await waitEvent("select_item");
    await waitEvent("view_item");
    await audit("basic");
    assert.equal(
      await p.locator('a[href="/' + lang + '/checkout/basic"]').count(),
      1
    );
    phase = "comprehensive";
    await p
      .locator('a[href="/' + lang + '/packages/comprehensive"]')
      .last()
      .click();
    await p.locator('a[href="/' + lang + '/checkout/comprehensive"]').waitFor();
    await audit("comprehensive");
    assert.equal(matches("view_item"), 2);
    phase = "checkout";
    await p.locator('a[href="/' + lang + '/checkout/comprehensive"]').click();
    await p.locator("#regEmail").waitFor();
    await audit("checkout");
    assert.equal(
      await p.locator('script[type="application/ld+json"]').count(),
      0
    );
    assert.equal(matches("begin_checkout"), 0);
    phase = "free library";
    await p.goto(home + "/free-content?video=build-trading-strategy", {
      waitUntil: "domcontentloaded",
    });
    await p.locator("header").first().waitFor();
    await p.locator("h1").first().waitFor();
    await audit("free-content");
    for (const name of [
      "faq",
      "privacy",
      "articles",
      "articles/" + CURATED_ARTICLES[0].slug,
    ]) {
      phase = name;
      await p.goto(home + "/" + name, { waitUntil: "domcontentloaded" });
      await p.locator("header").first().waitFor();
      await p.locator("h1").first().waitFor();
      await audit(name);
    }
    phase = "contact";
    await p.goto(home + "/contact", { waitUntil: "domcontentloaded" });
    await p.locator("#contact-message").waitFor();
    await audit("contact");
    for (const selector of ['a[href^="https://wa.me"]', 'a[href^="mailto:"]'])
      await p.locator(selector).first().click();
    await p.evaluate(() => {
      const a = document.createElement("a");
      a.href = "tel:12345678";
      document.body.append(a);
      a.click();
      a.remove();
    });
    await p.locator("#contact-email").fill("dummy@example.com");
    await p.locator("#contact-message").fill("Private dummy enquiry");
    const submit = p.locator("form button[type=submit]").first();
    fail = true;
    await submit.click();
    await p.getByRole("alert").first().waitFor();
    assert.equal(matches("generate_lead"), 0);
    fail = false;
    await submit.click();
    await waitEvent("generate_lead");
    assert.equal(matches("generate_lead"), 1);
    assert.deepEqual(
      s.events
        .filter(e => e[0] === "contact_click")
        .map(e => e[1])
        .slice(-3),
      ["whatsapp", "email", "phone"]
    );
    phase = "register";
    await p.goto(home + "/register", { waitUntil: "domcontentloaded" });
    await p.locator("#regEmail").waitFor();
    await audit("register");
    assert.equal(matches("registration_start"), 0);
    for (const [id, x] of Object.entries({
      name: "Dummy Test",
      regEmail: "dummy@example.com",
      phone: "+970599123456",
      city: "Ramallah",
      regPassword: "Dummy-12345678",
      confirmPassword: "Dummy-12345678",
    }))
      await p.locator("#" + id).fill(x);
    await p.locator("#country").selectOption("PS");
    await submit.click();
    await waitEvent("sign_up");
    assert.equal(matches("sign_up"), 1);
    assert.equal(matches("registration_start"), 1);
    await p.waitForTimeout(500);
    phase = "signed checkout";
    signedIn = true;
    await p.goto(home + "/checkout/basic", { waitUntil: "domcontentloaded" });
    await waitEvent("begin_checkout");
    await audit("checkout-signed");
    assert.equal(matches("begin_checkout"), 1);
    assert.equal(matches("purchase"), 0);
    phase = "mock order";
    // Only the intercepted fixture above handles this simulated order.
    await p.locator("#checkout-terms").check();
    await p
      .locator("#checkout-terms")
      .locator("xpath=../..")
      .locator("button")
      .last()
      .click();
    await waitEvent("order_request");
    assert.equal(matches("order_request"), 1);
    assert.equal(matches("purchase"), 0);
  } catch (e) {
    s.failure = [phase, e.message.slice(0, 240)];
    await p
      .screenshot({ path: dir + "failure" + lang + width + ".png" })
      .catch(() => {});
  } finally {
    await p.close();
    results.push(s);
    console.log(
      lang,
      width,
      s.checks,
      s.failure,
      s.errors,
      s.miss,
      s.events.map(e => e[0]).join(",")
    );
  }
}
try {
  for (let w of process.argv[2] ? [+process.argv[2]] : [375, 390, 768, 1440])
    await Promise.all(["ar", "en"].map(l => scenario(l, w)));
} finally {
  await browser.close();
}
await writeFile(dir + "matrix.json", JSON.stringify(results, null, 2));
if (results.some(r => r.failure || r.errors.length || r.miss.length))
  process.exitCode = 1;
