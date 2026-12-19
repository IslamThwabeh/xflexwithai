import { PackageGuide } from "@/components/public/PackageGuide";
import { ComprehensiveOffer } from '@/components/ComprehensiveOffer';
import { localizePublicHref } from '@/lib/publicLocaleHref';
import { useEffect, useRef } from 'react';
import { useParams, Link } from 'wouter';
import { CheckCircle, ChevronRight, ArrowLeft, X, Star, BookOpen, ShoppingCart, MessageSquareQuote, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import CinematicPublicLayout from '@/components/public/CinematicPublicLayout';
import EasyLifeNotice from '@/components/public/EasyLifeNotice';
import { useLanguage } from '@/contexts/LanguageContext';
import { formatIlsAmount, getPackageDisplayPricing } from '@/lib/packagePricing';
import { PUBLIC_CATALOG_STALE_MS, PUBLIC_OFFER_STATE_STALE_MS } from '@/lib/queryCaching';
import { trpc } from '@/lib/trpc';
import { useAnalyticsConsent, trackPackageView } from '@/lib/analytics';
import UpgradeCallout from '@/components/UpgradeCallout';
import { useAuth } from '@/_core/hooks/useAuth';

export default function PackageDetails() {
  const { slug } = useParams<{ slug: string }>();
  const { t, language, isRTL } = useLanguage();
  const { user } = useAuth();
  const { data: upgradeEligibility } = trpc.upgrade.checkEligibility.useQuery(undefined, {
    enabled: !!user && slug === 'comprehensive', retry: false,
  });

  const { data: pkg, isLoading, error } = trpc.packages.bySlug.useQuery(
    { slug: slug || '' },
    { enabled: !!slug, staleTime: PUBLIC_CATALOG_STALE_MS }
  );

  const { data: packageCourses } = trpc.packages.courses.useQuery(
    { packageId: pkg?.id || 0 },
    { enabled: !!pkg?.id, staleTime: PUBLIC_CATALOG_STALE_MS }
  );

  const { data: packageTestimonials } = trpc.testimonials.listWithContext.useQuery(
    { packageSlug: pkg?.slug, limit: 4 },
    { enabled: !!pkg?.slug, staleTime: PUBLIC_CATALOG_STALE_MS }
  );
  const { data: liveState } = trpc.packages.livePublicState.useQuery(undefined, {
    enabled: slug === 'live-package',
    staleTime: PUBLIC_OFFER_STATE_STALE_MS,
  });
  const analyticsAllowed = useAnalyticsConsent();
  const trackedPackageView = useRef("");
  const offerPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pkg?.slug !== 'comprehensive' || window.location.hash !== '#offer') return;
    const frame = requestAnimationFrame(() => {
      offerPanel.current?.focus({ preventScroll: true });
      offerPanel.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [pkg?.slug]);

  useEffect(() => {
    if (!analyticsAllowed || !pkg?.slug || !window.location.pathname.endsWith("/" + pkg.slug)) return;
    const trackingKey = `${language}:${pkg.slug}`;
    if (trackedPackageView.current === trackingKey) return;
    const pricing = getPackageDisplayPricing(pkg.slug, pkg.price, pkg.renewalPrice, pkg.currency);
    trackPackageView({
      slug: pkg.slug,
      name: language === "ar" ? pkg.nameAr : pkg.nameEn,
      valueIls: pricing.ilsPrice,
      language,
    });
    trackedPackageView.current = trackingKey;
  }, [analyticsAllowed, language, pkg]);

  if (isLoading) {
    return (
      <CinematicPublicLayout>
        <div key="pending" className="min-h-screen bg-[#050505] py-10 md:py-14" dir={isRTL ? 'rtl' : 'ltr'}>
          {/* Keep the footer below the fold without guessing the price or available services. */}
          <div className="container mx-auto max-w-5xl px-4">
            <div role="status" className="mb-8 flex min-h-56 items-center justify-center rounded-[28px] bg-white text-slate-700">
              {language === 'ar' ? 'جاري التحميل...' : 'Loading...'}
            </div>
            <div aria-hidden="true" className="grid gap-8 motion-safe:animate-pulse md:grid-cols-5">
              <div className="min-h-72 rounded-[28px] bg-white/10 md:col-span-3" />
              <div className="min-h-72 rounded-2xl bg-white/10 md:col-span-2" />
            </div>
          </div>
        </div>
      </CinematicPublicLayout>
    );
  }

  if (error || !pkg) {
    return (
      <CinematicPublicLayout>
        <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 bg-[#050505] px-4" dir={isRTL ? 'rtl' : 'ltr'}>
          <p className="text-white/58">{language === 'ar' ? 'الباقة غير موجودة' : 'Package not found'}</p>
          <Link href={localizePublicHref("/", language)}>
            <Button variant="outline" size="sm" className="border-white/12 bg-white/[0.04] text-white hover:bg-white/[0.08] hover:text-white">
              <ArrowLeft className="w-4 h-4 me-1" />
              {language === 'ar' ? 'الرئيسية' : 'Home'}
            </Button>
          </Link>
        </div>
      </CinematicPublicLayout>
    );
  }

  const isComprehensive = pkg.slug === 'comprehensive';
  const isLive = pkg.packageType === 'live';
  const displayPricing = getPackageDisplayPricing(pkg.slug, pkg.price, pkg.renewalPrice, pkg.currency);
  const priceFormatted = formatIlsAmount(displayPricing.ilsPrice);
  const renewalFormatted = displayPricing.ilsRenewal ? formatIlsAmount(displayPricing.ilsRenewal) : null;
  const vatIncludedLabel = language === 'ar' ? 'السعر يشمل ضريبة القيمة المضافة 16%' : 'Price includes 16% VAT';

  const features = isLive ? [
    { key: 'sessions', label: language === 'ar' ? 'لقاءان تعليميان ولقاءان للتداول والتحليل المباشر أسبوعياً لمدة ثلاثة أشهر؛ يُعلن الجدول عند اعتماده' : 'Two educational and two live trading/analysis sessions weekly for three months; the schedule will be announced once approved', included: liveState?.cohortStatus !== 'completed' },
    { key: 'recordings', label: language === 'ar' ? 'وصول دائم إلى التسجيلات المنشورة ما لم يُلغَ الوصول أو يُسترد المبلغ' : 'Permanent access to published recordings unless access is revoked or refunded', included: true },
  ] : [
    { key: 'courses', label: t('home.packages.courses'), included: true },
    { key: 'pdf', label: t('home.packages.pdf'), included: !!pkg.includesPdf },
    { key: 'introVideos', label: t('home.packages.introVideos'), included: true },
    { key: 'support', label: t('home.packages.support'), included: !!pkg.includesSupport },
    { key: 'recommendations', label: t('home.packages.recommendations'), included: !!pkg.includesRecommendations },
    { key: 'lexai', label: t('home.packages.lexai'), included: !!pkg.includesLexai },
  ].filter((feature) => feature.included);
  const visibleFeatures = features.filter((feature) => feature.included);

  return (
    <CinematicPublicLayout>
      <div className="bg-[#050505] py-10 md:py-14" dir={isRTL ? 'rtl' : 'ltr'}>
        <div className="container mx-auto max-w-5xl px-4">
          <div className="mb-8 rounded-[28px] border border-slate-200 bg-white px-6 py-6 shadow-[0_16px_40px_rgba(15,23,42,0.05)] md:px-8 md:py-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="mb-3 flex items-center gap-2 text-sm text-gray-600">
                  <Link href={localizePublicHref("/", language)}><span className="cursor-pointer hover:text-emerald-600">{t('home.footer.home')}</span></Link>
                  <ChevronRight className="h-3.5 w-3.5" />
                  <span className="text-gray-700">{isRTL ? pkg.nameAr : pkg.nameEn}</span>
                </div>
                <div className="flex items-center gap-3 mb-3">
                  {isComprehensive && (
                    <Badge className="bg-yellow-100 text-yellow-800 font-medium">
                      <Star className="w-3 h-3 mr-1 fill-current" />
                      {t('home.packages.mostPopular')}
                    </Badge>
                  )}
                </div>
                <h1 className="text-3xl font-bold text-gray-900 md:text-4xl">
                  {isRTL ? pkg.nameAr : pkg.nameEn}
                </h1>
                <p className="mt-3 max-w-2xl text-base leading-8 text-gray-600 md:text-lg">
                  {isRTL ? pkg.descriptionAr : pkg.descriptionEn}
                </p>
              </div>
              <Link href={localizePublicHref("/", language)}>
                <Button variant="outline" size="sm" className="rounded-full border-slate-200 bg-white px-4 text-slate-700 hover:bg-slate-50 hover:text-slate-950">
                  <ArrowLeft className="w-4 h-4 me-1" />
                  {language === 'ar' ? 'العودة للرئيسية' : 'Back Home'}
                </Button>
              </Link>
            </div>
          </div>

          <div className="grid gap-8 md:grid-cols-5">
          {/* Package Info */}
          <div className="md:col-span-3">
            {/* Features */}
            <div className="mb-8 rounded-[28px] border border-slate-200 bg-white p-6 shadow-[0_14px_36px_rgba(15,23,42,0.05)] md:p-8">
              <h2 className="text-lg font-bold text-gray-900 mb-4">{t('home.packages.includes')}:</h2>
              <ul className="space-y-3">
                {visibleFeatures.map((f) => (
                  <li key={f.key} className="flex items-center gap-3 text-sm text-gray-700">
                    <CheckCircle className="w-5 h-5 text-green-500 flex-shrink-0" />
                    {f.label}
                  </li>
                ))}
              </ul>
            </div>

            {/* Every paid package, including Live, can include permanent course access. */}
            {packageCourses && packageCourses.length > 0 && (
              <div className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-[0_14px_36px_rgba(15,23,42,0.05)] md:p-8">
                <h2 className="text-lg font-bold text-gray-900 mb-4">
                  {language === 'ar' ? 'الدورات المشمولة' : 'Included Courses'}
                </h2>
                <div className="space-y-3">
                  {packageCourses.map((pc: any, i: number) => (
                    <div key={pc.id || i} className="p-4 rounded-xl bg-gray-50 border border-gray-100">
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div className="flex items-center gap-3">
                          <BookOpen className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                          <div>
                            <p className="text-sm font-semibold text-gray-800">
                              {isRTL ? pc.course?.titleAr || pc.courseId : pc.course?.titleEn || `Course #${pc.courseId}`}
                            </p>
                            <p className="text-xs text-gray-500 capitalize">{pc.course?.level || (language === 'ar' ? 'عام' : 'General')}</p>
                          </div>
                        </div>
                        {pc.course?.isFree && (
                          <Badge variant="outline" className="text-[10px]">{language === 'ar' ? 'مجاني' : 'Free'}</Badge>
                        )}
                      </div>
                      {(isRTL ? pc.course?.descriptionAr : pc.course?.descriptionEn) && (
                        <p className="text-xs text-gray-600 line-clamp-2">{isRTL ? pc.course?.descriptionAr : pc.course?.descriptionEn}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Value Angle */}
            <div className="mt-8 rounded-[28px] border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-6 shadow-[0_14px_36px_rgba(15,23,42,0.04)] md:p-8">
              <h2 className="text-lg font-bold text-gray-900 mb-2 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-emerald-600" />
                {language === 'ar' ? 'لمن صممت هذه الباقة؟' : 'Who Is This Package For?'}
              </h2>
              <p className="text-sm text-gray-700 leading-relaxed">
                {language === 'ar'
                  ? (isLive ? 'فوج مستقل لمن يريد لقاءات مباشرة منظمة مع مكتبة تسجيلات محمية خاصة بالبكج.' : 'هذه الباقة مناسبة للمتداول الذي يريد خطة واضحة، محتوى تدريجي، ودعم عملي يساعده على اتخاذ قرارات أكثر انضباطا.')
                  : (isLive ? 'A standalone cohort for learners who want structured Live sessions and a protected recording library dedicated to this package.' : 'This package fits traders who want a clear roadmap, progressive learning content, and practical support to make more disciplined decisions.')}
              </p>
            </div>

            {/* Package Testimonials */}
            {packageTestimonials && packageTestimonials.length > 0 && (
              <div className="mt-8 rounded-[28px] border border-slate-200 bg-white p-6 shadow-[0_14px_36px_rgba(15,23,42,0.05)] md:p-8">
                <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                  <MessageSquareQuote className="w-5 h-5 text-emerald-600" />
                  {language === 'ar' ? 'ماذا يقول الطلاب عن هذه الباقة؟' : 'What Students Say About This Package'}
                </h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {packageTestimonials.map((item) => (
                    <div key={item.id} className="rounded-2xl border border-slate-100 bg-[var(--color-xf-cream)] p-4">
                      <div className="flex gap-0.5 mb-2">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star key={n} className={`w-3.5 h-3.5 ${n <= item.rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-200'}`} />
                        ))}
                      </div>
                      <p className="text-sm text-gray-700 mb-2">"{isRTL ? item.textAr : item.textEn}"</p>
                      <p className="text-xs text-gray-500">{isRTL ? item.nameAr : item.nameEn}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Pricing Card */}
          <div
            ref={offerPanel}
            id={isComprehensive ? 'offer' : undefined}
            tabIndex={isComprehensive ? -1 : undefined}
            aria-label={isComprehensive ? (isRTL ? 'تفاصيل الباقة الشاملة' : 'Comprehensive package details') : undefined}
            className={`md:col-span-2 scroll-mt-24 ${isComprehensive ? 'max-md:order-first' : ''}`}
          >
            <div className={`rounded-2xl p-6 sticky top-24 ${
              isComprehensive
                ? 'bg-gradient-to-br from-emerald-800 to-teal-900 text-white shadow-xl shadow-emerald-500/20'
                : 'bg-white border-2 border-gray-200 shadow-lg'
            }`}>
              <div className="text-center mb-6">
                {isComprehensive && <h2 className="mb-2 text-base font-semibold">{isRTL ? pkg.nameAr : pkg.nameEn}</h2>}
                <div className={`text-4xl font-extrabold mb-1 ${isComprehensive ? 'text-white' : 'text-slate-900'}`}>{priceFormatted}</div>
                <p className={`text-sm ${isComprehensive ? 'text-emerald-100' : 'text-gray-500'}`}>
                  {isLive ? (language === 'ar' ? 'دفعة واحدة • بكج مؤقت ومحدود' : 'One-time purchase • limited cohort') : `${t('home.packages.price')} • ${t('home.packages.lifetime')}`}
                </p>
                {renewalFormatted && (
                  <p className={`text-xs mt-2 ${isComprehensive ? 'text-emerald-100' : 'text-emerald-800'}`}>
                    {t('home.packages.renewal')}: {renewalFormatted}{t('home.packages.perMonth')}
                  </p>
                )}
                {isLive && <p className="mt-3 text-xs leading-5 text-slate-500">{language === 'ar' ? 'السعر النهائي حسب الحساب: ₪2,000 للجديد، ₪1,000 لمن لديه شراء سابق للباقة الأساسية، ₪350 لمن لديه شراء سابق للباقة الشاملة.' : 'Account-based price: ₪2,000 new, ₪1,000 previous Basic customer, or ₪350 previous Comprehensive customer.'}</p>}
              </div>

              {isLive && liveState?.cohortStatus === 'in_progress' && <div className="mb-4 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs leading-6 text-sky-950">{language === 'ar' ? 'الفوج قائم: تحصل على التسجيلات السابقة المنشورة واللقاءات القادمة وما تبقى من البث المباشر.' : 'Cohort in progress: includes prior published recordings, upcoming sessions, and remaining live sessions.'}</div>}
              {isLive && liveState?.cohortStatus === 'completed' && <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold leading-6 text-amber-950">{language === 'ar' ? 'الفوج مكتمل: الشراء يمنح التسجيلات المنشورة ولا يعد بلقاءات مستقبلية.' : 'Cohort completed: purchase grants published recordings and does not promise future sessions.'}</div>}

              <div className={`border-t ${isComprehensive ? 'border-white/20' : 'border-gray-100'} pt-4 mb-4`}>
                <p className={`text-xs ${isComprehensive ? 'text-emerald-100' : 'text-gray-500'}`}>
                  {vatIncludedLabel}
                </p>
              </div>

              {!isComprehensive && <EasyLifeNotice appearance="light" className="mb-5" />}
              {isComprehensive && <><ComprehensiveOffer/><UpgradeCallout /></>}
              {isLive && !liveState?.purchasable ? <Button size="lg" disabled className="w-full font-bold">
                {language === 'ar' ? 'التسجيل مغلق حالياً' : 'Registration is closed'}
              </Button> : <Button asChild
                  size="lg"
                  className={`w-full font-bold ${
                    isComprehensive
                      ? 'bg-white text-emerald-700 hover:bg-emerald-50'
                      : 'bg-gray-900 hover:bg-gray-800 text-white'
                  }`}
                >
                  <Link href={upgradeEligibility?.isUpgrade ? '/upgrade' : localizePublicHref(`/checkout/${pkg.slug}`, language)}>
                    <ShoppingCart className="w-4 h-4" />
                    {upgradeEligibility?.isUpgrade ? (language === 'ar' ? 'ترقية إلى الباقة الشاملة' : 'Upgrade to Comprehensive') : t('home.packages.choosePlan')}
                  </Link>
                </Button>}
              {isComprehensive && <EasyLifeNotice appearance="dark" className="mt-5" />}
            </div>
          </div>
        </div>
        {!isLive && <PackageGuide ar={isRTL} comprehensive={isComprehensive} />}
      </div>
      </div>
    </CinematicPublicLayout>
  );
}
