import { useSyncExternalStore } from "react";
import {
  DEFAULT_GA_MEASUREMENT_ID,
  SEO_ROUTES,
  localizedPath,
  type SeoLanguage,
  type SeoPageType,
} from "../../../shared/seo";

export type AnalyticsPageType = SeoPageType | "registration" | "checkout";
export type AnalyticsEventParams = Record<string, unknown>;

declare global {
  interface Window {
    dataLayer?: IArguments[];
    gtag?: (...args: unknown[]) => void;
    __xflexAnalyticsConfigured?: boolean;
    __xflexAnalyticsMeasurementId?: string;
  }
}

let tagFrame: HTMLIFrameElement | undefined;
let temporaryChoice: boolean | undefined;
const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID?.trim() || DEFAULT_GA_MEASUREMENT_ID;
const consentKey = "xflex.analytics.v1";
const consentEvent = "xflex:consent";
const SAFE_ATTRIBUTION_PARAMETERS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
const denied = {
  analytics_storage: "denied",
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
};

export function analyticsChoice(): boolean | null {
  if (temporaryChoice !== undefined) return temporaryChoice;
  try {
    const value = window.localStorage.getItem(consentKey);
    return value === "yes" ? true : value === "no" ? false : null;
  } catch {
    return null;
  }
}

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== consentKey && event.key !== null) return;
    temporaryChoice = undefined;
    listener();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(consentEvent, listener);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(consentEvent, listener);
  };
}

export function useAnalyticsConsent() {
  return useSyncExternalStore(subscribe, analyticsChoice, () => null);
}

function disableAnalytics(disabled: boolean) {
  const key = "ga-disable-" + measurementId;
  Reflect.set(window, key, disabled);
  if (tagFrame?.contentWindow) Reflect.set(tagFrame.contentWindow, key, disabled);
}

export function suspendAnalytics(withdraw: boolean) {
  disableAnalytics(true);
  if (tagFrame) {
    if (withdraw) window.gtag?.("consent", "update", denied);
    tagFrame.remove();
    tagFrame = undefined;
    window.__xflexAnalyticsConfigured = false;
    window.gtag = undefined;
    window.dataLayer = undefined;
  }
  if (!withdraw) return;
  try {
    sessionStorage.removeItem("xflex_ai_referrer");
    for (const part of document.cookie.split(";")) {
      const name = part.trim().split("=")[0];
      if (!/^_ga(?:_[a-z0-9]+)?$/i.test(name)) continue;
      for (const domain of ["", "; Domain=xflexacademy.com"]) {
        document.cookie = name + "=; Max-Age=0; Path=/" + domain;
      }
    }
  } catch { /* Storage may be disabled. The opt-out flag still applies. */ }
}

export function chooseAnalytics(allow: boolean) {
  try {
    window.localStorage.setItem(consentKey, allow ? "yes" : "no");
    temporaryChoice = undefined;
  } catch {
    // Fail closed if storage disappears after the visitor previously opted in.
    temporaryChoice = false;
    suspendAnalytics(true);
    window.dispatchEvent(new Event(consentEvent));
    return false;
  }
  if (!allow) suspendAnalytics(true);
  window.dispatchEvent(new Event(consentEvent));
  return true;
}

const normalizedPath = (pathname: string) => {
  const value = pathname.split("?")[0]?.split("#")[0] || "/";
  if (value === "/") return value;
  return value.replace(/\/+$/, "") || "/";
};

const LOCALIZED_SEO_PATHS = new Map<string, SeoPageType>(
  SEO_ROUTES.flatMap(route =>
    (["ar", "en"] as const).map(language => [
      normalizedPath(localizedPath(route.path, language)),
      route.type,
    ] as const),
  ),
);

export function getAnalyticsPageType(pathname: string): AnalyticsPageType | null {
  const path = normalizedPath(pathname);
  const staticPageType = LOCALIZED_SEO_PATHS.get(path);
  if (staticPageType) return staticPageType;
  if (/^\/(?:ar|en)\/articles\/[a-z][a-z0-9-]{0,119}$/i.test(path)) return "article";
  if (/^\/(?:(?:ar|en)\/)?(?:auth|login|register|signup)$/.test(path)) return "registration";
  if (/^\/(?:ar|en)\/packages\/live-package$/.test(path)) return "course";
  if (/^\/(?:(?:ar|en)\/)?checkout\/(?:basic|comprehensive|live-package)$/.test(path)) return "checkout";
  return null;
}

