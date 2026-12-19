const LEGACY_PUBLIC_PATHS = new Set([
  "/",
  "/about",
  "/events",
  "/articles",
  "/free-content",
  "/gifts",
  "/contact",
  "/faq",
  "/careers",
  "/terms",
  "/privacy",
  "/refund-policy",
  "/editorial-policy",
  "/risk-disclosure",
  "/authors/xflex-editorial-team",
  "/packages/basic",
  "/packages/comprehensive",
]);

const PRIVATE_PREFIXES = [
  "/admin",
  "/auth",
  "/login",
  "/register",
  "/signup",
  "/unsubscribe",
  "/dashboard",
  "/courses",
  "/documents",
  "/profile",
  "/activate-key",
  "/course/",
  "/lexai",
  "/recommendations",
  "/guides",
  "/support",
  "/quiz",
  "/copier/checkout",
  "/checkout/",
  "/orders",
  "/subscriptions",
  "/my-packages",
  "/brokers",
  "/broker-onboarding",
  "/upgrade",
  "/notifications",
  "/my-points",
  "/live-package",
  "/calculators",
  "/community",
  "/surveys",
  "/job-opportunities",
];

const LOCALIZED_PRIVATE_PATH = /^\/(ar|en)\/(?:auth|login|register|signup|checkout|copier\/checkout)(?:\/|$)/;

function withNoIndex(response) {
  const headers = new Headers(response.headers);
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("Cache-Control", "private, no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function redirectTo(url, pathname) {
  const target = new URL(url);
  target.protocol = "https:";
  target.hostname = "xflexacademy.com";
  target.port = "";
  target.pathname = pathname;
  return Response.redirect(target.toString(), 301);
}

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);

  const forwardedProtocol = request.headers.get("x-forwarded-proto");
  if (url.hostname === "www.xflexacademy.com" || forwardedProtocol === "http") {
    return redirectTo(url, url.pathname);
  }

  // Keep protected Live recording playback on the site origin. Media elements
  // cannot reliably carry the API-subdomain session in every browser, while the
  // same-origin request always includes the existing xflexacademy.com cookie.
  if (/^\/api\/live-package-recordings\/\d+\/stream$/.test(url.pathname)) {
    const upstream = new URL(`${url.pathname}${url.search}`, "https://api.xflexacademy.com");
    const upstreamRequest = new Request(upstream, {
      method: request.method,
      headers: request.headers,
      redirect: "manual",
    });
    return fetch(upstreamRequest);
  }

  if (url.pathname.startsWith("/api") || url.pathname.includes(".")) {
    return context.next();
  }

  // Pages normalizes /analytics-frame.html to this extensionless URL.
  if (url.pathname === "/analytics-frame") {
    const response = await context.next();
    const headers = new Headers(response.headers);
    headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    headers.set("Content-Security-Policy", "frame-ancestors 'self'");
    return new Response(response.body, { status: response.status, headers });
  }

  // Pages canonicalizes .html URLs to these extensionless static-asset paths.
  // Let only known immutable archives reach Assets; unrelated paths stay 404.
  if (/^\/legal\/(?:terms|refund)-v(?:1|2|3|4)$/.test(url.pathname)) {
    const response = await context.next();
    const headers = new Headers(response.headers);
    headers.set('X-Robots-Tag', 'noindex, follow');
    return new Response(response.body, {status: response.status, statusText: response.statusText, headers});
  }

  if (LEGACY_PUBLIC_PATHS.has(url.pathname)) {
    const destination = url.pathname === "/" ? "/ar" : `/ar${url.pathname}`;
    return redirectTo(url, destination);
  }

  if (url.pathname.startsWith("/articles/")) {
    return redirectTo(url, `/ar${url.pathname}`);
  }

  if (/^\/(ar|en)\/packages\/live-package\/?$/.test(url.pathname)) {
    if (String(context.env.PACKAGE_LIVE_DEPLOYMENT_ENABLED || "false").toLowerCase() !== "true") {
      const notFound = await context.env.ASSETS.fetch(new Request(`${url.origin}/404/`, request));
      return new Response(notFound.body, {
        status: 404,
        headers: { ...Object.fromEntries(notFound.headers), "X-Robots-Tag": "noindex, nofollow" },
      });
    }
    const shellRequest = new Request(`${url.origin}/app-shell/`, request);
    return withNoIndex(await context.env.ASSETS.fetch(shellRequest));
  }

  if (url.pathname === "/business-owner/vip-trading-bot-plan" || url.pathname === "/vip-trading-bot-plan") {
    return redirectTo(url, "/ar/project/vip-bot-plan");
  }

  if (
    LOCALIZED_PRIVATE_PATH.test(url.pathname)
    || PRIVATE_PREFIXES.some((prefix) => url.pathname === prefix || url.pathname.startsWith(prefix))
  ) {
    const shellRequest = new Request(`${url.origin}/app-shell/`, request);
    return withNoIndex(await context.env.ASSETS.fetch(shellRequest));
  }

  if (/^\/(ar|en)(?:\/|$)/.test(url.pathname)) {
    const cleanPath = url.pathname.replace(/\/+$/, "");
    // Ask Pages Assets for the canonical directory URL. Requesting index.html
    // causes Pages to redirect back to the directory URL, which creates a loop
    // when this middleware receives the redirected request again.
    const assetRequest = new Request(`${url.origin}${cleanPath}/`, request);
    const response = await context.env.ASSETS.fetch(assetRequest);
    if (response.status !== 404) return response;

    const notFound = await context.env.ASSETS.fetch(new Request(`${url.origin}/404/`, request));
    return new Response(notFound.body, {
      status: 404,
      headers: { ...Object.fromEntries(notFound.headers), "X-Robots-Tag": "noindex, nofollow" },
    });
  }

  const notFound = await context.env.ASSETS.fetch(new Request(`${url.origin}/404/`, request));
  return new Response(notFound.body, {
    status: 404,
    headers: { ...Object.fromEntries(notFound.headers), "X-Robots-Tag": "noindex, nofollow" },
  });
}
