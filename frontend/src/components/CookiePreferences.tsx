import { useRef, useState } from "react";
import { chooseAnalytics, useAnalyticsConsent } from "@/lib/analytics";
import type { SeoLanguage } from "@shared/seo";

const button = "min-h-11 rounded-full border border-white/40 px-4 py-2 text-sm font-semibold hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300";

export function CookiePreferences({ language, banner = false }: { language: SeoLanguage; banner?: boolean }) {
  const ar = language === "ar";
  const choice = useAnalyticsConsent();
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const label = ar ? "تفضيلات ملفات الارتباط" : "Cookie preferences";
  const description = ar
    ? "نستخدم التخزين الضروري لتشغيل الموقع. بإذنك، نستخدم Google Analytics لفهم زيارات الصفحات والتسجيل والاستفسارات."
    : "We use essential storage to run the site. With your permission, Google Analytics helps us measure visits, registrations and enquiries.";
  const save = (allow: boolean) => {
    setError(!chooseAnalytics(allow));
    dialog.current?.close();
  };
  const manage = (
    <button type="button" aria-haspopup="dialog" className="min-h-11 px-1 text-sm text-emerald-300 underline underline-offset-4 focus-visible:outline-2"
      onClick={() => {
        setChecked(choice === true);
        dialog.current?.showModal();
      }}>
      {banner ? (ar ? "إدارة التفضيلات" : "Manage preferences") : label}
    </button>
  );
  if (banner && choice !== null && !error) return null;

  return (
    <div dir={ar ? "rtl" : "ltr"} className={banner ? "border-b border-white/15 bg-[#081712] px-4 py-3 text-white" : ""}>
      {banner ? (
        <section aria-label={label} className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-1">
          <p className="basis-full text-sm leading-6 lg:flex-1">
            {description} <a className="text-emerald-300 underline" href={'/' + language + '/privacy'}>{ar ? "الخصوصية" : "Privacy"}</a>
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <button type="button" className={button} onClick={() => save(true)}>{ar ? "قبول" : "Accept"}</button>
            <button type="button" className={button} onClick={() => save(false)}>{ar ? "رفض" : "Reject"}</button>
            {manage}
          </div>
        </section>
      ) : manage}
      {error && <p role="alert">{ar ? "تعذّر حفظ التفضيلات في هذا المتصفح." : "This browser could not save your preferences."}</p>}
      <dialog ref={dialog} aria-label={label} className="fixed m-auto max-h-[85dvh] w-[min(92vw,28rem)] overflow-auto rounded-3xl border border-white/20 bg-[#081712] p-6 text-white backdrop:bg-black/70">
        <h2 className="text-xl font-bold">{label}</h2>
        <p className="my-4 text-sm leading-6">{description}</p>
        <label className="flex min-h-12 cursor-pointer items-center gap-3">
          <input className="size-5 accent-emerald-500" type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />
          {ar ? "السماح بملفات التحليلات" : "Allow analytics cookies"}
        </label>
        <p className="mb-5 text-sm text-white/80">{ar ? "التخزين الضروري مفعّل دائماً. تتبع الإعلانات معطّل." : "Essential storage is always on. Advertising tracking is off."}</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={button} onClick={() => save(checked)}>{ar ? "حفظ التفضيلات" : "Save preferences"}</button>
          <button type="button" className={button} onClick={() => dialog.current?.close()}>{ar ? "إلغاء" : "Cancel"}</button>
        </div>
      </dialog>
    </div>
  );
}
