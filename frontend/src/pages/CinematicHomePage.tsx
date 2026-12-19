import { CookiePreferences } from "@/components/CookiePreferences";
import { ComprehensiveOffer, OfferCountdownProvider, countdownUnits, useOfferClock, useOfferSeconds } from '@/components/ComprehensiveOffer';
/**
 * Production homepage with the cinematic XFlex landing experience.
 * Includes the premium fintech visual system, compact Gifts/Articles bridge,
 * testimonial proof sections, FAQ, and the current bilingual public-home flow.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'wouter';
import {
  ArrowUpRight, Award, Bot, CheckCircle, ChevronDown, Clock3,
  Facebook, Gift, Instagram, Languages, Newspaper, Phone, Lock, Menu, MessageCircle, Quote, ShieldCheck,
  Sparkles, Star, Target, TrendingUp, Users, X, Zap,
} from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { getLanguageSwitchLabel } from '@/lib/languageToggle';
import { localizePublicHref } from '@/lib/publicLocaleHref';
import { ACADEMY_TIME_LABEL_AR, ACADEMY_TIME_LABEL_EN } from '@shared/academyLocale';
import { formatIlsAmount, getPackageDisplayPricing } from '@/lib/packagePricing';
import { HOMEPAGE_FEEDBACK_PROOFS } from '@/lib/homepageFeedbackProofs';
import { PUBLIC_CATALOG_STALE_MS, PUBLIC_OFFER_STATE_STALE_MS } from '@/lib/queryCaching';
import { trpc } from '@/lib/trpc';
import { isArticleAvailableInLanguage } from '@shared/curatedArticles';
import { APP_TITLE } from '@/const';
import CompanyStatement from '@/components/public/CompanyStatement';
import EasyLifeNotice from '@/components/public/EasyLifeNotice';
import { COMPANY_PUBLIC_INFO } from '@shared/companyPublicInfo';
import useEasyLifeAnnouncement from '@/hooks/useEasyLifeAnnouncement';
import {
  CINEMATIC_PRIMARY_NAV_ITEMS,
  DEFAULT_CINEMATIC_PRIMARY_ACTION,
} from '@/components/public/cinematicPublicNav';

// ─── Image map ────────────────────────────────────────────────────────────────
const IMG = {
  hero:      '/images/landing/HERO SECTION IMAGE.webp',
  learn:     '/images/landing/STICKY SCROLL SECTION \u2014 LEARNING EXPERIENCE.webp',
  dashboard: '/images/landing/Sleek neon trading dashboard mockup.webp',
  mentor:    '/images/landing/Mentor - Professional trader in a high-tech office.webp',
  mobile:    '/images/landing/MOBILE TRADING LIFESTYLE IMAGE.webp',
  community: '/images/landing/ELITE COMMUNITY SECTION.webp',
  success:   '/images/landing/Nighttime trading success celebration.webp',
  workspace: '/images/landing/Modern trading desk with green accents.webp',
  tech:      '/images/landing/XFLEX Trading Academy interface.webp',
  academy:   '/images/landing/XFLEX Trading Academy in action.webp',
  cta:       '/images/landing/Master the markets, create your future.webp',
} as const;

// ─── Types ────────────────────────────────────────────────────────────────────
type PackageKey = 'basic' | 'comprehensive';

type RenewalOffer = {
  id: string;
  packageId: PackageKey;
  months: 3 | 6;
  discountedIls: number;
  originalIls: number;
};

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const ACCENT = '#00C176';
const BRAND_LOGO_SRC = '/images/landing/brand-552.webp';

const HomeMotionContext = createContext({ disabled: false, paused: false, reduced: false, toggle: () => {} });

const renewalOffers: RenewalOffer[] = [
  { id: 'comp-3m',  packageId: 'comprehensive', months: 3, discountedIls: 875,  originalIls: 1050 },
  { id: 'basic-3m', packageId: 'basic',         months: 3, discountedIls: 437,  originalIls: 525  },
  { id: 'comp-6m',  packageId: 'comprehensive', months: 6, discountedIls: 1750, originalIls: 2100 },
  { id: 'basic-6m', packageId: 'basic',         months: 6, discountedIls: 875,  originalIls: 1050 },
];

// ─── Hooks ────────────────────────────────────────────────────────────────────
function usePrefersReducedMotion() {
  const [pref, setPref] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPref(mq.matches);
    const handler = () => setPref(mq.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return pref;
}

function useScrollReveal(ref: { readonly current: HTMLElement | null }) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) e.target.classList.add('cin-revealed');
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -48px 0px' },
    );
    nodes.forEach((n) => obs.observe(n));
    return () => obs.disconnect();
  });
}

function getFeedbackProofCopy(item: (typeof HOMEPAGE_FEEDBACK_PROOFS)[number], isArabic: boolean) {
  return {
    eyebrow: isArabic ? item.eyebrowAr : item.eyebrowEn,
    title: isArabic ? item.titleAr : item.titleEn,
    summary: isArabic ? item.summaryAr : item.summaryEn,
    detail: isArabic ? item.detailAr : item.detailEn,
    metric: isArabic ? item.metricAr : item.metricEn,
    chips: isArabic ? item.chipsAr : item.chipsEn,
    altText: isArabic ? item.altAr : item.altEn,
  };
}

// ─── Global cinematic + glow styles ───────────────────────────────────────────
function CinematicStyles() {
  return (
    <style>{`
      :root { --cin-ease: ${EASE}; --cin-accent: ${ACCENT}; }

      /* Scroll reveal */
      [data-reveal] {
        opacity: 0;
        transform: translate3d(0, 28px, 0);
        filter: blur(6px);
        transition:
          opacity 640ms var(--cin-ease),
          transform 640ms var(--cin-ease),
          filter 640ms var(--cin-ease);
        will-change: opacity, transform, filter;
      }
      [data-reveal].cin-revealed {
        opacity: 1; transform: none; filter: none;
      }
      @media (prefers-reduced-motion: reduce) {
        [data-reveal] { opacity: 1 !important; transform: none !important; filter: none !important; transition: none !important; }
      }

      /* Hero entry */
      @keyframes cin-hero-in {
        from { opacity: 0; transform: translate3d(0, 36px, 0); filter: blur(10px); }
        to   { opacity: 1; transform: none; filter: none; }
      }
      @keyframes cin-bg-zoom {
        from { transform: scale(1.06); }
        to   { transform: scale(1); }
      }
      .cin-hero-1 { animation: cin-hero-in 900ms var(--cin-ease) 80ms  both; }
      .cin-hero-2 { animation: cin-hero-in 900ms var(--cin-ease) 220ms both; }
      .cin-hero-3 { animation: cin-hero-in 900ms var(--cin-ease) 380ms both; }
      .cin-hero-4 { animation: cin-hero-in 900ms var(--cin-ease) 530ms both; }
      .cin-hero-5 { animation: cin-hero-in 900ms var(--cin-ease) 680ms both; }
      @media (max-width: 767px) {
        .cin-hero-1, .cin-hero-2, .cin-hero-3, .cin-hero-4, .cin-hero-5 { animation: none; }
        .cin-particle { display: none; }
      }
      .cin-bg-zoom { animation: cin-bg-zoom 6s var(--cin-ease) both; }

      /* Brand mark */
      .cin-logo-img {
        display: block;
        height: auto;
        object-fit: contain;
        filter:
          drop-shadow(0 0 12px rgba(0,193,118,0.18))
          drop-shadow(0 0 28px rgba(0,193,118,0.12));
      }
      .cin-logo-header {
        width: clamp(156px, 16vw, 212px);
        max-height: 56px;
        flex-shrink: 0;
      }
      .cin-logo-footer {
        width: clamp(168px, 15vw, 220px);
      }
      @media (max-width: 767px) {
        .cin-logo-img {
          filter:
            drop-shadow(0 0 14px rgba(0,193,118,0.26))
            drop-shadow(0 0 30px rgba(0,193,118,0.18));
        }
        .cin-logo-header {
          width: 156px;
        }
        .cin-logo-footer {
          width: 172px;
        }
      }

      /* Float */
      @keyframes cin-float { 0%,100% { transform: translate3d(0,0,0); } 50% { transform: translate3d(0,-10px,0); } }
      .cin-float-1 { animation: cin-float 4.8s ease-in-out infinite; }
      .cin-float-2 { animation: cin-float 5.6s ease-in-out 1.2s infinite; }
      .cin-float-3 { animation: cin-float 6.2s ease-in-out 0.6s infinite; }
      .cin-float-4 { animation: cin-float 5.2s ease-in-out 1.8s infinite; }

      /* Marquee */
      @keyframes cin-marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
      .cin-marquee { animation: cin-marquee 28s linear infinite; }

      /* Sticky crossfade */
      .cin-sticky-img {
        position: absolute; inset: 0;
        opacity: 0;
        transform: scale(1.08);
        filter: blur(6px);
        transition: opacity 900ms var(--cin-ease), transform 1600ms var(--cin-ease), filter 900ms var(--cin-ease);
        will-change: opacity, transform, filter;
      }
      .cin-sticky-img.cin-active {
        opacity: 1;
        transform: scale(1);
        filter: blur(0);
      }

      /* ─── GLOW SYSTEM ─────────────────────────────────────────────────── */

      /* Ambient pulsing orbs in section backgrounds */
      @keyframes cin-glow-pulse {
        0%, 100% { opacity: 0.45; transform: scale(1); }
        50%      { opacity: 0.75; transform: scale(1.08); }
      }
      .cin-orb {
        position: absolute;
        border-radius: 9999px;
        filter: blur(80px);
        pointer-events: none;
        will-change: transform, opacity;
        animation: cin-glow-pulse 8s ease-in-out infinite;
      }
      .cin-orb-green  { background: radial-gradient(circle, rgba(0,193,118,0.55) 0%, rgba(0,193,118,0) 70%); }
      .cin-orb-gold   { background: radial-gradient(circle, rgba(200,169,107,0.40) 0%, rgba(200,169,107,0) 70%); }
      .cin-orb-purple { background: radial-gradient(circle, rgba(168,85,247,0.35)  0%, rgba(168,85,247,0)  70%); }

      /* Mouse spotlight */
      .cin-spotlight {
        position: absolute; inset: 0; pointer-events: none;
        background: radial-gradient(600px circle at var(--mx, 50%) var(--my, 50%), rgba(0,193,118,0.18), transparent 60%);
        transition: background 200ms ease-out;
      }

      /* Particle field */
      @keyframes cin-particle-rise {
        from { transform: translate3d(0, 100vh, 0); opacity: 0; }
        10%  { opacity: 0.6; }
        90%  { opacity: 0.4; }
        to   { transform: translate3d(0, -10vh, 0); opacity: 0; }
      }
      .cin-particle {
        position: absolute; bottom: 0;
        width: 3px; height: 3px; border-radius: 9999px;
        background: rgba(0,193,118,0.55);
        box-shadow: 0 0 8px rgba(0,193,118,0.6);
        will-change: transform, opacity;
      }

      /* Scroll progress */
      .cin-scroll-bar {
        position: fixed; top: 0; left: 0; height: 2px;
        background: linear-gradient(90deg, transparent, ${ACCENT}, rgba(200,169,107,0.9), transparent);
        box-shadow: 0 0 12px rgba(0,193,118,0.7);
        z-index: 100;
        transition: width 80ms linear;
      }

      /* Animated chart line in hero */
      @keyframes cin-chart-draw {
        from { stroke-dashoffset: 1200; }
        to   { stroke-dashoffset: 0; }
      }
      @keyframes cin-chart-pulse {
        0%, 100% { opacity: 0.18; }
        50%      { opacity: 0.35; }
      }
      .cin-chart-path {
        stroke: ${ACCENT};
        stroke-width: 1.5;
        fill: none;
        stroke-dasharray: 1200;
        animation:
          cin-chart-draw 4.5s var(--cin-ease) both,
          cin-chart-pulse 5s ease-in-out 4.5s infinite;
        filter: drop-shadow(0 0 8px rgba(0,193,118,0.6));
      }
      .cin-chart-area {
        fill: url(#cin-chart-grad);
        opacity: 0;
        animation: cin-chart-pulse 5s ease-in-out 4.5s infinite;
      }

      /* Buttons — premium with strong glow */
      .cin-btn-green {
        position: relative;
        background: linear-gradient(135deg, #00D17F 0%, #009E63 100%);
        box-shadow:
          0 16px 40px rgba(0,193,118,0.32),
          0 0 0 1px rgba(0,193,118,0.35) inset,
          0 0 24px rgba(0,193,118,0.18);
        transition: transform 320ms var(--cin-ease), box-shadow 320ms var(--cin-ease);
      }
      .cin-btn-green::after {
        content: ''; position: absolute; inset: -2px; border-radius: inherit;
        background: radial-gradient(circle at 50% 100%, rgba(0,193,118,0.55), transparent 70%);
        opacity: 0; transition: opacity 320ms var(--cin-ease);
        z-index: -1; filter: blur(14px);
      }
      .cin-btn-green:hover {
        transform: translate3d(0,-4px,0) scale(1.015);
        box-shadow:
          0 28px 60px rgba(0,193,118,0.50),
          0 0 0 1px rgba(0,193,118,0.55) inset,
          0 0 50px rgba(0,193,118,0.40);
      }
      .cin-btn-green:hover::after { opacity: 1; }
      .cin-btn-green:active { transform: none; }

      .cin-btn-ghost {
        position: relative; overflow: hidden;
        border: 1px solid rgba(255,255,255,0.16);
        background: rgba(255,255,255,0.05);
        backdrop-filter: blur(14px);
        transition: background 280ms var(--cin-ease), border-color 280ms var(--cin-ease), transform 280ms var(--cin-ease);
      }
      .cin-btn-ghost::before {
        content: ''; position: absolute; inset: 0;
        background: linear-gradient(120deg, transparent 30%, rgba(0,193,118,0.18) 50%, transparent 70%);
        transform: translateX(-100%);
        transition: transform 700ms var(--cin-ease);
      }
      .cin-btn-ghost:hover {
        background: rgba(255,255,255,0.10);
        border-color: rgba(0,193,118,0.4);
        transform: translate3d(0,-2px,0);
      }
      .cin-btn-ghost:hover::before { transform: translateX(100%); }

      .cin-btn-white {
        background: rgba(255,255,255,0.96);
        color: #050505;
        box-shadow: 0 16px 40px rgba(255,255,255,0.10);
        transition: transform 320ms var(--cin-ease), background 280ms var(--cin-ease), box-shadow 320ms var(--cin-ease);
      }
      .cin-btn-white:hover {
        transform: translate3d(0,-4px,0) scale(1.015);
        background: #ffffff;
        box-shadow: 0 24px 56px rgba(255,255,255,0.20);
      }

      /* Package cards */
      .cin-pkg-card { transition: transform 320ms var(--cin-ease), box-shadow 320ms var(--cin-ease), border-color 320ms var(--cin-ease); }
      .cin-pkg-card:hover { transform: translate3d(0,-10px,0); }
      .cin-pkg-featured {
        box-shadow:
          0 30px 70px rgba(0,193,118,0.18),
          0 0 0 1px rgba(0,193,118,0.30) inset,
          0 0 60px rgba(0,193,118,0.12);
      }
      .cin-pkg-featured:hover {
        box-shadow:
          0 40px 90px rgba(0,193,118,0.30),
          0 0 0 1px rgba(0,193,118,0.50) inset,
          0 0 90px rgba(0,193,118,0.22);
      }

      /* Glow ring on portrait/cards */
      .cin-glow-ring {
        position: relative;
      }
      .cin-glow-ring::before {
        content: ''; position: absolute; inset: -2px; border-radius: inherit;
        background: linear-gradient(135deg, rgba(0,193,118,0.55), rgba(200,169,107,0.30), rgba(0,193,118,0.55));
        z-index: -1; filter: blur(18px); opacity: 0.55;
        animation: cin-glow-pulse 6s ease-in-out infinite;
      }

      /* Nav */
      .cin-nav { transition: background 400ms var(--cin-ease), border-color 400ms; }
      .cin-nav.cin-nav-scrolled {
        background: rgba(5,5,5,0.92);
        border-bottom: 1px solid rgba(255,255,255,0.07);
        backdrop-filter: blur(28px);
        box-shadow: 0 8px 32px rgba(0,0,0,0.4);
      }

      /* Story card active */
      .cin-story-card { transition: border-color 400ms var(--cin-ease), background 400ms var(--cin-ease), box-shadow 400ms var(--cin-ease); }
      .cin-story-card.cin-story-active {
        border-color: rgba(0,193,118,0.35) !important;
        background: rgba(0,193,118,0.06) !important;
        box-shadow: 0 16px 48px rgba(0,193,118,0.18), 0 0 60px rgba(0,193,118,0.06);
      }

      /* Featured top glow line */
      .cin-featured-line { position: relative; }
      .cin-featured-line::before {
        content: ''; position: absolute; top: -1px; left: 0; right: 0; height: 1px;
        background: linear-gradient(90deg, transparent, rgba(0,193,118,0.7), transparent);
        pointer-events: none;
      }

      /* Trust badge */
      .cin-trust-badge {
        transition: transform 280ms var(--cin-ease), box-shadow 280ms var(--cin-ease), border-color 280ms;
      }
      .cin-trust-badge:hover {
        transform: translate3d(0,-3px,0);
        border-color: rgba(0,193,118,0.40);
        box-shadow: 0 12px 32px rgba(0,193,118,0.18);
      }

      /* FAQ */
      .cin-faq-item summary { list-style: none; cursor: pointer; }
      .cin-faq-item summary::-webkit-details-marker { display: none; }
      .cin-faq-chev { transition: transform 280ms var(--cin-ease); }
      .cin-faq-item[open] .cin-faq-chev { transform: rotate(180deg); }
      .cin-faq-item { transition: border-color 320ms var(--cin-ease), background 320ms var(--cin-ease); }
      .cin-faq-item[open] {
        border-color: rgba(0,193,118,0.30) !important;
        background: rgba(0,193,118,0.04) !important;
      }
      .cin-faq-body {
        max-height: 0; opacity: 0; overflow: hidden;
        transition: max-height 320ms var(--cin-ease), opacity 320ms var(--cin-ease);
      }
      .cin-faq-item[open] .cin-faq-body { max-height: 320px; opacity: 1; }

      /* Counter glow */
      .cin-stat-num {
        text-shadow: 0 0 24px rgba(0,193,118,0.35);
      }

      /* Gradient section divider */
      .cin-section-div {
        height: 1px;
        background: linear-gradient(90deg, transparent, rgba(0,193,118,0.25), rgba(200,169,107,0.20), rgba(0,193,118,0.25), transparent);
      }

      .cin-mobile-menu {
        max-height: calc(100vh - var(--cin-home-header-height, 64px));
        max-height: calc(100dvh - var(--cin-home-header-height, 64px));
        scrollbar-gutter: stable;
      }
      .cin-home .cin-btn-green { color: #050505; }
      .cin-home :is(a, button, summary):focus-visible {
        outline: 2px solid #FFFFFF;
        outline-offset: 4px;
      }
      .cin-home.cin-motion-disabled *,
      .cin-home.cin-motion-disabled *::before,
      .cin-home.cin-motion-disabled *::after {
        animation: none !important;
        transition: none !important;
        scroll-behavior: auto !important;
      }
      .cin-home.cin-motion-disabled [data-reveal] {
        opacity: 1 !important; transform: none !important; filter: none !important;
      }
      .cin-motion-disabled .cin-marquee { flex-wrap: wrap; justify-content: center; gap: 1rem 0; white-space: normal; }
      .cin-motion-disabled [data-motion-duplicate] { display: none; }
      @media (prefers-reduced-motion: reduce) {
        .cin-home *, .cin-home *::before, .cin-home *::after {
          animation: none !important; transition: none !important; scroll-behavior: auto !important;
        }
      }
    `}</style>
  );
}

// ─── Scroll progress bar ──────────────────────────────────────────────────────
function ScrollProgress() {
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement;
      const total = h.scrollHeight - h.clientHeight;
      setPct(total > 0 ? (h.scrollTop / total) * 100 : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return <div className="cin-scroll-bar" style={{ width: `${pct}%` }} />;
}

// ─── Particle field (subtle) ──────────────────────────────────────────────────
function ParticleField({ count = 14 }: { count?: number }) {
  const reduced = useContext(HomeMotionContext).disabled;
  if (reduced) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: count }).map((_, i) => {
        const left = Math.random() * 100;
        const dur = 14 + Math.random() * 18;
        const delay = -Math.random() * dur;
        const size = 1.5 + Math.random() * 2.5;
        return (
          <span
            key={i}
            className="cin-particle"
            style={{
              left: `${left}%`,
              width: `${size}px`,
              height: `${size}px`,
              animation: `cin-particle-rise ${dur}s linear ${delay}s infinite`,
            }}
          />
        );
      })}
    </div>
  );
}

// ─── Animated SVG chart line for hero background ──────────────────────────────
function AnimatedChartBg() {
  return (
    <svg
      className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 w-full opacity-50"
      viewBox="0 0 1200 400"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="cin-chart-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%"  stopColor={ACCENT} stopOpacity="0.35" />
          <stop offset="100%" stopColor={ACCENT} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        className="cin-chart-area"
        d="M0,320 L80,290 L160,310 L240,250 L320,270 L400,210 L480,230 L560,170 L640,200 L720,140 L800,160 L880,110 L960,130 L1040,80 L1120,100 L1200,60 L1200,400 L0,400 Z"
      />
      <path
        className="cin-chart-path"
        d="M0,320 L80,290 L160,310 L240,250 L320,270 L400,210 L480,230 L560,170 L640,200 L720,140 L800,160 L880,110 L960,130 L1040,80 L1120,100 L1200,60"
      />
    </svg>
  );
}

// ─── Animated counter ─────────────────────────────────────────────────────────
function AnimatedCounter({
  value, prefix = '', suffix = '', start, reduced,
}: {
  value: number; prefix?: string; suffix?: string; start: boolean; reduced: boolean;
}) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (!start) { setDisplay(0); return undefined; }
    if (reduced) { setDisplay(value); return undefined; }
    const began = performance.now();
    let frameId = 0;
    const tick = (now: number) => {
      const p = Math.min((now - began) / 920, 1);
      setDisplay(value * (1 - Math.pow(1 - p, 4)));
      if (p < 1) frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [start, value, reduced]);
  return <span className="cin-stat-num">{prefix}{Math.round(display).toLocaleString()}{suffix}</span>;
}

// ─── Nav ──────────────────────────────────────────────────────────────────────
function CinematicNav({ onScrollTo }: { onScrollTo: (id: string) => void }) {
  const { language, setLanguage, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const navContentRef = useRef<HTMLDivElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuTriggerRef.current?.focus();
      }
    };
    const desktop = window.matchMedia('(min-width: 1280px)');
    const onResize = () => { if (desktop.matches) setMenuOpen(false); };
    document.addEventListener('keydown', onKeyDown);
    desktop.addEventListener('change', onResize);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      desktop.removeEventListener('change', onResize);
    };
  }, [menuOpen]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const content = navContentRef.current;
    if (!content) return;
    const updateHeight = () => document.documentElement.style.setProperty('--cin-home-header-height', `${content.getBoundingClientRect().height}px`);
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(content);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty('--cin-home-header-height');
    };
  }, []);

  const navLinks = CINEMATIC_PRIMARY_NAV_ITEMS.map((item) => ({
    key: item.key,
    sectionId: item.sectionId,
    href: item.href,
    label: isArabic ? item.labelAr : item.labelEn,
  }));
  const localePrefix = `/${language}`;
  const switchLanguage = () => {
    const nextLanguage = language === 'ar' ? 'en' : 'ar';
    setLanguage(nextLanguage);
    window.location.assign(`/${nextLanguage}${window.location.search}${window.location.hash}`);
  };

  const handleNavClick = (sectionId: string, href: string) => {
    if (href.startsWith('/#')) {
      onScrollTo(sectionId);
      return;
    }

    window.location.assign(`${localePrefix}${href}`);
  };

  return (
    <header className={`cin-nav sticky top-0 z-50 bg-[#050505] ${scrolled ? 'cin-nav-scrolled' : ''}`} dir={isRTL ? 'rtl' : 'ltr'}>
      <div ref={navContentRef}>
      <div className="container mx-auto flex h-16 items-center justify-between px-4 md:h-20 md:px-8">
        <Link href={localePrefix} className="flex shrink-0 items-center gap-2"><img src={BRAND_LOGO_SRC} width={552} height={203} alt={APP_TITLE} className="cin-logo-img cin-logo-header" /></Link>
        <nav className="hidden items-center gap-5 whitespace-nowrap text-sm font-medium text-white/75 xl:flex">
          {navLinks.map((item) => (
            <button key={item.key} type="button" onClick={() => handleNavClick(item.sectionId, item.href)} className="transition-colors duration-200 hover:text-white">{item.label}</button>
          ))}
        </nav>
        <div className="hidden shrink-0 items-center gap-4 xl:flex">
          <button type="button" onClick={switchLanguage} className="text-xs font-semibold text-white/55 transition-colors hover:text-white">
            {getLanguageSwitchLabel(language)}
          </button>
          <button type="button" onClick={() => onScrollTo(DEFAULT_CINEMATIC_PRIMARY_ACTION.href.slice(2))} className="cin-btn-green inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white">
            {isArabic ? DEFAULT_CINEMATIC_PRIMARY_ACTION.labelAr : DEFAULT_CINEMATIC_PRIMARY_ACTION.labelEn}<ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
        <button ref={menuTriggerRef} type="button" className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-white/80 hover:text-white xl:hidden" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen} aria-controls="cin-home-mobile-menu" aria-label={isArabic ? (menuOpen ? 'إغلاق القائمة' : 'فتح القائمة') : (menuOpen ? 'Close menu' : 'Open menu')}>
          {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>
      </div>
        <nav id="cin-home-mobile-menu" hidden={!menuOpen} aria-label={isArabic ? 'القائمة الرئيسية' : 'Main navigation'} className="cin-mobile-menu absolute inset-x-0 top-full overflow-y-auto overscroll-contain border-t border-white/10 bg-[#0A0A0A] px-4 pb-6 pt-4 xl:hidden">
          <div className="flex flex-col gap-5">
            <button
              type="button"
              onClick={switchLanguage}
              className="inline-flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-semibold text-white/80"
            >
              <span>{isArabic ? 'اللغة' : 'Language'}</span>
              <span className="text-[#00C176]">{getLanguageSwitchLabel(language)}</span>
            </button>
            {navLinks.map((item) => (
              <button key={item.key} type="button" onClick={() => { handleNavClick(item.sectionId, item.href); setMenuOpen(false); }} className="text-start text-base font-medium text-white/70 hover:text-white">{item.label}</button>
            ))}
            <button type="button" onClick={() => { onScrollTo(DEFAULT_CINEMATIC_PRIMARY_ACTION.href.slice(2)); setMenuOpen(false); }} className="cin-btn-green mt-1 inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white">
              {isArabic ? DEFAULT_CINEMATIC_PRIMARY_ACTION.labelAr : DEFAULT_CINEMATIC_PRIMARY_ACTION.labelEn}<ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
        </nav>
    </header>
  );
}

function DecemberAnnouncement() {
  const { language } = useLanguage();
  const ar = language === 'ar';
  const clock = useOfferClock();
  const seconds = useOfferSeconds();
  if (!clock?.december || !seconds) return null;

  const price = (minor: number) => <bdi dir="ltr">₪{(minor / 100).toLocaleString('en-US')}</bdi>;
  return (
    <Link
      href={`/${language}/packages/comprehensive#offer`}
      dir={ar ? 'rtl' : 'ltr'}
      className="group relative z-10 flex shrink-0 flex-wrap items-center justify-center gap-x-2 min-[360px]:gap-x-5 gap-y-2 border-y border-emerald-300/25 bg-[linear-gradient(105deg,#051914,#09382b_50%,#051914)] px-3 py-2.5 text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-emerald-300 sm:gap-x-7 md:py-3"
    >
      <span className="flex w-full items-center justify-center gap-2.5 text-center sm:w-auto sm:text-start">
        <Gift aria-hidden="true" className="hidden size-8 shrink-0 text-[#70f0b4] min-[380px]:block" strokeWidth={1.7} />
        <span>
          <strong className="block text-sm font-bold leading-5 md:text-base">
            {ar ? 'الناسخ هدية مع الباقة الشاملة' : 'Trade Copier gift with Comprehensive'}
          </strong>
          <span className="block text-xs leading-5 text-emerald-100 md:text-sm">
            {ar ? <>الآن {price(clock.amount)} · من 1 يناير {price(clock.newPrice)}</>
              : <>{price(clock.amount)} now · {price(clock.newPrice)} from Jan 1</>}
          </span>
        </span>
      </span>
      <span role="timer" aria-live="off" aria-label={ar ? 'الوقت المتبقي لارتفاع السعر' : 'Time until the price increases'} className="flex shrink-0 gap-1 text-center">
        {countdownUnits(seconds, ar).map(({ label, value }) => (
          <span key={label} className="flex w-9 flex-col items-center rounded-lg border border-emerald-200/15 bg-black/30 py-1 md:w-11">
            <span className="text-base font-bold leading-5 tabular-nums text-[#89f6c3] md:text-lg md:leading-5" dir="ltr">{value}</span>
            <span className="text-[10px] leading-4 text-emerald-50 md:text-xs">{label}</span>
          </span>
        ))}
      </span>
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#80f1b8] px-2 min-[360px]:px-3 py-2 text-xs font-bold text-[#042b1e] transition-colors group-hover:bg-white sm:px-4 md:text-sm">
        {ar ? 'تفاصيل العرض' : 'View offer'}
        <ArrowUpRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
      </span>
    </Link>
  );
}

// ─── Featured limited-time Live Package ─────────────────────────────────────
function FeaturedLivePackageSection() {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const { data: liveState } = trpc.packages.livePublicState.useQuery(undefined, {
    staleTime: PUBLIC_OFFER_STATE_STALE_MS,
  });
  const ref = useRef<HTMLElement | null>(null);
  useScrollReveal(ref);

  if (!liveState?.purchasable) return null;

  const cohortCopy = liveState.cohortStatus === 'in_progress'
    ? (isArabic ? 'الفوج قائم الآن: احصل على التسجيلات المنشورة، واللقاءات القادمة، وما تبقى من الجلسات المباشرة.' : 'The cohort is underway: get published recordings, upcoming meetings, and the remaining live sessions.')
    : (isArabic ? 'لقاءان تعليميان ولقاءان للتداول والتحليل المباشر أسبوعياً لمدة ثلاثة أشهر. يُعلن موعد البداية والجدول عند اعتمادهما.' : 'Two educational and two live trading/analysis sessions weekly for three months. The start date and schedule will be announced once approved.');

  return (
    <section ref={ref} className="relative overflow-hidden border-y border-[#C8A96B]/15 bg-[#080706] py-12 md:py-16" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="cin-orb cin-orb-gold" style={{ width: 520, height: 520, top: '-70%', right: '-8%', opacity: 0.62 }} />
      <div className="container relative mx-auto px-4 md:px-8">
        <div data-reveal className="mx-auto grid max-w-6xl items-center gap-8 overflow-hidden rounded-[32px] border border-[#C8A96B]/35 bg-gradient-to-br from-[#C8A96B]/[0.18] via-white/[0.04] to-[#050505] p-7 shadow-[0_28px_90px_rgba(200,169,107,0.12)] md:grid-cols-[1fr_auto] md:p-10">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#C8A96B]/35 bg-[#C8A96B]/10 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#E8CB8B]">
              <Zap className="h-3.5 w-3.5 fill-current" />
              {isArabic ? 'بكج مؤقت ومحدود' : 'Limited-time cohort'}
            </div>
            <h2 className="mt-5 text-3xl font-extrabold tracking-[-0.03em] text-white md:text-5xl">
              {isArabic ? liveState.nameAr : liveState.nameEn}
            </h2>
            <p className="mt-4 max-w-3xl text-base leading-8 text-white/68 md:text-lg">{cohortCopy}</p>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm text-white/65">
              <span className="inline-flex items-center gap-2"><Users className="h-4 w-4 text-[#C8A96B]" />{isArabic ? 'فوج تدريبي مباشر' : 'Live training cohort'}</span>
              <span className="inline-flex items-center gap-2"><CheckCircle className="h-4 w-4 text-[#00C176]" />{isArabic ? 'السعر شامل الضريبة' : 'VAT-inclusive pricing'}</span>
              <span className="inline-flex items-center gap-2"><Clock3 className="h-4 w-4 text-[#C8A96B]" />{isArabic ? 'التسجيل متاح الآن؛ الموعد يُعلن لاحقاً' : 'Registration open; dates to be announced'}</span>
            </div>
          </div>
          <div className="min-w-[250px] rounded-3xl border border-white/10 bg-black/30 p-6 text-start md:text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/45">{isArabic ? 'السعر الأساسي' : 'Standard price'}</p>
            <p className="mt-2 text-4xl font-extrabold text-[#00C176]">{formatIlsAmount(liveState.price / 100)}</p>
            <p className="mt-2 text-xs leading-5 text-white/48">{isArabic ? 'أسعار خاصة للمشتركين الحاليين تظهر بعد تسجيل الدخول.' : 'Existing subscribers see their special price after signing in.'}</p>
            <div className="mt-5 grid gap-3">
              <Link href={`/${language}/packages/live-package`} className="cin-btn-green inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-bold text-white">{isArabic ? 'اشترك الآن' : 'Register now'}<ArrowUpRight className="h-4 w-4" /></Link>
              <Link href={`/${language}/packages/live-package`} className="text-center text-sm font-semibold text-[#E8CB8B] transition-colors hover:text-white">{isArabic ? 'اكتشف التفاصيل' : 'View package details'}</Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── 1. Hero (with mouse spotlight + chart bg + particles + glow orbs) ───────
function HeroSection({ onScrollTo, showCompanyIntro }: { onScrollTo: (id: string) => void; showCompanyIntro: boolean }) {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const heroRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    const onMove = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 100;
      const y = ((e.clientY - r.top) / r.height) * 100;
      el.style.setProperty('--mx', `${x}%`);
      el.style.setProperty('--my', `${y}%`);
    };
    el.addEventListener('mousemove', onMove);
    return () => el.removeEventListener('mousemove', onMove);
  }, []);

  const heroHighlights = isArabic
    ? [
        {
          id: 'languages',
          icon: Languages,
          label: 'لغات المحتوى العام',
          value: 'لغتان',
          detail: null,
          valueClass: 'text-2xl',
          cardClass: 'border-white/15 bg-white/[0.07]',
          iconWrapClass: 'bg-[#00C176]/22',
          iconClass: 'text-[#00C176]',
          shadow: '0 24px 60px rgba(0,193,118,0.18)',
          floatClass: 'cin-float-1',
        },
        {
          id: 'stages',
          icon: Award,
          label: 'المراحل التعليمية',
          value: '8 مراحل',
          detail: null,
          valueClass: 'text-2xl',
          cardClass: 'border-[#00C176]/25 bg-[#00C176]/[0.10]',
          iconWrapClass: 'bg-[#C8A96B]/22',
          iconClass: 'text-[#C8A96B]',
          shadow: '0 24px 60px rgba(0,193,118,0.22)',
          floatClass: 'cin-float-2',
        },
        {
          id: 'lexai',
          icon: Sparkles,
          label: 'تحليل ذكي',
          value: 'LexAI',
          detail: null,
          valueClass: 'text-xl',
          cardClass: 'border-white/15 bg-white/[0.07]',
          iconWrapClass: 'bg-[#00C176]/22',
          iconClass: 'text-[#00C176]',
          shadow: '0 24px 60px rgba(0,193,118,0.18)',
          floatClass: 'cin-float-3',
        },
        {
          id: 'live-trading',
          icon: Users,
          label: 'جلسات مباشرة',
          value: 'تداول لايف',
          detail: null,
          valueClass: 'text-xl',
          cardClass: 'border-white/15 bg-white/[0.07]',
          iconWrapClass: 'bg-[#C8A96B]/20',
          iconClass: 'text-[#C8A96B]',
          shadow: '0 24px 60px rgba(200,169,107,0.18)',
          floatClass: 'cin-float-4',
        },
      ]
    : [
        {
          id: 'languages',
          icon: Languages,
          label: 'Public content languages',
          value: '2 languages',
          detail: null,
          valueClass: 'text-2xl',
          cardClass: 'border-white/15 bg-white/[0.07]',
          iconWrapClass: 'bg-[#00C176]/22',
          iconClass: 'text-[#00C176]',
          shadow: '0 24px 60px rgba(0,193,118,0.18)',
          floatClass: 'cin-float-1',
        },
        {
          id: 'stages',
          icon: Award,
          label: 'Learning stages',
          value: '8 stages',
          detail: null,
          valueClass: 'text-2xl',
          cardClass: 'border-[#00C176]/25 bg-[#00C176]/[0.10]',
          iconWrapClass: 'bg-[#C8A96B]/22',
          iconClass: 'text-[#C8A96B]',
          shadow: '0 24px 60px rgba(0,193,118,0.22)',
          floatClass: 'cin-float-2',
        },
        {
          id: 'lexai',
          icon: Sparkles,
          label: 'AI-powered',
          value: 'LexAI',
          detail: null,
          valueClass: 'text-xl',
          cardClass: 'border-white/15 bg-white/[0.07]',
          iconWrapClass: 'bg-[#00C176]/22',
          iconClass: 'text-[#00C176]',
          shadow: '0 24px 60px rgba(0,193,118,0.18)',
          floatClass: 'cin-float-3',
        },
        {
          id: 'live-trading',
          icon: Users,
          label: 'Live sessions',
          value: 'Live trading',
          detail: null,
          valueClass: 'text-xl',
          cardClass: 'border-white/15 bg-white/[0.07]',
          iconWrapClass: 'bg-[#C8A96B]/20',
          iconClass: 'text-[#C8A96B]',
          shadow: '0 24px 60px rgba(200,169,107,0.18)',
          floatClass: 'cin-float-4',
        },
      ];

  return (
    <section ref={heroRef} className="relative flex flex-1 flex-col items-start justify-center overflow-hidden" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Background image */}
      <div className="cin-bg-zoom absolute inset-0">
        <picture>
          <source media="(max-width: 767px)" srcSet="/images/landing/hero-960.webp" />
          <img src={IMG.hero} alt="" width={1536} height={1024} fetchPriority="high" className="h-full w-full object-cover object-[center_20%]" loading="eager" />
        </picture>
        <div className="absolute inset-0 bg-gradient-to-r from-[#050505]/92 via-[#050505]/70 to-[#050505]/30" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050505]/85 via-transparent to-transparent" />
      </div>

      {/* Animated SVG chart line */}
      <AnimatedChartBg />

      {/* Mouse spotlight */}
      <div className="cin-spotlight" />

      {/* Glow orbs */}
      <div className="cin-orb cin-orb-green"  style={{ width: 520, height: 520, top: '-10%', right: '-8%' }} />
      <div className="cin-orb cin-orb-purple" style={{ width: 360, height: 360, bottom: '-12%', left: '-6%', animationDelay: '2s' }} />
      <div className="cin-orb cin-orb-gold"   style={{ width: 280, height: 280, top: '40%', left: '30%', animationDelay: '4s' }} />

      {/* Particles */}
      <ParticleField count={18} />

      {/* Content */}
      <div className="relative z-10 container mx-auto px-4 py-12 md:px-8 md:py-16">
        <div className="grid items-center gap-16 lg:grid-cols-2">
          <div className="max-w-2xl">
            <div className="cin-hero-1 inline-flex items-center gap-2 rounded-full border border-[#00C176]/35 bg-[#00C176]/12 px-4 py-2 text-xs font-semibold uppercase tracking-[0.22em] text-[#00C176]" style={{ boxShadow: '0 0 24px rgba(0,193,118,0.25)' }}>
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#00C176]" style={{ boxShadow: '0 0 8px #00C176' }} />
              {isArabic ? 'اكاديمية تداول عربية في فلسطين' : 'Elite Trading Academy — Palestine'}
            </div>

            <h1 className="cin-hero-2 mt-6 text-5xl font-extrabold leading-[1.08] tracking-[-0.03em] text-white md:text-6xl lg:text-[4.25rem]">
              {isArabic ? (<>اكاديمية تداول<br /><span className="text-[#00C176]" style={{ textShadow: '0 0 40px rgba(0,193,118,0.45)' }}>تبني قرارك.</span></>) : (<>Learn trading<br /><span className="text-[#00C176]" style={{ textShadow: '0 0 40px rgba(0,193,118,0.45)' }}>in Arabic.</span></>)}
            </h1>

            <p className="cin-hero-3 mt-6 max-w-xl text-base leading-8 text-white/90 md:text-lg">
              {isArabic ? 'مسار تعليمي متكامل من الصفر حتى الاحتراف، مع إدارة مخاطر، تطبيق عملي، توصيات مباشرة، وتحليل ذكي من LexAI في مكان واحد.' : 'Learn trading in Arabic, from market basics to risk management. Practise reading charts, building a plan and reviewing decisions with LexAI.'}
            </p>

            {showCompanyIntro && <CompanyStatement className="mt-5 max-w-xl border-s-2 border-[#C8A96B]/65 ps-4 text-sm leading-7 text-white/85" />}

            <div className="cin-hero-4 mt-9 flex flex-wrap gap-4">
              <button type="button" onClick={() => onScrollTo('packages')} className="cin-btn-green inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-base font-semibold text-white">
                {isArabic ? 'قارن الباقات' : 'Compare packages'}<ArrowUpRight className="h-5 w-5" />
              </button>
              <button type="button" onClick={() => onScrollTo('story')} className="cin-btn-ghost inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-base font-semibold text-white">
                {isArabic ? 'اكتشف المسار' : 'Explore the path'}
              </button>
            </div>

            {/* Inline trust mini-row */}
            <div className="cin-hero-5 mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs font-medium text-white/80">
              <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[#00C176]" />{isArabic ? 'دفع آمن' : 'Secure payments'}</div>
              <div className="flex items-center gap-2"><Lock className="h-4 w-4 text-[#00C176]" />{isArabic ? 'بيانات محمية' : 'Encrypted data'}</div>
              <div className="flex items-center gap-2"><Languages className="h-4 w-4 text-[#C8A96B]" />{isArabic ? 'محتوى عام بلغتين' : 'Bilingual public content'}</div>
            </div>

            <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:hidden">
              {heroHighlights.map(({ id, icon: Icon, label, value, detail, valueClass, cardClass, iconWrapClass, iconClass, shadow }) => (
                <div key={id} className={`flex items-center gap-3 rounded-2xl px-4 py-4 backdrop-blur-xl ${cardClass}`} style={{ boxShadow: shadow }}>
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconWrapClass}`}><Icon className={`h-5 w-5 ${iconClass}`} /></div>
                  <div>
                    <p className="text-xs font-semibold text-white/60">{label}</p>
                    <p className={`${valueClass} font-extrabold text-white`}>{value}</p>
                    {detail ? <p className="mt-0.5 text-xs font-semibold text-[#00C176]">{detail}</p> : null}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Floating cards (desktop) */}
          <div className="hidden flex-col items-end gap-4 lg:flex">
            {heroHighlights.map(({ id, icon: Icon, label, value, detail, valueClass, cardClass, iconWrapClass, iconClass, shadow, floatClass }) => (
              <div key={id} className={`${floatClass} flex items-center gap-3 rounded-2xl px-5 py-4 backdrop-blur-xl ${cardClass}`} style={{ boxShadow: shadow }}>
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${iconWrapClass}`}><Icon className={`h-5 w-5 ${iconClass}`} /></div>
                <div>
                  <p className="text-xs font-semibold text-white/60">{label}</p>
                  <p className={`${valueClass} font-extrabold text-white`}>{value}</p>
                  {detail ? <p className="mt-0.5 text-xs font-semibold text-[#00C176]">{detail}</p> : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="absolute bottom-8 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 text-white/40">
        <p className="text-[10px] uppercase tracking-widest">{isArabic ? 'اكتشف' : 'Scroll'}</p>
        <ChevronDown className="h-5 w-5 animate-bounce" />
      </div>
    </section>
  );
}

// ─── 2. Trust badges row (NEW) ────────────────────────────────────────────────
function TrustBadgesRow() {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const badges = isArabic
    ? [
        { icon: ShieldCheck, title: 'دفع آمن',        sub: 'حوالة بنكية موثوقة' },
        { icon: Lock,        title: 'بيانات محمية',   sub: 'ممارسات وصول محمية' },
        { icon: Award,       title: 'محتوى أصلي',     sub: 'منهج تعليمي منظم' },
        { icon: MessageCircle, title: 'دعم بشري',     sub: 'قنوات دعم مباشرة' },
      ]
    : [
        { icon: ShieldCheck, title: 'Secure payments',  sub: 'Trusted bank transfer' },
        { icon: Lock,        title: 'Protected data',   sub: 'Protected-access practices' },
        { icon: Award,       title: 'Original content', sub: 'Structured curriculum' },
        { icon: MessageCircle, title: 'Human support',  sub: 'Direct support channels' },
      ];
  return (
    <section className="relative bg-[#070707] py-10 md:py-12" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="cin-orb cin-orb-green" style={{ width: 500, height: 500, top: '-50%', left: '-10%', opacity: 0.18 }} />
      <div className="container mx-auto px-4 md:px-8">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {badges.map(({ icon: Icon, title, sub }) => (
            <div key={title} className="cin-trust-badge flex items-center gap-3 rounded-2xl border border-white/08 bg-white/[0.03] px-4 py-4 md:px-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#00C176]/15">
                <Icon className="h-5 w-5 text-[#00C176]" />
              </div>
              <div>
                <p className="text-sm font-bold text-white">{title}</p>
                <p className="mt-0.5 text-xs text-white/45">{sub}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── 3. Trust marquee ─────────────────────────────────────────────────────────
function TrustBar() {
  const { language } = useLanguage();
  const isArabic = language === 'ar';
  const motion = useContext(HomeMotionContext);
  const items = isArabic
    ? ['محتوى عام بلغتين', '8 مراحل تعليمية', 'توصيات مباشرة', 'LexAI للتحليل الذكي', 'دعم بشري', 'محتوى مدى الحياة', 'تعليم منظم']
    : ['Bilingual public content', '8 learning stages', 'Live signals', 'LexAI intelligent analysis', 'Human support', 'Lifetime access', 'Structured learning'];
  const doubled = [...items, ...items];
  return (
    <div className="overflow-hidden border-y border-white/06 bg-[#0A0A0A] py-4">
      <div className="cin-marquee flex whitespace-nowrap">
        {doubled.map((item, i) => (
          <span key={i} aria-hidden={i >= items.length ? true : undefined} data-motion-duplicate={i >= items.length ? '' : undefined} className="inline-flex items-center gap-3 px-8 text-sm font-semibold text-white/65">
            <span className="h-1 w-1 rounded-full bg-[#00C176]" style={{ boxShadow: '0 0 6px #00C176' }} />{item}
          </span>
        ))}
      </div>
      <div className="mt-4 text-center">
        {motion.reduced ? (
          <p className="text-xs text-white/65">{isArabic ? 'تقليل الحركة مفعّل حسب إعدادات جهازك' : 'Reduced motion is enabled in your device settings'}</p>
        ) : (
          <button type="button" onClick={motion.toggle} aria-pressed={motion.paused} className="rounded-full border border-white/30 px-4 py-2 text-xs font-semibold text-white/80 hover:text-white">
            {isArabic ? (motion.paused ? 'استئناف الحركة' : 'إيقاف الحركة مؤقتاً') : (motion.paused ? 'Resume animations' : 'Pause animations')}
          </button>
        )}
      </div>
    </div>
  );
}

// ─── 4. Sticky storytelling ───────────────────────────────────────────────────
function StickyStorySection() {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const sectionRef = useRef<HTMLElement | null>(null);
  useScrollReveal(sectionRef);

  const desktopStoryImagePosition = '12% center';

  const allCards = isArabic
    ? [
        { icon: Target,     title: 'علم نفس السوق',            body: 'افهم كيف تتحرك الأسواق وكيف تؤثر العواطف على قراراتك — الأساس الذي يفتقده أغلب المتداولين.' },
        { icon: TrendingUp, title: 'التحليل الفني و الاساسي الاحترافي', body: 'ادمج قراءة الشارت مع فهم الأخبار والبيانات الاقتصادية لتبني رؤية أوضح وأكثر توازناً قبل أي قرار.' },
        { icon: Zap,        title: 'التنفيذ الحقيقي في السوق', body: 'توصيات حية مع تحليل مفصّل لكل صفقة — ليس تعليماً نظرياً بل تنفيذ فعلي في السوق.' },
        { icon: Award,      title: 'إدارة المخاطر',            body: 'أهم مهارة يتجاهلها المبتدئون. تعلّم كيف تحمي رأسمالك وتبقى في السوق على المدى البعيد.' },
        { icon: Users,      title: 'جلسات تداول مباشرة',       body: 'تعلّم جنباً إلى جنب مع محترفين في جلسات مباشرة تغطي أحدث حركات السوق.' },
        { icon: CheckCircle, title: 'بناء الخطة التداولية',    body: 'حوّل المعرفة إلى قواعد واضحة للدخول والخروج وإدارة الصفقة، حتى لا يصبح قرارك رهين المزاج اللحظي.' },
        { icon: ShieldCheck, title: 'مراجعة الأداء والانضباط', body: 'راجع صفقاتك بوعي، اكتشف الأخطاء المتكررة، وطوّر انضباطاً يحافظ على ثباتك مع الوقت.' },
        { icon: Star,       title: 'الانتقال إلى الاحتراف',     body: 'منهج يربط التعليم بالتطبيق والمتابعة حتى تبني روتين متداول منظم وواثق على المدى الطويل.' },
      ]
    : [
        { icon: Target,     title: 'Market Psychology',      body: 'Understand how markets move and how emotions shape decisions — the foundation most traders skip.' },
        { icon: TrendingUp, title: 'Technical and Fundamental Analysis', body: 'Blend chart reading with news and macro context so every decision is built on a clearer market view.' },
        { icon: Zap,        title: 'Live Market Execution',  body: 'Live trade recommendations with detailed analysis for each position. Not theory — real execution.' },
        { icon: Award,      title: 'Risk Management',        body: 'The most critical skill beginners ignore. Learn to protect your capital and stay in the game long-term.' },
        { icon: Users,      title: 'Live Trading Sessions',  body: 'Learn side-by-side with professionals in live sessions covering the latest market moves.' },
        { icon: CheckCircle, title: 'Trading Plan Design',    body: 'Turn knowledge into clear entry, exit, and risk rules so your execution is driven by process, not mood.' },
        { icon: ShieldCheck, title: 'Performance Review and Discipline', body: 'Review your trades, spot repeated mistakes, and build the discipline that keeps performance stable over time.' },
        { icon: Star,       title: 'Professional Progression', body: 'A structured path that connects learning, execution, and follow-up so you grow into a confident, organized trader.' },
      ];

  const allImages = [IMG.academy, IMG.dashboard, IMG.tech, IMG.workspace, IMG.learn, IMG.mentor, IMG.community, IMG.success];

  // Split into two sticky chapters so each chapter's cards column ≈ the sticky panel height,
  // keeping the sticky image visible beside the cards for the whole scroll.
  const chapterOne = { cards: allCards.slice(0, 4), images: allImages.slice(0, 4), startIndex: 0 };
  const chapterTwo = { cards: allCards.slice(4, 8), images: allImages.slice(4, 8), startIndex: 4 };

  return (
    <section id="story" ref={sectionRef} className="relative bg-[#050505] py-20 md:py-28" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="cin-orb cin-orb-green" style={{ width: 500, height: 500, top: '10%', right: '-15%' }} />
      </div>
      <div className="container mx-auto px-4 md:px-8">
        <div data-reveal className="mb-14 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#00C176]">{isArabic ? 'المسار التعليمي' : 'The curriculum'}</p>
          <h2 className="mt-3 text-4xl font-extrabold tracking-[-0.03em] text-white md:text-5xl">{isArabic ? 'من الصفر إلى الاحتراف' : 'From zero to professional'}</h2>
        </div>

        <StickyStoryChapter
          cards={chapterOne.cards}
          images={chapterOne.images}
          startIndex={chapterOne.startIndex}
          isArabic={isArabic}
          desktopStoryImagePosition={desktopStoryImagePosition}
        />
        <div className="mt-12 lg:mt-16" />
        <StickyStoryChapter
          cards={chapterTwo.cards}
          images={chapterTwo.images}
          startIndex={chapterTwo.startIndex}
          isArabic={isArabic}
          desktopStoryImagePosition={desktopStoryImagePosition}
        />
      </div>
    </section>
  );
}

// The browser may preload several screens of large mobile illustrations on a slow connection.
// Reserve the card height and fetch the image just before it enters the viewport.
function MobileStoryImage({ src }: { src: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!frame.current) return;
    if (!("IntersectionObserver" in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "480px 0px" });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={frame} className="mb-5 h-48 overflow-hidden rounded-2xl lg:hidden">
      {visible && <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />}
    </div>
  );
}

type StickyStoryCard = { icon: typeof Target; title: string; body: string };

function StickyStoryChapter({
  cards,
  images,
  startIndex,
  isArabic,
  desktopStoryImagePosition,
}: {
  cards: StickyStoryCard[];
  images: string[];
  startIndex: number;
  isArabic: boolean;
  desktopStoryImagePosition: string;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            const idx = Number(e.target.getAttribute('data-story-idx'));
            if (!Number.isNaN(idx)) setActiveIdx(idx);
          }
        });
      },
      { threshold: 0.55 },
    );
    cardRefs.current.forEach((el) => el && obs.observe(el));
    return () => obs.disconnect();
  }, []);

  return (
    <div className="relative flex gap-0 lg:gap-14">
      <div className="hidden w-1/2 shrink-0 lg:block">
        <div className="cin-glow-ring sticky top-20 h-[78vh] overflow-hidden rounded-3xl">
          {images.map((src, i) => (
            <img
              key={src}
              loading="lazy"
              decoding="async"
              src={src}
              alt=""
              className={`cin-sticky-img h-full w-full object-cover ${activeIdx === i ? 'cin-active' : ''}`}
              style={{ objectPosition: desktopStoryImagePosition }}
            />
          ))}
          <div className="absolute inset-0 bg-gradient-to-t from-[#050505]/65 to-transparent" />
          <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 gap-2">
            {images.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all duration-500 ${activeIdx === i ? 'w-7 bg-[#00C176]' : 'w-1.5 bg-white/30'}`}
                style={activeIdx === i ? { boxShadow: '0 0 10px #00C176' } : undefined}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-6 py-4 lg:gap-8">
        {cards.map((card, i) => {
          const Icon = card.icon;
          const stageNumber = startIndex + i + 1;
          return (
            <div
              key={i}
              ref={(el) => { cardRefs.current[i] = el; }}
              data-story-idx={i}
              className={`cin-story-card rounded-3xl border border-white/08 bg-white/[0.025] p-6 md:p-8 ${activeIdx === i ? 'cin-story-active' : ''}`}
            >
              <MobileStoryImage src={images[i]} />
              <div className="flex items-start gap-4">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-colors duration-300 ${activeIdx === i ? 'bg-[#00C176]/22' : 'bg-white/05'}`}
                  style={activeIdx === i ? { boxShadow: '0 0 24px rgba(0,193,118,0.35)' } : undefined}
                >
                  <Icon className={`h-6 w-6 transition-colors duration-300 ${activeIdx === i ? 'text-[#00C176]' : 'text-white/45'}`} />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/35">{isArabic ? `المرحلة ${stageNumber}` : `Stage ${stageNumber}`}</p>
                  <h3 className="mt-1 text-xl font-bold text-white md:text-2xl">{card.title}</h3>
                  <p className="mt-3 text-base leading-7 text-white/60">{card.body}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── 5. Dashboard ─────────────────────────────────────────────────────────────
function DashboardSection() {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const ref = useRef<HTMLElement | null>(null);
  useScrollReveal(ref);

  const pillLabels = isArabic
    ? ['تحليل فني متقدم', 'توصيات مباشرة', 'إدارة المخاطر']
    : ['Advanced analysis', 'Live signals', 'Risk management'];

  return (
    <section ref={ref} className="relative overflow-hidden bg-[#0A0A0A] py-20 md:py-28" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="cin-orb cin-orb-green" style={{ width: 600, height: 600, top: '20%', left: '-15%' }} />
      <div className="cin-orb cin-orb-gold"  style={{ width: 400, height: 400, bottom: '-10%', right: '-10%', animationDelay: '3s' }} />
      <div className="container mx-auto px-4 md:px-8">
        <div data-reveal className="mb-12 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#C8A96B]">{isArabic ? 'منصة التداول' : 'Trading platform'}</p>
          <h2 className="mt-3 text-4xl font-extrabold tracking-[-0.03em] text-white md:text-5xl">{isArabic ? 'التحليل على أعلى مستوى' : 'Analysis at the highest level'}</h2>
          <p className="mx-auto mt-4 max-w-lg text-base text-white/55">{isArabic ? 'لوحة تحكم تجمع التحليل الفني وتوصيات الخبراء وقوة LexAI الذكية في مكان واحد.' : 'A dashboard combining technical analysis, expert signals, and LexAI intelligence in one place.'}</p>
        </div>

        <div data-reveal className="cin-glow-ring relative mx-auto max-w-5xl overflow-hidden rounded-3xl border border-white/12">
          <img src={IMG.dashboard} alt={isArabic ? 'لوحة تداول XFlex' : 'XFlex trading dashboard'} width={1536} height={1024} loading="lazy" decoding="async" className="h-auto w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A]/70 via-transparent to-transparent" />
          <div className="absolute inset-x-6 bottom-6 flex justify-between gap-3">
            {pillLabels.map((label) => (
              <div key={label} className="flex-1 rounded-xl border border-white/14 bg-black/65 px-4 py-3 text-center backdrop-blur-md" style={{ boxShadow: '0 0 24px rgba(0,193,118,0.18)' }}>
                <span className="mb-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[#00C176]" style={{ boxShadow: '0 0 8px #00C176' }} />
                <p className="text-xs font-semibold text-white/80">{label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── 6. LexAI conversation explainer ─────────────────────────────────────────
function LexAISection({ onScrollTo }: { onScrollTo: (id: string) => void }) {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const ref = useRef<HTMLElement | null>(null);
  useScrollReveal(ref);
  const proofItem = HOMEPAGE_FEEDBACK_PROOFS.find((item) => item.id === 'lexai-fast-result');
  const proofCopy = proofItem ? getFeedbackProofCopy(proofItem, isArabic) : null;
  const proofOpenLabel = isArabic ? 'افتح اللقطة الكاملة' : 'Open full screenshot';
  const proofBadge = isArabic ? 'لقطة حقيقية' : 'Real screenshot';

  const featureItems = isArabic
    ? [
        { icon: TrendingUp, title: 'تحليل متعدد الأطر', body: 'يقرأ الحركة من أكثر من إطار زمني حتى لا تعتمد على لقطة واحدة قد تكون مضللة.' },
        { icon: Target, title: 'مناطق الدعم والمقاومة', body: 'يحدد لك مناطق القرار المهمة ويشرح لماذا تعتبر حساسة للسوق.' },
        { icon: CheckCircle, title: 'نقاط الدخول والخروج', body: 'يعطيك سيناريوهات واضحة للدخول أو الانتظار أو إلغاء الفكرة عند تغير المعطيات.' },
        { icon: ShieldCheck, title: 'تنبيه بالمخاطرة', body: 'يربط التحليل دائماً بحدود الخطر، حتى لا تتحول الفكرة الجيدة إلى صفقة سيئة.' },
      ]
    : [
        { icon: TrendingUp, title: 'Multi-timeframe analysis', body: 'Reads the market across more than one timeframe so you are not acting on a single misleading snapshot.' },
        { icon: Target, title: 'Support and resistance zones', body: 'Highlights the key decision areas and explains why they matter to the current market structure.' },
        { icon: CheckCircle, title: 'Entry and exit scenarios', body: 'Gives you clear scenarios for entering, waiting, or invalidating the idea when conditions change.' },
        { icon: ShieldCheck, title: 'Risk-aware guidance', body: 'Keeps the analysis tied to risk boundaries so a good idea does not become a careless trade.' },
      ];

  const badges = isArabic
    ? ['تحليل متعدد الأطر', 'مستويات واضحة', 'خطة مخاطرة']
    : ['Multi-timeframe view', 'Clear zones', 'Risk plan'];

  const conversation = isArabic
    ? {
        eyebrow: 'LexAI',
        title: 'ليس مجرد اسم داخل الباقة. بل مساعد تحليلي يشرح لك القرار.',
        body: 'بدلاً من وصف عام للسوق، يشرح LexAI الفكرة، يحدد المناطق المهمة، ويربطها بسيناريو دخول وخروج وإدارة مخاطرة بلغة واضحة بالعربية أو الإنجليزية.',
        questionOne: 'الذهب قريب من مقاومة قوية. هل هذا وقت دخول أم انتظار؟',
        answerOneTitle: 'قراءة LexAI الحالية',
        answerOneBody: 'على الأربع ساعات الاتجاه ما زال صاعداً، لكن السعر الآن يختبر منطقة عرض يومية. الأفضل انتظار إغلاق واضح فوق المقاومة أو إعادة اختبار ناجحة قبل الدخول. الدخول المبكر هنا يرفع نسبة الفخ الكاذب.',
        questionTwo: 'وإذا لم يحصل الاختراق؟',
        answerTwoBody: 'إذا عاد السعر وأغلق تحت منطقة الإبطال، فالفكرة تفقد قوتها. في هذه الحالة الأفضل البقاء خارج الصفقة أو تقليل المخاطرة إلى الحد الأدنى.',
        ctaPrimary: 'شاهد الباقة الشاملة',
        ctaSecondary: 'اسأل الفريق عن LexAI',
        status: 'متصل الآن',
        subtitle: 'عربي / English',
        liveBadge: 'تحليل تفاعلي',
      }
    : {
        eyebrow: 'LexAI',
        title: 'Not just a name inside the package. A real analytical assistant.',
        body: 'Instead of giving a vague market opinion, LexAI explains the setup, marks the important zones, and connects them to entry, exit, and risk scenarios in clear Arabic or English.',
        questionOne: 'Gold is approaching a major resistance. Is this a valid entry or should I wait?',
        answerOneTitle: 'LexAI current read',
        answerOneBody: 'On the 4H chart the trend is still bullish, but price is testing a daily supply area. The stronger plan is to wait for a clean close above resistance or a successful retest before entering. Entering now increases the chance of a false breakout.',
        questionTwo: 'What if the breakout fails?',
        answerTwoBody: 'If price closes back below the invalidation area, the idea loses strength. In that case, staying out or reducing risk is the smarter response.',
        ctaPrimary: 'See the Comprehensive package',
        ctaSecondary: 'Ask the team about LexAI',
        status: 'Online now',
        subtitle: 'Arabic / English',
        liveBadge: 'Interactive analysis',
      };

  return (
    <section ref={ref} className="relative overflow-hidden bg-[#050505] py-20 md:py-28" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="cin-orb cin-orb-green" style={{ width: 520, height: 520, top: '0%', right: '-12%' }} />
      <div className="cin-orb cin-orb-gold" style={{ width: 360, height: 360, bottom: '-8%', left: '-10%', animationDelay: '2.5s' }} />
      <div className="container mx-auto px-4 md:px-8">
        <div className="grid items-start gap-12 lg:grid-cols-[1.02fr_0.98fr]">
          <div className="space-y-8">
            <div data-reveal>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#00C176]">{conversation.eyebrow}</p>
              <h2 className="mt-4 text-4xl font-extrabold tracking-[-0.03em] text-white md:text-5xl">{conversation.title}</h2>
              <p className="mt-6 max-w-2xl text-base leading-8 text-white/60">{conversation.body}</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {featureItems.map(({ icon: Icon, title, body }, index) => (
                <div
                  key={title}
                  data-reveal
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition-all duration-300 hover:border-[#00C176]/28 hover:bg-[#00C176]/[0.04]"
                  style={{ transitionDelay: `${index * 80}ms` }}
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#00C176]/14">
                    <Icon className="h-5 w-5 text-[#00C176]" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-7 text-white/58">{body}</p>
                </div>
              ))}
            </div>

            <div data-reveal className="flex flex-wrap gap-4">
              <button type="button" onClick={() => onScrollTo('packages')} className="cin-btn-green inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-base font-semibold text-white">
                {conversation.ctaPrimary}<ArrowUpRight className="h-5 w-5" />
              </button>
              <Link href={`/${isArabic ? 'ar' : 'en'}/contact`} className="cin-btn-ghost inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-base font-semibold text-white">
                  {conversation.ctaSecondary}
                </Link>
            </div>
          </div>

          <div data-reveal className="cin-glow-ring relative overflow-hidden rounded-3xl border border-white/12 bg-[linear-gradient(180deg,rgba(8,20,18,0.92),rgba(5,5,5,0.98))] p-6 md:p-8">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(0,193,118,0.12),transparent_45%),radial-gradient(circle_at_bottom,rgba(200,169,107,0.10),transparent_35%)]" />
            <div className="relative">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#00C176]/18" style={{ boxShadow: '0 0 22px rgba(0,193,118,0.28)' }}>
                    <Bot className="h-6 w-6 text-[#00C176]" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">LexAI</p>
                    <p className="text-xs text-white/45">{conversation.status} · {conversation.subtitle}</p>
                  </div>
                </div>
                <div className="inline-flex items-center gap-2 rounded-full border border-[#00C176]/25 bg-[#00C176]/10 px-3 py-1 text-xs font-semibold text-[#00C176]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#00C176]" style={{ boxShadow: '0 0 8px #00C176' }} />
                  {conversation.liveBadge}
                </div>
              </div>

              <div className="flex flex-col gap-4">
                <div className="self-end max-w-[88%] rounded-[1.35rem] rounded-br-md border border-white/10 bg-white/[0.05] px-4 py-3 text-sm leading-7 text-white/78">
                  {conversation.questionOne}
                </div>

                <div className="max-w-[92%] rounded-[1.5rem] rounded-bl-md border border-[#00C176]/24 bg-[#00C176]/[0.08] px-4 py-4 text-sm text-white/80">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#00C176]/18">
                      <Sparkles className="h-4 w-4 text-[#00C176]" />
                    </div>
                    <div>
                      <p className="font-semibold text-white">{conversation.answerOneTitle}</p>
                      <p className="mt-2 leading-7 text-white/72">{conversation.answerOneBody}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {badges.map((badge) => (
                      <span key={badge} className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-[11px] font-semibold text-white/64">
                        {badge}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="self-end max-w-[72%] rounded-[1.35rem] rounded-br-md border border-white/10 bg-white/[0.05] px-4 py-3 text-sm leading-7 text-white/78">
                  {conversation.questionTwo}
                </div>

                <div className="max-w-[84%] rounded-[1.35rem] rounded-bl-md border border-white/10 bg-black/28 px-4 py-3 text-sm leading-7 text-white/66">
                  {conversation.answerTwoBody}
                </div>
              </div>
            </div>
          </div>
        </div>

        {proofItem && proofCopy ? (
          <div data-reveal className="mt-8 overflow-hidden rounded-[2rem] border border-white/12 bg-white/[0.04] p-4 backdrop-blur-sm md:p-5">
            <div className="grid gap-4 lg:grid-cols-[0.72fr_1.28fr] lg:items-center">
              <div className="overflow-hidden rounded-[1.5rem] border border-white/10 bg-black/28">
                <div className="flex min-h-[280px] items-center justify-center p-3 sm:min-h-[340px] sm:p-4">
                  <img
                    src={proofItem.imageSrc}
                    alt={proofCopy.altText}
                    loading="lazy"
                    className="h-full max-h-[380px] w-full object-contain object-center"
                  />
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-[11px] font-semibold text-white/70">
                    <Quote className="h-3.5 w-3.5 text-[#00C176]" />
                    {proofBadge}
                  </span>
                  <span className="rounded-full border border-[#00C176]/22 bg-[#00C176]/10 px-3 py-1 text-xs font-semibold text-[#00C176]">
                    {proofCopy.metric}
                  </span>
                </div>
                <p className="mt-4 text-xs font-semibold uppercase tracking-[0.24em] text-[#00C176]">{proofCopy.eyebrow}</p>
                <h3 className="mt-3 text-2xl font-extrabold tracking-[-0.03em] text-white md:text-[2rem]">{proofCopy.title}</h3>
                <p className="mt-4 text-sm leading-7 text-white/66">{proofCopy.summary}</p>
                <p className="mt-4 text-sm leading-7 text-white/58">{proofCopy.detail}</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {proofCopy.chips.slice(0, 3).map((chip) => (
                    <span key={chip} className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-xs font-semibold text-white/64">
                      {chip}
                    </span>
                  ))}
                </div>
                <a
                  href={proofItem.imageSrc}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-white transition hover:border-[#00C176]/35 hover:text-[#00C176]"
                >
                  {proofOpenLabel}
                  <ArrowUpRight className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

// ─── 7. Mentor ────────────────────────────────────────────────────────────────
function MentorSection() {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const ref = useRef<HTMLElement | null>(null);
  useScrollReveal(ref);

  const statItems = isArabic
    ? [
        { value: 'منظم',   label: 'منهج تعليمي'    },
        { value: '8',      label: 'مراحل متكاملة'  },
        { value: 'واضح',   label: 'مسار معلن'      },
        { value: 'LexAI',  label: 'تحليل ذكي'      },
      ]
    : [
        { value: 'Structured', label: 'curriculum'     },
        { value: '8',      label: 'integrated stages' },
        { value: 'Clear',  label: 'published path'     },
        { value: 'LexAI',  label: 'AI analysis'       },
      ];

  return (
    <section id="mentor" ref={ref} className="relative overflow-hidden bg-[#050505] py-20 md:py-28" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="cin-orb cin-orb-green" style={{ width: 480, height: 480, top: '15%', right: '-10%' }} />
      <div className="container mx-auto px-4 md:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div data-reveal className="cin-glow-ring relative overflow-hidden rounded-3xl">
            <img src={IMG.mentor} alt={isArabic ? 'مدرب XFlex' : 'XFlex mentor'} width={1536} height={1024} loading="lazy" decoding="async" className="h-[500px] w-full object-cover object-top md:h-[620px] md:object-left-top" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050505]/80 via-transparent to-transparent" />
            <div className="absolute inset-x-8 bottom-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#00C176]/35 bg-[#00C176]/12 px-4 py-2 text-sm font-semibold text-[#00C176]" style={{ boxShadow: '0 0 24px rgba(0,193,118,0.30)' }}>
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#00C176]" style={{ boxShadow: '0 0 8px #00C176' }} />
                {isArabic ? 'متداول محترف' : 'Professional Trader'}
              </div>
            </div>
          </div>

          <div className="space-y-8">
            <div data-reveal>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#00C176]">{isArabic ? 'عن المدرب' : 'About the mentor'}</p>
              <h2 className="mt-4 text-4xl font-extrabold tracking-[-0.03em] text-white md:text-5xl">{isArabic ? 'خبرة حقيقية.\nنتائج قابلة للقياس.' : 'Real expertise.\nMeasurable results.'}</h2>
              <p className="mt-6 text-base leading-8 text-white/60">{isArabic ? 'ليس مجرد معلم — بل متداول فعلي يشارك طلابه في غرفة التداول الحية، ويقدم توصيات حقيقية مبنية على تحليل دقيق ومسار واضح.' : 'Not just a teacher — an active trader who shares the live trading room with students, delivering real signals built on precise analysis and a clear methodology.'}</p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {statItems.map((item, i) => (
                <div key={i} data-reveal className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition-all duration-300 hover:border-[#00C176]/35 hover:bg-[#00C176]/[0.04]" style={{ transitionDelay: `${i * 70}ms` }}>
                  <p className="cin-stat-num text-2xl font-extrabold text-[#00C176]">{item.value}</p>
                  <p className="mt-1 text-sm text-white/50">{item.label}</p>
                </div>
              ))}
            </div>

            <div data-reveal>
              <Link href={`/${isArabic ? 'ar' : 'en'}/contact`} className="cin-btn-green inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-base font-semibold text-white">{isArabic ? 'تواصل مع الفريق' : 'Talk to the team'}<ArrowUpRight className="h-5 w-5" /></Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── 8. Mobile lifestyle ──────────────────────────────────────────────────────
function MobileSection() {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const ref = useRef<HTMLElement | null>(null);
  useScrollReveal(ref);

  const featureItems = isArabic
    ? [
        { icon: Zap,        text: 'إشعارات فورية للتوصيات'  },
        { icon: TrendingUp, text: 'تحليل الشارت المباشر'    },
        { icon: Award,      text: 'متابعة تقدمك في المراحل' },
      ]
    : [
        { icon: Zap,        text: 'Instant signal notifications' },
        { icon: TrendingUp, text: 'Live chart analysis'         },
        { icon: Award,      text: 'Track your stage progress'   },
      ];

  return (
    <section ref={ref} className="relative overflow-hidden bg-[#0A0A0A] py-20 md:py-28" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="cin-orb cin-orb-purple" style={{ width: 420, height: 420, bottom: '5%', left: '-10%', animationDelay: '2s' }} />
      <div className="container mx-auto px-4 md:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div className="space-y-8">
            <div data-reveal>
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#C8A96B]">{isArabic ? 'تداول في أي مكان' : 'Trade anywhere'}</p>
              <h2 className="mt-4 text-4xl font-extrabold tracking-[-0.03em] text-white md:text-5xl">{isArabic ? 'السوق في يدك' : 'The market\nin your hand'}</h2>
              <p className="mt-6 text-base leading-8 text-white/60">{isArabic ? 'استقبل التوصيات، راجع تحليلات LexAI، وتابع مسارك التعليمي من هاتفك في أي وقت وأي مكان.' : 'Receive signals, review LexAI analysis, and track your learning journey from your phone — anytime, anywhere.'}</p>
            </div>

            <div className="flex flex-col gap-4">
              {featureItems.map(({ icon: Icon, text }, i) => (
                <div key={i} data-reveal className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4 transition-all duration-300 hover:border-[#00C176]/35 hover:bg-[#00C176]/[0.04]" style={{ transitionDelay: `${i * 80}ms` }}>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#00C176]/18" style={{ boxShadow: '0 0 16px rgba(0,193,118,0.20)' }}>
                    <Icon className="h-5 w-5 text-[#00C176]" />
                  </div>
                  <p className="text-sm font-semibold text-white/80">{text}</p>
                </div>
              ))}
            </div>
          </div>

          <div data-reveal className="cin-glow-ring relative overflow-hidden rounded-3xl">
            <img src={IMG.mobile} alt={isArabic ? 'تداول على الجوال' : 'Mobile trading'} width={1536} height={1024} loading="lazy" decoding="async" className="h-[520px] w-full object-cover object-center md:h-[620px]" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A]/55 to-transparent" />
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── 8. Community ─────────────────────────────────────────────────────────────
function CommunitySection() {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const ref = useRef<HTMLElement | null>(null);
  useScrollReveal(ref);

  return (
    <section id="community" ref={ref} className="relative overflow-hidden py-28 md:py-40" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="absolute inset-0">
        <img src={IMG.community} alt="" width={1536} height={1024} loading="lazy" decoding="async" className="h-full w-full object-cover object-center" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050505]/85 via-[#050505]/60 to-[#050505]/92" />
      </div>
      <div className="cin-orb cin-orb-green" style={{ width: 500, height: 500, top: '20%', left: '50%', transform: 'translateX(-50%)', opacity: 0.35 }} />

      <div className="relative z-10 container mx-auto px-4 text-center md:px-8">
        <div data-reveal>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#C8A96B]">{isArabic ? 'المجتمع الحصري' : 'Exclusive community'}</p>
          <h2 className="mt-4 text-5xl font-extrabold tracking-[-0.03em] text-white md:text-6xl">{isArabic ? 'ليس فقط تعليماً —\nبل انتماء.' : 'Not just education —\na community.'}</h2>
          <p className="mx-auto mt-6 max-w-xl text-base leading-8 text-white/60 md:text-lg">{isArabic ? 'انضم إلى مجتمع من المتداولين الجادين، شارك الأفكار، وتعلّم من تجارب زملائك في السوق.' : 'Join a community of serious traders, share insights, and learn from real market experiences alongside your peers.'}</p>
          <div className="mt-8 inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.10] px-6 py-3 text-sm font-semibold text-white backdrop-blur-md" style={{ boxShadow: '0 0 32px rgba(0,193,118,0.25)' }}>
            <Users className="h-4 w-4 text-[#00C176]" />
            {isArabic ? 'تعلّم وتبادل خبرات' : 'Learning and shared experience'}
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── 9. Results ───────────────────────────────────────────────────────────────
function ResultsSection() {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const ref = useRef<HTMLElement | null>(null);
  const [countersOn, setCountersOn] = useState(false);
  const reduced = useContext(HomeMotionContext).disabled;
  useScrollReveal(ref);
  const proofItem = HOMEPAGE_FEEDBACK_PROOFS.find((item) => item.id === 'reported-results');
  const proofCopy = proofItem ? getFeedbackProofCopy(proofItem, isArabic) : null;
  const proofOpenLabel = isArabic ? 'افتح التقرير الكامل' : 'Open full report screenshot';

  type ResultStat = {
    label: string;
    value?: number;
    prefix?: string;
    suffix?: string;
    display?: string;
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setCountersOn(true); },
      { threshold: 0.3 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const stats: ResultStat[] = isArabic
    ? [
        { value: 8,  label: 'مراحل تعليمية منظمة' },
        { value: 2,  label: 'لغتان للمحتوى العام' },
        { value: 2,  label: 'خياران أساسيان للباقات' },
        { value: 16, suffix: '%', label: 'ضريبة مشمولة في السعر' },
      ]
    : [
        { value: 8,  label: 'structured learning stages' },
        { value: 2,  label: 'public content languages' },
        { value: 2,  label: 'core package options' },
        { value: 16, suffix: '%', label: 'VAT included in pricing' },
      ];

  return (
    <section ref={ref} className="relative overflow-hidden py-20 md:py-28" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="absolute inset-0">
        <img src={IMG.success} alt="" width={1536} height={1024} loading="lazy" decoding="async" className="h-full w-full object-cover object-center" style={{ opacity: 0.20 }} />
        <div className="absolute inset-0 bg-[#050505]/85" />
      </div>
      <div className="cin-orb cin-orb-green" style={{ width: 600, height: 600, top: '20%', right: '-15%', opacity: 0.45 }} />

      <div className="relative z-10 container mx-auto px-4 md:px-8">
        <div data-reveal className="mb-14 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#00C176]">{isArabic ? 'هيكل واضح' : 'Clear structure'}</p>
          <h2 className="mt-3 text-4xl font-extrabold tracking-[-0.03em] text-white md:text-5xl">{isArabic ? 'المسار التعليمي بخطوات محددة' : 'A learning path with defined steps'}</h2>
        </div>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {stats.map((s, i) => (
            <div key={i} data-reveal className="rounded-3xl border border-white/12 bg-white/[0.05] p-6 text-center backdrop-blur-sm transition-all duration-300 hover:border-[#00C176]/40 hover:bg-[#00C176]/[0.05] md:p-8" style={{ transitionDelay: `${i * 80}ms`, boxShadow: '0 16px 48px rgba(0,193,118,0.10)' }}>
              <p className="text-4xl font-extrabold text-[#00C176] md:text-5xl">
                {typeof s.value === 'number'
                  ? <AnimatedCounter value={s.value} prefix={s.prefix} suffix={s.suffix} start={countersOn} reduced={reduced} />
                  : <span className="cin-stat-num">{s.display}</span>}
              </p>
              <p className="mt-3 text-sm text-white/55">{s.label}</p>
            </div>
          ))}
        </div>

        {proofItem && proofCopy ? (
          <div data-reveal className="mt-8 overflow-hidden rounded-[2rem] border border-white/12 bg-white/[0.04] p-4 backdrop-blur-sm md:p-5">
            <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#00C176]">{proofCopy.eyebrow}</p>
                <h3 className="mt-3 text-2xl font-extrabold tracking-[-0.03em] text-white md:text-[2rem]">{proofCopy.title}</h3>
                <p className="mt-4 text-sm leading-7 text-white/66">{proofCopy.summary}</p>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <span className="rounded-full border border-[#00C176]/22 bg-[#00C176]/10 px-3 py-1 text-xs font-semibold text-[#00C176]">
                    {proofCopy.metric}
                  </span>
                  {proofCopy.chips.slice(0, 2).map((chip) => (
                    <span key={chip} className="rounded-full border border-white/10 bg-black/20 px-3 py-1 text-xs font-semibold text-white/64">
                      {chip}
                    </span>
                  ))}
                </div>
                <p className="mt-5 text-sm leading-7 text-white/58">{proofCopy.detail}</p>
                <a
                  href={proofItem.imageSrc}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-white transition hover:border-[#00C176]/35 hover:text-[#00C176]"
                >
                  {proofOpenLabel}
                  <ArrowUpRight className="h-4 w-4" />
                </a>
              </div>

              <div className="overflow-hidden rounded-[1.5rem] border border-white/10 bg-black/28">
                <div className="flex min-h-[280px] items-center justify-center p-3 sm:min-h-[340px] sm:p-4">
                  <img
                    src={proofItem.imageSrc}
                    alt={proofCopy.altText}
                    loading="lazy"
                    className="h-full max-h-[380px] w-full object-contain object-center"
                  />
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

// ─── 10. Testimonial proof section ───────────────────────────────────────────
function TestimonialProofSection() {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const ref = useRef<HTMLElement | null>(null);
  useScrollReveal(ref);
  const items = HOMEPAGE_FEEDBACK_PROOFS.filter((item) => item.id === 'first-trade-confidence');

  const [idx, setIdx] = useState(0);
  const reduced = useContext(HomeMotionContext).disabled;
  useEffect(() => {
    if (reduced || items.length < 2) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % items.length), 6000);
    return () => clearInterval(t);
  }, [items.length, reduced]);

  if (!items.length) return null;
  const current = items[idx];
  const proofCopy = getFeedbackProofCopy(current, isArabic);
  const openLabel = isArabic ? 'افتح اللقطة الكاملة' : 'Open full screenshot';
  const sectionTitle = isArabic ? 'لقطة حقيقية من رحلة الطالب' : 'A real moment from the student journey';
  const sectionBody = isArabic
    ? 'لقطة شاركها أحد الطلاب من رحلته التعليمية. تختلف التجارب والنتائج من شخص لآخر.'
    : 'A student-shared moment from the learning journey. Individual experiences and results vary.';
  const snapshotLabel = isArabic ? 'لقطة حقيقية' : 'Real screenshot';
  const detailLabel = isArabic ? 'لماذا هذه اللقطة مهمة' : 'Why this proof matters';

  return (
    <section ref={ref} className="relative overflow-hidden bg-[#0A0A0A] py-20 md:py-28" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="cin-orb cin-orb-green" style={{ width: 500, height: 500, top: '10%', left: '-10%' }} />
      <div className="cin-orb cin-orb-gold"  style={{ width: 380, height: 380, bottom: '-10%', right: '-5%', animationDelay: '3s' }} />
      <div className="container mx-auto px-4 md:px-8">
        <div data-reveal className="mb-12 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#00C176]">{isArabic ? 'إثباتات حقيقية' : 'Real proof'}</p>
          <h2 className="mt-3 text-4xl font-extrabold tracking-[-0.03em] text-white md:text-5xl">{sectionTitle}</h2>
          <p className="mx-auto mt-4 max-w-3xl text-base leading-8 text-white/58">{sectionBody}</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-stretch">
          <div data-reveal className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[linear-gradient(180deg,rgba(10,18,17,0.96),rgba(6,6,6,0.98))] p-3 sm:p-4">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(0,193,118,0.12),transparent_40%),radial-gradient(circle_at_bottom,rgba(200,169,107,0.10),transparent_34%)]" />
            <div className="relative rounded-[1.5rem] border border-white/10 bg-black/28 p-3 shadow-[0_24px_64px_rgba(0,0,0,0.35)] sm:p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-[11px] font-semibold text-white/70">
                  <Quote className="h-3.5 w-3.5 text-[#00C176]" />
                  {snapshotLabel}
                </div>
                <span className="text-xs font-semibold text-[#00C176]">{proofCopy.metric}</span>
              </div>

              <div className="overflow-hidden rounded-[1.25rem] border border-white/10 bg-white/[0.03]">
                <div className="flex min-h-[420px] items-center justify-center p-3 sm:min-h-[520px] sm:p-4">
                  <img
                    key={current.id}
                    src={current.imageSrc}
                    alt={proofCopy.altText}
                    loading="lazy"
                    className="h-full max-h-[560px] w-full object-contain object-center"
                    style={{ animation: 'cin-hero-in 560ms var(--cin-ease) both' }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div data-reveal className="cin-glow-ring relative rounded-[2rem] border border-white/12 bg-white/[0.04] p-6 backdrop-blur-sm md:p-8" style={{ boxShadow: '0 24px 80px rgba(0,193,118,0.18)' }}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#00C176]">{proofCopy.eyebrow}</p>
                <h3 className="mt-3 text-3xl font-extrabold tracking-[-0.03em] text-white md:text-[2.35rem]">{proofCopy.title}</h3>
              </div>
              <a
                href={current.imageSrc}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-white transition hover:border-[#00C176]/35 hover:text-[#00C176]"
              >
                {openLabel}
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>

            <p className="mt-6 text-base leading-8 text-white/68">{proofCopy.summary}</p>

            <div className="mt-6 rounded-[1.5rem] border border-white/10 bg-black/24 p-4 sm:p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/40">{detailLabel}</p>
              <p className="mt-3 text-sm leading-7 text-white/72">{proofCopy.detail}</p>
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              {proofCopy.chips.map((chip) => (
                <span key={chip} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-semibold text-white/68">
                  {chip}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── 11. Packages ─────────────────────────────────────────────────────────────
function PackagesSection() {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const basicPricing         = getPackageDisplayPricing('basic',         20000, 5000);
  const clock=useOfferClock();
  const comprehensivePricing = getPackageDisplayPricing('comprehensive', clock?.amount??0, 35000,'ILS');
  const { data: liveState } = trpc.packages.livePublicState.useQuery(undefined, {
    staleTime: PUBLIC_OFFER_STATE_STALE_MS,
  });
  const ref = useRef<HTMLElement | null>(null);
  const [countersOn, setCountersOn] = useState(false);
  const reduced = useContext(HomeMotionContext).disabled;
  useScrollReveal(ref);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setCountersOn(true); },
      { threshold: 0.15 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const packages = [
    {
      id:       'basic' as const,
      icon:     ShieldCheck,
      name:     isArabic ? 'الباقة الأساسية' : 'Basic',
      eyebrow:  isArabic ? 'البداية الواضحة' : 'The clear start',
      pricing:  basicPricing,
      featured: false,
      href:     '/packages/basic',
      cta:      isArabic ? 'ابدأ بالأساسية' : 'Start with Basic',
      tagline:  isArabic
        ? 'مسار كامل من الصفر مع توصيات ودعم — دون LexAI.'
        : 'Full structured path with signals and support — without LexAI.',
      features: isArabic
        ? ['8 مراحل تعليمية عملية', 'فيديوهات + PDF لكل مرحلة', 'التوصيات والدعم الفني', 'وصول دائم للمادة']
        : ['8 practical learning stages', 'Videos + PDF per stage', 'Signals and technical support', 'Permanent content access'],
    },
    {
      id:       'comprehensive' as const,
      icon:     Bot,
      name:     isArabic ? 'الباقة الشاملة' : 'Comprehensive',
      eyebrow:  isArabic ? 'المسار الشامل' : 'The comprehensive path',
      pricing:  comprehensivePricing,
      featured: true,
      href:     '/packages/comprehensive',
      cta:      isArabic ? 'ابدأ بالشاملة' : 'Start with Comprehensive',
      tagline:  isArabic
        ? 'التجربة الكاملة: التعليم، التوصيات، الدعم، وLexAI كطبقة تحليل ذكية.'
        : 'The full experience: education, signals, support, and LexAI as your intelligent analysis layer.',
      features: isArabic
        ? ['كل ما في الأساسية', 'LexAI للتحليل الذكي', 'التوصيات والدعم', 'المسار الأمثل للمتداول الجاد']
        : ['Everything in Basic', 'LexAI intelligent analysis', 'Signals and support', 'Best fit for serious traders'],
    },
  ];

  return (
    <section id="packages" ref={ref} className="relative overflow-hidden bg-[#0A0A0A] py-20 md:py-28" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="cin-orb cin-orb-green" style={{ width: 600, height: 600, top: '10%', right: '-15%', opacity: 0.55 }} />
      <div className="cin-orb cin-orb-gold"  style={{ width: 420, height: 420, bottom: '5%', left: '-10%', animationDelay: '3s' }} />
      <div className="container mx-auto px-4 md:px-8">
        <div data-reveal className="mb-14 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#00C176]">{isArabic ? 'اختر مسارك' : 'Choose your path'}</p>
          <h2 className="mt-3 text-4xl font-extrabold tracking-[-0.03em] text-white md:text-5xl">{liveState?.visible ? (isArabic ? 'مسارات واضحة. قرار واحد.' : 'Clear package paths. One decision.') : (isArabic ? 'باقتان واضحتان. قرار واحد.' : 'Two clear packages. One decision.')}</h2>
          <p className="mx-auto mt-4 max-w-lg text-base text-white/52">{isArabic ? 'جميع الأسعار بالشيكل وتشمل ضريبة 16٪. المادة التعليمية تبقى مدى الحياة.' : 'All prices in ILS including 16% VAT. Learning content stays with you for life.'}</p>
        </div>

        <EasyLifeNotice className="mx-auto mb-10 max-w-3xl" />

        <div data-reveal className="mb-12 grid grid-cols-2 gap-4 md:grid-cols-4">
          {(isArabic
            ? [{ display: 'منظم', label: 'مسار تعليمي' }, { value: 8, label: 'مراحل' }, { display: 'مباشر', label: 'دعم فني' }, { value: 2, label: 'خياران' }]
            : [{ display: 'Structured', label: 'learning path' }, { value: 8, label: 'stages' }, { display: 'Live', label: 'support' }, { value: 2, label: 'packages' }]
          ).map((s, i) => (
            <div key={i} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-center transition-all duration-300 hover:border-[#00C176]/30">
              <p className="text-3xl font-extrabold text-[#00C176]">
                {'display' in s ? s.display : <AnimatedCounter value={s.value} start={countersOn} reduced={reduced} />}
              </p>
              <p className="mt-2 text-xs text-white/45">{s.label}</p>
            </div>
          ))}
        </div>

        <div className="mx-auto grid max-w-5xl gap-6 md:grid-cols-2">
          {packages.map((pkg, i) => {
            const Icon = pkg.icon;
            const offers = renewalOffers.filter((o) => o.packageId === pkg.id);
            const renewalPrice = formatIlsAmount(pkg.pricing.ilsRenewal ?? 0);
            return (
              <article
                key={pkg.id}
                data-reveal
                className={`cin-pkg-card relative overflow-hidden rounded-3xl border p-7 md:p-9 ${
                  pkg.featured
                    ? 'cin-featured-line cin-pkg-featured border-[#00C176]/30 bg-gradient-to-b from-[#00C176]/[0.09] to-[#050505]'
                    : 'border-white/10 bg-white/[0.04] hover:border-white/22'
                }`}
                style={{ transitionDelay: `${i * 120}ms` }}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] ${
                    pkg.featured ? 'border border-white/16 bg-white/[0.10] text-white/82' : 'border border-white/10 bg-white/[0.05] text-white/52'
                  }`}>
                    <Icon className={`h-3.5 w-3.5 ${pkg.featured ? 'text-[#00C176]' : 'text-white/40'}`} />
                    {pkg.eyebrow}
                  </div>
                  {pkg.featured && (
                    <div className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#C8A96B] to-amber-500 px-3 py-1 text-xs font-bold text-white" style={{ boxShadow: '0 0 24px rgba(200,169,107,0.35)' }}>
                      <Star className="h-3.5 w-3.5 fill-current" />
                      {isArabic ? 'LexAI مُضمّن' : 'LexAI included'}
                    </div>
                  )}
                </div>

                <h3 className="mt-5 text-2xl font-extrabold text-white md:text-3xl">{pkg.name}</h3>
                <p className="mt-2 text-sm leading-7 text-white/55">{pkg.tagline}</p>

                <div className="mt-6 flex flex-wrap items-end gap-3">
                  <span className="text-5xl font-extrabold tracking-[-0.04em] text-[#00C176] cin-stat-num">
                    {pkg.id==='comprehensive'&&!clock?'…':formatIlsAmount(pkg.pricing.ilsPrice)}
                  </span>
                  <span className="pb-1 text-sm font-semibold text-white/45">
                    {isArabic ? 'شامل ضريبة القيمة المضافة' : 'VAT included'}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-white/48">
                  {isArabic ? `التعليم مدى الحياة · تجديد شهري ${renewalPrice}` : `Lifetime learning · monthly renewal ${renewalPrice}`}
                </p>

                {pkg.id==='comprehensive'&&<ComprehensiveOffer/>}
                <ul className="mt-6 space-y-3">
                  {pkg.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5 text-sm text-white/72">
                      <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#00C176]" style={{ filter: 'drop-shadow(0 0 6px rgba(0,193,118,0.5))' }} />
                      {feat}
                    </li>
                  ))}
                </ul>

                <div className="mt-7 rounded-2xl border border-white/10 bg-black/30 p-4">
                  <div className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/48">
                    <Clock3 className="h-3.5 w-3.5 text-[#C8A96B]" />
                    {isArabic ? 'خيارات التجديد' : 'Renewal options'}
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {offers.map((offer) => {
                      const saving = offer.originalIls - offer.discountedIls;
                      return (
                        <div key={offer.id} className="rounded-xl border border-white/08 bg-white/[0.04] p-3 transition-colors hover:border-[#00C176]/30">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-white/80">
                              {isArabic ? `${offer.months} شهور` : `${offer.months} months`}
                            </p>
                            <span className="rounded-full bg-amber-500/[0.16] px-2 py-0.5 text-[10px] font-semibold text-amber-400">
                              {isArabic ? `وفر ${formatIlsAmount(saving)}` : `Save ${formatIlsAmount(saving)}`}
                            </span>
                          </div>
                          <div className="mt-2 flex items-end gap-1.5">
                            <span className="text-lg font-extrabold text-[#00C176]">{formatIlsAmount(offer.discountedIls)}</span>
                            <span className="mb-0.5 text-xs text-white/30 line-through">{formatIlsAmount(offer.originalIls)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                  <Link href={`/${isArabic ? 'ar' : 'en'}${pkg.href}`} className={`flex-1 inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold ${
                      pkg.featured ? 'cin-btn-green text-white' : 'cin-btn-white'
                    }`}>
                      {pkg.cta}
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  <Link href={`/${isArabic ? 'ar' : 'en'}/contact`} className="cin-btn-ghost flex-1 inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-white">
                      {isArabic ? 'اسأل عن الأنسب' : 'Ask us first'}
                    </Link>
                </div>
              </article>
            );
          })}
          {liveState?.visible && <article data-reveal className="rounded-3xl border border-[#C8A96B]/30 bg-gradient-to-br from-[#C8A96B]/10 to-[#050505] p-7 md:col-span-2 md:p-9">
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="max-w-2xl"><p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C8A96B]">{isArabic ? 'بكج مستقل قائم على فوج' : 'Standalone cohort program'}</p><h3 className="mt-3 text-3xl font-extrabold text-white">{isArabic ? liveState.nameAr : liveState.nameEn}</h3><p className="mt-3 text-sm leading-7 text-white/60">{liveState.cohortStatus === 'completed' ? (isArabic ? 'الفوج مكتمل؛ يتاح وصول دائم إلى التسجيلات المنشورة من دون وعد بلقاءات مستقبلية.' : 'The cohort is completed; published recordings remain available without a promise of future sessions.') : liveState.cohortStatus === 'in_progress' ? (isArabic ? 'الفوج قائم ويشمل التسجيلات السابقة المنشورة واللقاءات القادمة وما تبقى من البث المباشر.' : 'The cohort is in progress and includes prior published recordings, upcoming sessions, and remaining live sessions.') : (isArabic ? 'أربع جلسات مباشرة أسبوعياً لمدة ثلاثة أشهر؛ يُعلن موعد البداية والجدول عند اعتمادهما.' : 'Four live sessions weekly for three months; the start date and schedule will be announced once approved.')}</p></div>
              <div className="text-start md:text-end"><p className="text-4xl font-extrabold text-[#00C176]">{formatIlsAmount(liveState.price / 100)}</p><p className="mt-1 text-xs text-white/45">{isArabic ? 'دفعة واحدة تشمل ضريبة القيمة المضافة' : 'One payment, VAT inclusive'}</p></div>
            </div>
            <div className="mt-6"><Link href={`/${isArabic ? 'ar' : 'en'}/packages/live-package`} className="cin-btn-ghost inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-white">{liveState.purchasable ? (isArabic ? 'اشترك الآن' : 'View Live Package') : (isArabic ? 'التسجيل مغلق حالياً' : 'Registration closed')}<ArrowUpRight className="h-4 w-4" /></Link></div>
          </article>}
        </div>

        <div data-reveal className="mx-auto mt-10 max-w-5xl rounded-3xl border border-white/08 bg-white/[0.025] p-6 md:p-8">
          <div className="grid gap-6 md:grid-cols-3">
            {(isArabic
              ? [
                  { step: '01', title: 'الوصول بعد الموافقة والتفعيل', body: 'أكمل طلبك وتأكيد الدفع، ثم استخدم مفتاح الباقة المعتمد لتفعيل وصولك إلى المحتوى التعليمي مدى الحياة.' },
                  { step: '02', title: 'الخدمات حسب باقتك', body: 'التوصيات والدعم وLexAI تعمل حسب الباقة التي اخترتها.' },
                  { step: '03', title: 'تجديد عند الحاجة',   body: 'التجديد للخدمات الزمنية فقط — المحتوى التعليمي لا يتجدد.' },
                ]
              : [
                  { step: '01', title: 'Access after approval and activation', body: 'Complete your order and payment confirmation, then redeem your approved package key to access your learning content for life.' },
                  { step: '02', title: 'Services match your plan',  body: 'Signals, support, and LexAI work according to your chosen package.' },
                  { step: '03', title: 'Renew only when needed',    body: 'Renewal applies only to timed services — learning content is permanent.' },
                ]
            ).map((item) => (
              <div key={item.step}>
                <p className="text-xs font-bold tracking-[0.24em] text-[#00C176]">{item.step}</p>
                <h3 className="mt-2 text-sm font-bold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-white/45">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── 12. Compact content bridge ─────────────────────────────────────────────
function ExploreMoreSection() {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const ref = useRef<HTMLElement | null>(null);
  useScrollReveal(ref);
  const { data: articles, isLoading } = trpc.articles.list.useQuery(undefined, {
    staleTime: PUBLIC_CATALOG_STALE_MS,
  });

  const latestArticles = articles
    ?.filter((article) => isArticleAvailableInLanguage(article, isArabic ? 'ar' : 'en'))
    .slice(0, 2) ?? [];
  const giftItems = isArabic
    ? ['مقالات تعليم التداول', 'دروس فيديو مجانية', 'الوصول للفعاليات المباشرة']
    : ['Trading education articles', 'Free video lessons', 'Live event access'];

  return (
    <section ref={ref} className="relative overflow-hidden bg-[#050505] py-16 md:py-20" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="cin-orb cin-orb-green" style={{ width: 380, height: 380, top: '10%', left: '-12%', opacity: 0.34 }} />
      <div className="cin-orb cin-orb-gold" style={{ width: 300, height: 300, bottom: '-12%', right: '-8%', animationDelay: '2.2s', opacity: 0.26 }} />

      <div className="container mx-auto px-4 md:px-8">
        <div data-reveal className="mx-auto mb-8 max-w-3xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#00C176]">
            {isArabic ? 'استكشف أكثر' : 'Explore more'}
          </p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.03em] text-white md:text-4xl">
            {isArabic ? 'الهدايا والمقالات موجودة هنا أيضاً' : 'Gifts and articles are here too'}
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-white/58 md:text-base">
            {isArabic
              ? 'استكشف موارد عملية لتنظيم روتينك في التداول، ومقالات تعليمية تساعدك على فهم الأسواق.'
              : 'Explore practical resources for your trading routine and educational articles that help you understand the markets.'}
          </p>
        </div>

        <div className="mx-auto grid max-w-5xl gap-4 lg:grid-cols-2">
          <article
            data-reveal
            className="rounded-[2rem] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-sm transition-all duration-300 hover:border-[#00C176]/30 hover:bg-[#00C176]/[0.05] md:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-[#00C176]/20 bg-[#00C176]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#00C176]">
                  <Gift className="h-3.5 w-3.5" />
                  {isArabic ? 'الهدايا' : 'Gifts'}
                </div>
                <h3 className="mt-4 text-2xl font-extrabold tracking-[-0.03em] text-white">
                  {isArabic ? 'موارد عملية تبقى قريبة من يدك' : 'Practical resources kept within reach'}
                </h3>
                <p className="mt-3 max-w-xl text-sm leading-7 text-white/62">
                  {isArabic
                    ? 'اكتشف موارد تساعدك على تنظيم تداولك، والاستعداد قبل كل صفقة، ومراجعة تقدمك.'
                    : 'Find resources that help you organize your trading, prepare before each trade, and review your progress.'}
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              {giftItems.map((item) => (
                <span key={item} className="rounded-full border border-white/10 bg-black/24 px-3 py-1.5 text-xs font-semibold text-white/68">
                  {item}
                </span>
              ))}
            </div>

            <div className="mt-6">
              <Link href={`/${isArabic ? 'ar' : 'en'}/gifts`} className="cin-btn-ghost inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white">
                  {isArabic ? 'افتح صفحة الهدايا' : 'Open Gifts page'}
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
            </div>
          </article>

          <article
            data-reveal
            className="rounded-[2rem] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-sm transition-all duration-300 hover:border-[#C8A96B]/30 hover:bg-white/[0.05] md:p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-[#C8A96B]/18 bg-[#C8A96B]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C8A96B]">
                  <Newspaper className="h-3.5 w-3.5" />
                  {isArabic ? 'المقالات' : 'Articles'}
                </div>
                <h3 className="mt-4 text-2xl font-extrabold tracking-[-0.03em] text-white">
                  {isArabic ? 'أحدث المقالات التعليمية' : 'Latest educational articles'}
                </h3>
                <p className="mt-3 max-w-xl text-sm leading-7 text-white/62">
                  {isArabic
                    ? 'اقرأ أحدث مقالاتنا حول التداول وإدارة المخاطر والوعي بالأسواق.'
                    : 'Read our latest articles on trading, risk management and market awareness.'}
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              {isLoading ? (
                [1, 2].map((item) => (
                  <div key={item} className="h-14 animate-pulse rounded-2xl border border-white/8 bg-white/[0.04]" />
                ))
              ) : latestArticles.length > 0 ? (
                latestArticles.map((article) => {
                  const title = isArabic ? article.titleAr : article.titleEn;
                  const subject = isArabic ? article.subjectAr : article.subjectEn;
                  return (
                    <Link key={article.slug} href={localizePublicHref(`/articles/${article.slug}`, language)} className="flex items-center justify-between gap-3 rounded-2xl border border-white/8 bg-black/22 px-4 py-3 text-sm transition-all duration-200 hover:border-[#C8A96B]/30 hover:bg-white/[0.04]">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{title}</p>
                          <p className="mt-1 text-xs text-white/45">{subject}</p>
                        </div>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-[#C8A96B]" />
                      </Link>
                  );
                })
              ) : (
                <div className="rounded-2xl border border-white/8 bg-black/22 px-4 py-4 text-sm text-white/55">
                  {isArabic ? 'استكشف مكتبة المقالات التعليمية.' : 'The full articles page remains ready for a deeper browse.'}
                </div>
              )}
            </div>

            <div className="mt-6">
              <Link href={`/${isArabic ? 'ar' : 'en'}/articles`} className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-5 py-3 text-sm font-semibold text-white transition hover:border-[#C8A96B]/30 hover:text-[#C8A96B]">
                  {isArabic ? 'عرض جميع المقالات' : 'View all articles'}
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

// ─── 13. FAQ accordion (NEW) ──────────────────────────────────────────────────
function FAQSection() {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const ref = useRef<HTMLElement | null>(null);
  useScrollReveal(ref);

  const faqs = isArabic
    ? [
        { q: 'هل أحتاج خبرة سابقة في التداول؟', a: 'لا. الباقات مصممة من الصفر — نبدأ معك من الأساسيات وننتقل تدريجياً إلى التحليل المتقدم والتنفيذ الحقيقي.' },
        { q: 'ما الفرق بين الأساسية والشاملة؟',  a: 'الأساسية تعطيك المنهج الكامل والتوصيات والدعم. الشاملة تضيف LexAI — طبقة التحليل الذكية التي تساعدك على فهم السوق بشكل أعمق.' },
        { q: 'هل المحتوى التعليمي ينتهي؟',        a: 'لا. المحتوى التعليمي يبقى معك مدى الحياة. التجديد يطبق فقط على الخدمات الزمنية كالتوصيات وLexAI.' },
        { q: 'ما طرق الدفع المتاحة؟',             a: 'يمكنك الدفع عبر الحوالة البنكية. ويتوفر التقسيط أيضاً عبر بطاقة إيزي لايف؛ تواصل مع فريقنا لمعرفة التفاصيل وآلية الدفع. الأسعار المعلنة تشمل ضريبة القيمة المضافة بنسبة 16٪.' },
        { q: 'كم مدة الوصول للتوصيات؟',          a: 'الوصول الأولي شهر، ويمكنك التجديد لأشهر إضافية بأسعار مخفضة (3 أو 6 شهور).' },
        { q: 'هل يوجد دعم مباشر؟',                 a: `للاستفسار قبل الاشتراك، تواصل مع فريقنا عبر صفحة تواصل معنا. أما متابعة الطلاب المشتركين فتكون عبر دعم الموقع، من الأحد إلى الخميس، من الساعة ٣ إلى ٧ مساءً ${ACADEMY_TIME_LABEL_AR}. نتابع الرسائل الواردة خارج الدوام خلال ساعات العمل.` },
      ]
    : [
        { q: 'Do I need prior trading experience?', a: 'No. Packages are designed from scratch — we start with fundamentals and move gradually into advanced analysis and real execution.' },
        { q: 'What is the difference between Basic and Comprehensive?', a: 'Basic gives you the full curriculum, signals, and support. Comprehensive adds LexAI — the intelligent analysis layer that helps you understand the market more deeply.' },
        { q: 'Does the learning content expire?', a: 'No. Learning content stays with you for life. Renewal applies only to timed services like signals and LexAI.' },
        { q: 'What payment methods are available?', a: 'You can pay by bank transfer. Installment payments are also available with the Easy Life card; contact our team for details and arrangements. Published prices include 16% VAT.' },
        { q: 'How long is signal access?', a: 'Initial access is one month, with discounted renewal options for 3 or 6 months.' },
        { q: 'Is there live support?', a: `For questions before joining, contact our team through the Contact page. Enrolled students receive follow-up through website support, Sunday–Thursday, 3–7 pm ${ACADEMY_TIME_LABEL_EN}. Messages received outside these hours are followed up during working hours.` },
      ];

  return (
    <section id="faq" ref={ref} className="relative overflow-hidden bg-[#050505] py-20 md:py-28" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="cin-orb cin-orb-green" style={{ width: 480, height: 480, top: '10%', right: '-12%' }} />
      <div className="container mx-auto px-4 md:px-8">
        <div data-reveal className="mb-12 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#00C176]">{isArabic ? 'الأسئلة الشائعة' : 'Frequently asked'}</p>
          <h2 className="mt-3 text-4xl font-extrabold tracking-[-0.03em] text-white md:text-5xl">{isArabic ? 'كل ما تحتاج معرفته' : 'Everything you need to know'}</h2>
        </div>

        <div className="mx-auto max-w-3xl space-y-3">
          {faqs.map((faq, i) => (
            <details
              key={i}
              data-reveal
              className="cin-faq-item group rounded-2xl border border-white/10 bg-white/[0.025] px-5 py-4 md:px-6 md:py-5"
              style={{ transitionDelay: `${i * 60}ms` }}
            >
              <summary className="flex items-center justify-between gap-4">
                <span className="text-base font-semibold text-white md:text-lg">{faq.q}</span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-white/70 transition-colors group-open:border-[#00C176]/40 group-open:bg-[#00C176]/10 group-open:text-[#00C176]">
                  <ChevronDown className="cin-faq-chev h-4 w-4" />
                </span>
              </summary>
              <div className="cin-faq-body">
                <p className="mt-4 text-sm leading-7 text-white/60 md:text-base">{faq.a}</p>
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── 14. Final CTA ────────────────────────────────────────────────────────────
function CTASection({ onScrollTo }: { onScrollTo: (id: string) => void }) {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';
  const ref = useRef<HTMLElement | null>(null);
  useScrollReveal(ref);

  return (
    <section ref={ref} className="relative overflow-hidden py-28 md:py-44" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="absolute inset-0">
        <img src={IMG.cta} alt="" width={1536} height={1024} loading="lazy" decoding="async" className="h-full w-full object-cover object-center" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050505]/85 via-[#050505]/68 to-[#050505]/95" />
      </div>
      <div className="cin-orb cin-orb-green" style={{ width: 700, height: 700, top: '20%', left: '50%', transform: 'translateX(-50%)', opacity: 0.45 }} />
      <ParticleField count={20} />

      <div className="relative z-10 container mx-auto px-4 text-center md:px-8">
        <div data-reveal>
          <h2 className="text-5xl font-extrabold tracking-[-0.03em] text-white md:text-6xl lg:text-7xl" style={{ textShadow: '0 0 60px rgba(0,193,118,0.30)' }}>
            {isArabic ? 'تداول بثقة.' : 'Trade with Confidence.'}
          </h2>
          <p className="mx-auto mt-6 max-w-xl text-lg text-white/58">
            {isArabic ? 'الفرصة أمامك. المنهج جاهز. الفريق موجود. القرار في يدك.' : 'The opportunity is here. The curriculum is ready. The team is present. The decision is yours.'}
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <button type="button" onClick={() => onScrollTo('packages')} className="cin-btn-green inline-flex items-center gap-2 rounded-full px-8 py-4 text-base font-semibold text-white">
              {isArabic ? 'ابدأ الآن' : 'Start now'}<ArrowUpRight className="h-5 w-5" />
            </button>
            <Link href={`/${isArabic ? 'ar' : 'en'}/contact`} className="cin-btn-ghost inline-flex items-center gap-2 rounded-full px-8 py-4 text-base font-semibold text-white">
                {isArabic ? 'تواصل معنا' : 'Contact us'}
              </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── Footer ───────────────────────────────────────────────────────────────────
function CinematicFooter() {
  const { language, isRTL } = useLanguage();
  const isArabic = language === 'ar';

  return (
    <footer className="border-t border-white/06 bg-[#050505] py-14" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="container mx-auto px-4 md:px-8">
        <div className="flex flex-col gap-10 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <img src={BRAND_LOGO_SRC} width={552} height={203} alt={APP_TITLE} className="cin-logo-img cin-logo-footer" />
            <p className="mt-3 max-w-xs text-sm text-white/70">
              {isArabic ? 'أكاديمية تعليم تداول عربية.' : 'Arabic-first trading education academy.'}
            </p>
            <CompanyStatement className="mt-3 max-w-sm text-sm leading-7 text-white/75" />
            <p className="mt-2 max-w-sm text-xs leading-6 text-white/60">{COMPANY_PUBLIC_INFO[language].office}</p>
            <EasyLifeNotice variant="footer" className="mt-4 max-w-sm" />
          </div>

          <div className="grid grid-cols-2 gap-8 text-sm text-white/70 sm:grid-cols-3">
            {[
              { heading: isArabic ? 'الأكاديمية' : 'Academy', links: [
                { label: isArabic ? 'الرئيسية'        : 'Home',          href: '/'                       },
                { label: isArabic ? 'الباقة الأساسية' : 'Basic',         href: '/packages/basic'         },
                { label: isArabic ? 'الباقة الشاملة'  : 'Comprehensive', href: '/packages/comprehensive' },
              ] },
              { heading: isArabic ? 'المحتوى' : 'Content', links: [
                { label: isArabic ? 'محتوى مجاني' : 'Free content', href: '/free-content' },
                { label: isArabic ? 'المقالات'    : 'Articles',      href: '/articles'     },
                { label: isArabic ? 'الأحداث'     : 'Events',        href: '/events'       },
              ] },
              { heading: isArabic ? 'الدعم' : 'Support', links: [
                { label: isArabic ? 'سياسة الخصوصية' : 'Privacy policy', href: '/privacy' },
                { label: isArabic ? 'تواصل معنا'      : 'Contact', href: '/contact' },
                { label: isArabic ? 'الأسئلة الشائعة' : 'FAQ',     href: '/faq'     },
                { label: isArabic ? 'تسجيل الدخول'    : 'Login',   href: '/login'   },
              ] },
            ].map((col) => (
              <div key={col.heading} className="flex flex-col gap-3">
                <p className="text-xs font-semibold uppercase tracking-widest text-white/65">{col.heading}</p>
                {col.links.map((link) => (
                  <Link key={link.href} href={localizePublicHref(link.href, language)} className="transition-colors hover:text-white">{link.label}</Link>
                ))}
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-white/65">{isArabic ? 'تابعنا' : 'Follow us'}</p>
            <div className="flex gap-3">
              {[
                { icon: Instagram, href: 'https://www.instagram.com/xflex.academy?igsh=NG9jZng1emlxM3I3', label: 'Instagram' },
                { icon: Facebook,  href: 'https://www.facebook.com/share/1Aj9HNNwsv/?mibextid=wwXIfr',    label: 'Facebook'  },
                { icon: Phone,     href: 'https://wa.me/972597596030',                                      label: 'WhatsApp'  },
              ].map(({ icon: Icon, href, label }) => (
                <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={label}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 text-white/70 transition-all hover:border-[#00C176]/40 hover:text-[#00C176]"
                  style={{ transition: 'all 240ms var(--cin-ease)' }}>
                  <Icon className="h-4 w-4" />
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-white/05 pt-6 text-xs text-white/65 sm:flex-row sm:items-center sm:justify-between">
          <CookiePreferences language={isArabic ? "ar" : "en"} />
            <p>© {new Date().getFullYear()} {APP_TITLE}. {isArabic ? 'جميع الحقوق محفوظة.' : 'All rights reserved.'}</p>
          <p>{isArabic ? 'جميع الأسعار بالشيكل وتشمل ضريبة القيمة المضافة 16٪.' : 'All prices in ILS and include 16% VAT.'}</p>
        </div>
      </div>
    </footer>
  );
}

// ─── Page root ────────────────────────────────────────────────────────────────
export default function CinematicHomePage() {
  const showAnnouncement = useEasyLifeAnnouncement();
  const reduced = usePrefersReducedMotion();
  const [paused, setPaused] = useState(false);
  const motionDisabled = reduced || paused;
  useEffect(() => {
    const scrollToAnchor = () => {
      const id = window.location.hash.slice(1);
      const element = document.getElementById(id);
      if (!element) return;
      const headerHeight = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cin-home-header-height')) || 80;
      window.scrollTo({ top: element.getBoundingClientRect().top + window.scrollY - headerHeight - 8, behavior: 'instant' });
    };
    const frame = requestAnimationFrame(scrollToAnchor);
    window.addEventListener('hashchange', scrollToAnchor);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('hashchange', scrollToAnchor);
    };
  }, []);
  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    // The expanded mobile menu overlays the page; exclude it from anchor offsets.
    const headerHeight = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cin-home-header-height'))
      || (window.innerWidth >= 768 ? 80 : 64);
    const headerOffset = headerHeight + 8;
    const top = el.getBoundingClientRect().top + window.scrollY - headerOffset;
    window.scrollTo({ top, behavior: motionDisabled ? 'auto' : 'smooth' });
  };

  return (
    <HomeMotionContext.Provider value={{ disabled: motionDisabled, paused, reduced, toggle: () => setPaused(value => !value) }}>
    <div className={`cin-home min-h-screen overflow-x-clip bg-[#050505] text-white ${motionDisabled ? 'cin-motion-disabled' : ''}`}>
      <CinematicStyles />
      <ScrollProgress />
      <CinematicNav onScrollTo={scrollTo} />
      <OfferCountdownProvider>
      <main className="overflow-x-clip">
        <div className="flex flex-col" style={{ minHeight: 'calc(100svh - var(--cin-home-header-height, 80px))' }}>
          <DecemberAnnouncement />
          {showAnnouncement && <EasyLifeNotice variant="banner" />}
          <HeroSection onScrollTo={scrollTo} showCompanyIntro={showAnnouncement} />
        </div>
        <TrustBadgesRow />
        <TrustBar />
        <FeaturedLivePackageSection />
        <StickyStorySection />
        <DashboardSection />
        <LexAISection onScrollTo={scrollTo} />
        <MentorSection />
        <MobileSection />
        <CommunitySection />
        <ResultsSection />
        <TestimonialProofSection />
        <PackagesSection />
        <ExploreMoreSection />
        <FAQSection />
        <CTASection onScrollTo={scrollTo} />
      </main>
      </OfferCountdownProvider>
      <CinematicFooter />
    </div>
    </HomeMotionContext.Provider>
  );
}