export function isAnalyticsEligiblePath(pathname: string) {
  return getAnalyticsPageType(pathname) !== null;
}

export function getAnalyticsLanguage(
  pathname: string,
  fallback: SeoLanguage,
): SeoLanguage {
  const locale = normalizedPath(pathname).match(/^\/(ar|en)(?:\/|$)/)?.[1];
  return locale === "ar" || locale === "en" ? locale : fallback;
}

export function buildSafePageLocation(input: string) {
  const baseOrigin = typeof window === "undefined" ? "https://xflexacademy.com" : window.location.origin;
  const url = new URL(input, baseOrigin);
  const safeParameters = new URLSearchParams();
  for (const key of SAFE_ATTRIBUTION_PARAMETERS) {
    for (const value of url.searchParams.getAll(key)) {
      // Keep campaign labels, never raw click IDs, URLs, email or phone-like values.
      if (/^[\p{L}\p{M}\p{N} _.-]{1,100}$/u.test(value) && !/(?:\d[ ._-]*){7}/.test(value)) {
        safeParameters.set(key, value);
      }
    }
  }
  const query = safeParameters.toString();
  if (!isAnalyticsEligiblePath(url.pathname)) return url.origin + "/";
  return `${url.origin}${normalizedPath(url.pathname)}${query ? `?${query}` : ""}`;
}

export function buildSafeReferrer(input: string) {
  if (!input) return "";
  try {
    const url = new URL(input);
    if (!["https:", "http:"].includes(url.protocol)) return "";
    return url.origin + (isAnalyticsEligiblePath(url.pathname) && url.origin === "https://xflexacademy.com"
      ? normalizedPath(url.pathname) : "/");
  } catch {
    return "";
  }
}

export function classifyAiReferrer(referrer: string) {
  try {
    const url = new URL(referrer);
    const host = url.hostname.toLowerCase();
    const path = url.pathname.toLowerCase();
    if (host === "chatgpt.com" || host.endsWith(".chatgpt.com") || host === "chat.openai.com") return "chatgpt";
    if (host === "perplexity.ai" || host.endsWith(".perplexity.ai")) return "perplexity";
    if (host === "gemini.google.com" || host === "bard.google.com") return "gemini";
    if (host === "copilot.microsoft.com" || (/\bbing\.com$/.test(host) && /^\/(?:chat|copilot)(?:\/|$)/.test(path))) return "copilot";
    if (host === "claude.ai" || host.endsWith(".claude.ai")) return "claude";
    return "";
  } catch {
    return "";
  }
}

export function getSessionAiReferrer() {
  const detected = classifyAiReferrer(document.referrer);
  try {
    const stored = window.sessionStorage.getItem("xflex_ai_referrer") || "";
    const value = detected || (/^(chatgpt|perplexity|gemini|copilot|claude)$/.test(stored) ? stored : "");
    if (value) window.sessionStorage.setItem("xflex_ai_referrer", value);
    return value;
  } catch {
    return detected;
  }
}

export function ensureAnalyticsReady(pathname = window.location.pathname) {
  if (analyticsChoice() !== true || !isAnalyticsEligiblePath(pathname)
      || !isAnalyticsEligiblePath(window.location.pathname)) return false;

  if (tagFrame?.isConnected && window.__xflexAnalyticsConfigured) return true;

  // Enhanced Measurement automatically captures outbound hrefs and form events.
  // Give it an empty document, with no visitor links, form fields or SPA history.
  // This isolates automatic DOM listeners, not the trust boundary of Google's script.
  const frame = document.createElement("iframe");
  // A display:none document has zero scroll extent and can emit a false scroll.
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;inset:0;width:1px;height:1px;visibility:hidden;pointer-events:none;border:0";
  frame.tabIndex = -1;
  frame.title = "Analytics";
  frame.referrerPolicy = "no-referrer";
  const queue: IArguments[] = [];
  window.dataLayer = queue;
  window.gtag = function gtag() {
    queue.push(arguments);
  };
  tagFrame = frame;
  disableAnalytics(false);
  window.gtag("consent", "default", denied);
  window.gtag("consent", "update", { ...denied, analytics_storage: "granted" });
  window.gtag("js", new Date());
  window.gtag("config", measurementId, {
    page_title: getAnalyticsPageType(pathname),
    send_page_view: false,
    anonymize_ip: true,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: buildSafePageLocation(window.location.href),
    page_referrer: buildSafeReferrer(document.referrer),
  });
  // A same-origin URL is required for first-party GA cookies. Queue commands while
  // it loads and re-check consent before making any third-party request.
  frame.onload = () => {
    const target = frame.contentWindow;
    if (tagFrame !== frame || !target || analyticsChoice() !== true
        || !isAnalyticsEligiblePath(window.location.pathname)
        || !target.document.querySelector('meta[name="xflex-measurement"]')) return;
    target.dataLayer = queue;
    target.gtag = window.gtag;
    const script = target.document.createElement("script");
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(measurementId);
    target.document.head.appendChild(script);
  };
  frame.src = "/analytics-frame.html";
  document.body.appendChild(frame);
  window.__xflexAnalyticsConfigured = true;
  window.__xflexAnalyticsMeasurementId = measurementId;
  return true;
}

