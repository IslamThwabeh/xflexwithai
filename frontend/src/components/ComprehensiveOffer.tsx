import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Gift, Clock3, CheckCircle2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { commercialQuote } from "@shared/comprehensiveOffer";
import { formatAcademyDateTime } from "@shared/academyLocale";

function useClockQuery() {
  return trpc.packages.offerClock.useQuery(undefined, {
    staleTime: 15000,
    refetchOnWindowFocus: "always",
    retry: 1,
  });
}

export function useOfferClock() {
  return useClockQuery().data;
}

const Countdown = createContext<number | null | undefined>(undefined);

// Share a single timer and one midnight refresh between the two homepage placements.
export function OfferCountdownProvider({ children }: { children: ReactNode }) {
  const { data: clock, dataUpdatedAt } = useClockQuery(),
    utils = trpc.useUtils();
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    if (!clock?.december) return;
    // A navigation may reuse the last response. Subtract its age so the timer
    // keeps counting down when the visitor opens the details page.
    const age = Math.max(0, Date.now() - dataUpdatedAt);
    const end =
      performance.now() + Date.parse(clock.offerEnd) - Date.parse(clock.now) - age;
    const refresh = () => {
      if (!document.hidden) void utils.packages.offerClock.invalidate();
    };
    document.addEventListener("visibilitychange", refresh);
    let timer: number;
    const tick = () => {
      const left = Math.max(0, Math.ceil((end - performance.now()) / 1000));
      setSeconds(left);
      if (left) timer = window.setTimeout(tick, 1000);
      else {
        void utils.packages.offerClock.invalidate();
        void utils.packages.bySlug.invalidate();
        void utils.packages.list.invalidate();
        void utils.upgrade.checkEligibility.invalidate();
      }
    };
    tick();
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [clock?.now, dataUpdatedAt]);
  return <Countdown.Provider value={seconds}>{children}</Countdown.Provider>;
}

export function useOfferSeconds() {
  return useContext(Countdown);
}

export function countdownUnits(seconds: number, ar: boolean) {
  const labels = ar
    ? ["يوم", "ساعة", "دقيقة", "ثانية"]
    : ["Days", "Hours", "Min", "Sec"];
  return [
    Math.floor(seconds / 86400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ].map((n, i) => ({ label: labels[i], value: String(n).padStart(2, "0") }));
}

type OfferProps = { upgrade?: boolean; compact?: boolean };

export function ComprehensiveOffer(props: OfferProps) {
  const inherited = useOfferSeconds();
  return inherited === undefined ? (
    <OfferCountdownProvider>
      <OfferContent {...props} />
    </OfferCountdownProvider>
  ) : (
    <OfferContent {...props} />
  );
}

function OfferContent({ upgrade = false, compact = false }: OfferProps) {
  const { language } = useLanguage(),
    ar = language === "ar";
  const clock = useOfferClock(),
    seconds = useOfferSeconds();
  if (!clock) return null;
  const q = commercialQuote(upgrade, clock.now),
    promo = q.december && seconds !== 0;
  const Icon = promo ? Gift : CheckCircle2;
  return (
    <section
      dir={ar ? "rtl" : "ltr"}
      className="my-4 min-w-0 rounded-2xl border border-emerald-300/50 bg-emerald-50 p-4 text-start text-sm leading-6 text-emerald-950"
    >
      <h3 className="flex items-center gap-2 font-bold">
        <Icon className="size-5 shrink-0 text-emerald-700" />
        {promo
          ? ar
            ? "هدية ديسمبر · أداة الناسخ"
            : "December gift · Trade Copier"
          : ar
            ? "أداة الناسخ ضمن الشاملة"
            : "Trade Copier included"}
      </h3>
      {promo && (
        <>
          <p className="mt-1">
            {ar
              ? `وفّر 800 شيكل. يرتفع سعر ${upgrade ? "الترقية" : "الشاملة"} إلى ${q.newPrice / 100} شيكل في 1 يناير 2027.`
              : `Save ₪800. The ${upgrade ? "upgrade" : "package"} price rises to ₪${q.newPrice / 100} on 1 January 2027.`}
          </p>
          {!compact && seconds != null && (
            <div
              role="timer"
              aria-live="off"
              className="my-3 grid grid-cols-4 gap-1.5 text-center"
            >
              {countdownUnits(seconds, ar).map(({ label, value }) => (
                <div
                  key={label}
                  className="rounded-lg bg-emerald-950 py-2 text-white"
                >
                  <strong className="block text-xl tabular-nums" dir="ltr">
                    {value}
                  </strong>
                  <span className="text-xs text-emerald-100">{label}</span>
                </div>
              ))}
            </div>
          )}
          <p className="flex gap-1 text-xs leading-5">
            <Clock3 className="mt-1 size-3 shrink-0" />
            {ar
              ? `لتثبيت السعر حوّل ${q.minimum / 100} شيكل على الأقل حتى نهاية 31 ديسمبر وأكمل الدفع حتى نهاية 31 يناير 2027 بتوقيت فلسطين. العبرة بتاريخ التحويل.`
              : `Transfer at least ₪${q.minimum / 100} by 31 December and settle by 31 January 2027, Palestine time. The bank transfer date determines eligibility.`}
          </p>
        </>
      )}
      <p className="mt-2 border-t border-emerald-200 pt-2 text-xs leading-5">
        {ar
          ? "الناسخ لمدة سنة من الربط الخارجي، يتجدد تلقائياً دون رسوم اشتراك إضافية. تطبّق نسبة من الأرباح وفق الاتفاقية. التداول ينطوي على مخاطر ولا يضمن الربح."
          : "One year from external linking, renewing automatically without an additional subscription fee. Profit sharing applies under the agreement. Trading carries risk and profits are not guaranteed."}
      </p>
    </section>
  );
}

export function MyCopier() {
  const { language } = useLanguage(),
    ar = language === "ar";
  const { data } = trpc.tradeCopier.mine.useQuery();
  if (!data) return null;
  return (
    <div className="my-4 rounded-xl bg-emerald-50 p-4 text-emerald-950">
      <b>{ar ? "أداة الناسخ" : "Trade Copier"}</b>
      <p>
        {data.status === "active"
          ? ar
            ? "فعّال"
            : "Active"
          : data.status === "suspended"
            ? ar
              ? "معلّق، تواصل مع الدعم"
              : "Suspended. Contact support."
            : ar
              ? "بانتظار ربط حساب التداول من فريق الدعم"
              : "Awaiting external account linking by support"}
      </p>
      {data.endsAt && (
        <p>
          {ar ? "نهاية الفترة الحالية" : "Current term ends"} ·{" "}
          {formatAcademyDateTime(data.endsAt, language)}
        </p>
      )}
      <p>
        {data.renew
          ? ar
            ? "تجديد سنوي تلقائي دون رسوم اشتراك إضافية، مستقل عن تجديد الباقة."
            : "Automatic annual renewal without extra subscription fees, independent of package renewal."
          : ar
            ? "التجديد التلقائي متوقف"
            : "Automatic renewal disabled"}
      </p>
    </div>
  );
}
