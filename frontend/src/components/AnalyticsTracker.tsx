import { CookiePreferences } from "./CookiePreferences";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "wouter";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  useAnalyticsConsent,
  suspendAnalytics,
  buildSafePageLocation,
  buildSafeReferrer,
  getAnalyticsLanguage,
  getAnalyticsPageType,
  getSessionAiReferrer,
  isAnalyticsEligiblePath,
  trackAnalyticsEvent,
  trackContactClick,
  trackPackageSelection,
  trackRegistrationCta,
} from "@/lib/analytics";

export default function AnalyticsTracker() {
  const [location] = useLocation();
  const { language } = useLanguage();
  const consent = useAnalyticsConsent();
  const eligible = isAnalyticsEligiblePath(location);
  const previousPageRef = useRef("");
  const lastPageViewRef = useRef("");

  useLayoutEffect(() => {
    if (!eligible || !consent) {
      suspendAnalytics(!consent);
      previousPageRef.current = "";
      lastPageViewRef.current = "";
    }
  }, [consent, eligible]);

  useEffect(() => {
    if (!consent) return;
    const pathname = window.location.pathname;
    if (!isAnalyticsEligiblePath(pathname)) return;
    // Public pages are lazy-loaded and apply their localized SEO metadata after
    // the route first mounts. A short delay prevents recording the shell title.
    const timer = window.setTimeout(() => {
      if (pathname !== window.location.pathname) return;
      const pageLocation = buildSafePageLocation(window.location.href);
      if (lastPageViewRef.current === pageLocation) return;
      const contentLanguage = getAnalyticsLanguage(pathname, language);
      const pageType = getAnalyticsPageType(pathname);
      const pageReferrer = previousPageRef.current || buildSafeReferrer(document.referrer);
      trackAnalyticsEvent("page_view", {
        page_path: pathname,
        page_location: pageLocation,
        page_referrer: pageReferrer,
        page_title: pageType === "registration" || pageType === "checkout" ? pageType : document.title,
        page_type: pageType || undefined,
        content_language: contentLanguage,
        ai_referrer: getSessionAiReferrer() || undefined,
      }, pathname);
      previousPageRef.current = buildSafeReferrer(pageLocation);
      lastPageViewRef.current = pageLocation;
    }, 500);
    return () => window.clearTimeout(timer);
  }, [language, location, consent]);

  useEffect(() => {
    if (!consent) return;
    const onClick = (event: MouseEvent) => {
      const pathname = window.location.pathname;
      if (!isAnalyticsEligiblePath(pathname)) return;
      const anchor = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>("a[href]");
      if (!anchor) return;

      const contentLanguage = getAnalyticsLanguage(pathname, language);
      const rawHref = anchor.getAttribute("href") || "";
      const destination = (() => {
        try {
          return new URL(rawHref, window.location.origin);
        } catch {
          return null;
        }
      })();
      if (!destination) return;

      const placement = anchor.closest("footer") ? "footer" : anchor.closest("header") ? "header"
        : anchor.classList.contains("fixed") ? "floating" : "content";
      const packageMatch = destination.pathname.match(/^\/(?:(?:ar|en)\/)?packages\/(basic|comprehensive|live-package)\/?$/i);
      if (packageMatch && destination.origin === window.location.origin) {
        trackPackageSelection(packageMatch[1], contentLanguage);
        return;
      }
      if (destination.hostname === "wa.me" || /^(?:api|web)\.whatsapp\.com$/i.test(destination.hostname)) {
        trackContactClick("whatsapp", contentLanguage, placement);
        return;
      }
      if (destination.protocol === "mailto:") {
        trackContactClick("email", contentLanguage, placement);
        return;
      }
      if (destination.protocol === "tel:") {
        trackContactClick("phone", contentLanguage, placement);
        return;
      }
      if (destination.origin === "https://api.xflexacademy.com" &&
          /^\/api\/free-library\/documents\/[a-z0-9-]+\/download$/.test(destination.pathname)) {
        trackAnalyticsEvent("file_download", { content_language: contentLanguage, content_type: "free_library" });
        return;
      }
      if (destination.origin !== window.location.origin) return;
      if (/^\/(?:(?:ar|en)\/)?contact\/?$/.test(destination.pathname)) {
        trackContactClick("contact_page", contentLanguage, placement);
        return;
      }
      if (/^\/(?:(?:ar|en)\/)?(?:auth|register|signup)\/?$/.test(destination.pathname)
          && (destination.pathname.includes("register")
            || destination.pathname.includes("signup")
            || destination.searchParams.get("mode") === "register")) {
        trackRegistrationCta(contentLanguage);
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [language, consent]);

  return eligible ? <CookiePreferences language={getAnalyticsLanguage(location, language)} banner /> : null;
}