export function trackAnalyticsEvent(
  eventName: string,
  parameters: AnalyticsEventParams = {},
  pathname = window.location.pathname,
) {
  // A blocked third-party script must never interrupt a successful form or order.
  try {
    if (!ensureAnalyticsReady(pathname)) return false;
  } catch {
    return false;
  }
  const cleanParameters = Object.fromEntries(
    Object.entries({
      page_path: normalizedPath(pathname),
      page_title: getAnalyticsPageType(pathname),
      course_id: pathname.match(/\/(?:packages|checkout)\/(basic|comprehensive|live-package)\/?$/)?.[1],
      language: parameters.content_language,
      page_location: buildSafePageLocation(window.location.href),
      page_referrer: buildSafeReferrer(document.referrer),
      ...parameters,
    }).filter(([key, value]) => value !== undefined && value !== null && (value !== "" || key === "page_referrer")),
  );
  try {
    window.gtag?.("event", eventName, cleanParameters);
    return true;
  } catch {
    return false;
  }
}

type PackageEvent = {
  slug: string;
  name: string;
  valueIls: number;
  language: SeoLanguage;
};

const packageItem = ({ slug, name, valueIls, language }: PackageEvent) => ({
  item_id: slug,
  item_name: name,
  item_category: "trading_education",
  item_variant: language,
  price: valueIls,
  quantity: 1,
});

export function trackPackageView(details: PackageEvent) {
  return trackAnalyticsEvent("view_item", {
    course_id: details.slug,
    course_name: details.name,
    course_category: "trading_education",
    currency: "ILS",
    value: details.valueIls,
    content_language: details.language,
    items: [packageItem(details)],
  });
}

export function trackPackageSelection(slug: string, language: SeoLanguage) {
  return trackAnalyticsEvent("select_item", {
    course_id: slug,
    item_list_name: "public_site_packages",
    content_language: language,
    items: [{ item_id: slug, item_category: "trading_education" }],
  });
}

export function trackRegistrationStart(language: SeoLanguage) {
  return trackAnalyticsEvent("registration_start", {
    method: "website_form",
    content_language: language,
  });
}

export function trackSignUp(language: SeoLanguage, referralPresent: boolean) {
  return trackAnalyticsEvent("sign_up", {
    method: "password",
    content_language: language,
    referral_present: referralPresent,
  });
}

export function trackBeginCheckout(details: PackageEvent) {
  return trackAnalyticsEvent("begin_checkout", {
    course_id: details.slug,
    course_name: details.name,
    course_category: "trading_education",
    currency: "ILS",
    value: details.valueIls,
    content_language: details.language,
    items: [packageItem(details)],
  });
}

export function trackOrderRequest(details: PackageEvent) {
  return trackAnalyticsEvent("order_request", {
    course_id: details.slug,
    course_name: details.name,
    course_category: "trading_education",
    currency: "ILS",
    value: details.valueIls,
    content_language: details.language,
    items: [packageItem(details)],
  });
}

export function trackGenerateLead(language: SeoLanguage) {
  return trackAnalyticsEvent("generate_lead", {
    lead_type: "enquiry",
    lead_source: "contact_form",
    content_language: language,
  });
}

export function trackContactClick(
  method: "whatsapp" | "email" | "phone" | "contact_page",
  language: SeoLanguage,
  buttonLocation: "header" | "footer" | "content" | "floating",
) {
  return trackAnalyticsEvent("contact_click", {
    contact_method: method,
    content_language: language,
    button_location: buttonLocation,
  });
}

export function trackRegistrationCta(language: SeoLanguage) {
  return trackAnalyticsEvent("select_content", {
    content_type: "registration_cta",
    content_id: "registration",
    content_language: language,
  });
}
