import { ComprehensiveOffer } from '@/components/ComprehensiveOffer';
import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { ArrowLeft, ArrowUpCircle, Building2, ShieldCheck, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useLanguage } from '@/contexts/LanguageContext';
import { CURRENT_TERMS_VERSION, CURRENT_LEGAL_LINKS } from '@/lib/legalVersions';
import { formatIlsAmount, getUpgradeDisplayPricing } from '@/lib/packagePricing';
import { trpc } from '@/lib/trpc';
import ClientLayout from '@/components/ClientLayout';
import UpgradeCallout from '@/components/UpgradeCallout';
import { toast } from 'sonner';
import { useCheckoutIntent } from '@/lib/useCheckoutIntent';
import CheckoutIntentNotice from '@/components/CheckoutIntentNotice';

export default function Upgrade() {
  const { language } = useLanguage();
  const isRtl = language === 'ar';
  const [, navigate] = useLocation();
  const paymentMethod = 'bank_transfer' as const;
  const [notes, setNotes] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);

  const { data: eligibility, isLoading, isError, refetch } = trpc.upgrade.checkEligibility.useQuery(undefined);
  const intent = useCheckoutIntent('upgrade',{paymentMethod,targetPackageId:eligibility?.targetPackageId,notes,termsAcceptedVersion:CURRENT_TERMS_VERSION},!!eligibility&&eligibility.isUpgrade!==false);

  const createUpgradeOrder = trpc.upgrade.createOrder.useMutation({
    onSuccess: (data,variables) => {
      intent.recordOrder(data.id,variables.checkoutIntentKey);
      toast.success(data.checkoutIntentReused ? (isRtl ? 'تم فتح طلب الترقية السابق دون إنشاء نسخة أخرى' : 'Existing upgrade request opened') : (isRtl ? 'تم إنشاء طلب الترقية بنجاح' : 'Upgrade order created successfully'));
      navigate(`/orders/${data.id}`);
    },
    onError: (e) => { toast.error(e.message); if(e.data?.code==='CONFLICT'){setTermsAccepted(false);void refetch();} },
  });

  const handleSubmit = () => {
    if (!eligibility || !termsAccepted || createUpgradeOrder.isPending || !intent.ready) return;
    const checkoutIntentKey = intent.beginSubmission();
    if (!checkoutIntentKey) return;
    createUpgradeOrder.mutate({
      checkoutIntentKey,
      expectedQuote: {amountMinor:eligibility.upgradePrice,currentPackageId:eligibility.currentPackageId},
      targetPackageId: eligibility.targetPackageId,
      paymentMethod,
      notes: notes || undefined,
      termsAcceptedAt: new Date().toISOString(),
      termsAcceptedVersion: CURRENT_TERMS_VERSION,
    });
  };

  if (isLoading) {
    return (
      <ClientLayout>
        <div className="min-h-[60vh] flex items-center justify-center bg-[var(--color-xf-cream)]">
          <div className="w-8 h-8 border-4 border-emerald-400 border-t-transparent rounded-full animate-spin" />
        </div>
      </ClientLayout>
    );
  }

  if (isError) {
    return (
      <ClientLayout>
        <div className="mx-auto max-w-2xl px-4 py-12 text-center" dir={isRtl ? 'rtl' : 'ltr'}>
          <h1 className="text-2xl font-bold">{isRtl ? 'تعذر تحميل الترقية' : 'Unable to load your upgrade'}</h1>
          <p className="my-4">{isRtl ? 'حاول مجدداً أو تواصل مع الدعم لمساعدتك في إنشاء الطلب.' : 'Try again or contact support for help creating your order.'}</p>
          <Button onClick={() => void refetch()}>{isRtl ? 'إعادة المحاولة' : 'Try Again'}</Button>
          <Link href="/support"><Button variant="outline" className="ms-3">{isRtl ? 'الدعم' : 'Support'}</Button></Link>
        </div>
      </ClientLayout>
    );
  }

  if (!eligibility?.eligible) {
    return (
      <ClientLayout>
        <div className="bg-[var(--color-xf-cream)] py-12 md:py-16" dir={isRtl ? 'rtl' : 'ltr'}>
          <div className="max-w-2xl mx-auto px-4">
            <div className="rounded-[28px] border border-slate-200 bg-white px-6 py-10 text-center shadow-[0_16px_40px_rgba(15,23,42,0.05)] md:px-8">
              <ArrowUpCircle className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h1 className="text-2xl font-bold mb-2 text-gray-900">
                {isRtl ? 'غير مؤهل للترقية' : 'Not Eligible for Upgrade'}
              </h1>
              <p className="text-gray-500 mb-6 leading-7">
                {isRtl
                  ? 'لا توجد ترقية متاحة لحسابك حالياً. إذا دفعت للترقية أو كانت باقتك غير ظاهرة، تواصل مع الدعم.'
                  : 'No upgrade is currently available for your account. If you already paid or your package is missing, contact support.'}
              </p>
              <Link href="/my-packages">
                <Button variant="outline" className="border-slate-200 bg-white">{isRtl ? 'عرض باقتي' : 'View My Package'}</Button>
              </Link>
              <Link href="/support"><Button variant="outline" className="ms-3">{isRtl ? 'الدعم' : 'Support'}</Button></Link>
            </div>
          </div>
        </div>
      </ClientLayout>
    );
  }

  if (eligibility.isUpgrade === false) {
    return <ClientLayout><div className="mx-auto max-w-2xl px-4 py-12"><UpgradeCallout /></div></ClientLayout>;
  }

  if (eligibility.pendingOrderId) {
    return (
      <ClientLayout>
        <div className="mx-auto max-w-2xl px-4 py-12 text-center" dir={isRtl ? 'rtl' : 'ltr'}>
          <h1 className="text-2xl font-bold">{isRtl ? 'طلب الترقية موجود بالفعل' : 'Your upgrade order already exists'}</h1>
          <p className="my-4 leading-7">{isRtl ? 'افتح الطلب لرفع إيصال الدفع أو متابعة مراجعة الدعم واستلام مفتاح التفعيل.' : 'Open your order to upload payment proof, follow the support review, or collect your activation key.'}</p>
          <Link href={`/orders/${eligibility.pendingOrderId}`}><Button>{isRtl ? 'عرض طلب الترقية' : 'View Upgrade Order'} #{eligibility.pendingOrderId}</Button></Link>
        </div>
      </ClientLayout>
    );
  }

  const upgradePricing = getUpgradeDisplayPricing(eligibility.currentPackageSlug, 'comprehensive', eligibility.upgradePrice, eligibility.renewalPrice);
  if(eligibility.currency==='ILS') upgradePricing.ilsPrice=eligibility.upgradePrice/100;
  const totalIls = upgradePricing.ilsPrice;
  const vatRate = 16;
  const vatIls = totalIls * vatRate / (100 + vatRate);
  const upgradePriceIls = totalIls - vatIls;

  return (
    <ClientLayout>
      <div className="bg-[var(--color-xf-cream)] py-10 md:py-14" dir={isRtl ? 'rtl' : 'ltr'}>
        <div className="max-w-5xl mx-auto px-4"><ComprehensiveOffer upgrade/>
          <div className="mb-8 rounded-[28px] border border-slate-200 bg-white px-6 py-6 shadow-[0_16px_40px_rgba(15,23,42,0.05)] md:px-8 md:py-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <Link href="/my-packages">
                  <Button variant="ghost" size="sm" className="mb-4 px-0 text-gray-500 hover:bg-transparent hover:text-emerald-700">
                    <ArrowLeft className={`w-4 h-4 ${isRtl ? 'ms-2 rotate-180' : 'me-2'}`} />
                    {isRtl ? 'العودة إلى باقتي' : 'Back to My Package'}
                  </Button>
                </Link>
                <h1 className="text-3xl font-bold text-gray-900 md:text-4xl">{isRtl ? 'ترقية الباقة' : 'Upgrade Package'}</h1>
                <p className="mt-3 max-w-2xl text-base leading-7 text-gray-600">
                  {isRtl
                    ? 'أنشئ طلب الترقية، وارفع إيصال الدفع، وتابع مراجعة الدعم واستلام مفتاح التفعيل من حسابك.'
                    : 'Create your upgrade order, upload payment proof, and track support review and your activation key from your account.'}
                </p>
              </div>
              <div className="rounded-[22px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                <p className="font-semibold">
                  {isRtl
                    ? `${eligibility.currentPackageNameAr} ← ${eligibility.targetPackageNameAr}`
                    : `${eligibility.currentPackageName} → ${eligibility.targetPackageName}`}
                </p>
                <p className="mt-1 text-amber-700">{isRtl ? 'ترقية لمرة واحدة' : 'One-time upgrade'}</p>
              </div>
            </div>
          </div>

          <div className="mb-8 rounded-[28px] bg-gradient-to-r from-emerald-600 to-teal-700 p-6 text-white shadow-[0_20px_50px_rgba(16,185,129,0.2)] md:p-8">
            <div className="flex items-center gap-2 mb-3">
              <ArrowUpCircle className="w-6 h-6" />
              <h2 className="text-xl font-bold">
                {isRtl
                  ? `ترقية من ${eligibility.currentPackageNameAr} إلى ${eligibility.targetPackageNameAr}`
                  : `Upgrade from ${eligibility.currentPackageName} to ${eligibility.targetPackageName}`}
              </h2>
            </div>
            <p className="text-emerald-50 leading-7">
              {isRtl
                ? `ادفع ${formatIlsAmount(upgradePricing.ilsPrice)} لمرة واحدة، ثم جدّد بسعر ${formatIlsAmount(upgradePricing.ilsRenewal ?? 0)} كالمعتاد.`
                : `Pay ${formatIlsAmount(upgradePricing.ilsPrice)} once, then renew at ${formatIlsAmount(upgradePricing.ilsRenewal ?? 0)} as usual.`}
            </p>
          </div>

          <div className="grid lg:grid-cols-3 gap-8">
          {/* Left: Form */}
          <div className="lg:col-span-2 space-y-6">
            {/* Payment Method */}
            <div className="bg-white border border-slate-200 rounded-[28px] p-6 shadow-[0_14px_36px_rgba(15,23,42,0.05)]">
              <h2 className="font-bold text-lg mb-4">{isRtl ? 'طريقة الدفع' : 'Payment Method'}</h2>
              <div className="grid gap-3">
                <div className="border-2 rounded-xl border-emerald-500 bg-emerald-50 p-4 text-start">
                  <Building2 className="w-6 h-6 mb-2 text-emerald-600" />
                  <p className="font-bold">{isRtl ? 'حوالة بنكية' : 'Bank Transfer'}</p>
                  <p className="text-xs text-gray-500">{isRtl ? 'تحويل بنكي مع رفع إيصال' : 'Transfer & upload receipt'}</p>
                </div>
              </div>

              <div className="mt-4 bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm">
                <p className="font-medium mb-1">{isRtl ? 'تعليمات التحويل البنكي:' : 'Bank Transfer Instructions:'}</p>
                <p className="text-gray-600">
                  {isRtl
                    ? 'إذا دفعت بالفعل، أنشئ الطلب ثم ارفع إيصالك الموجود في صفحة الطلب. بخلاف ذلك، حوّل المبلغ ثم ارفع الإيصال. يراجع الدعم الدفع ويصدر مفتاح التفعيل.'
                    : 'Already paid? Create the order, then upload your existing receipt on the order page. Otherwise, transfer the amount and upload the receipt. Support reviews payment and issues your activation key.'}
                </p>
              </div>
            </div>

            {/* Notes */}
            <div className="bg-white border border-slate-200 rounded-[28px] p-6 shadow-[0_14px_36px_rgba(15,23,42,0.05)]">
              <Label>{isRtl ? 'ملاحظات (اختياري)' : 'Notes (optional)'}</Label>
              <Textarea
                value={notes}
                maxLength={2000}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="mt-2"
                placeholder={isRtl ? 'أي ملاحظات إضافية...' : 'Any additional notes...'}
              />
            </div>
          </div>

          {/* Right: Order Summary */}
          <div>
            <div className="bg-white border border-slate-200 rounded-[28px] p-6 sticky top-24 shadow-[0_14px_36px_rgba(15,23,42,0.05)]">
              <h2 className="font-bold text-lg mb-4">{isRtl ? 'ملخص الترقية' : 'Upgrade Summary'}</h2>

              <div className="flex items-center gap-3 pb-4 border-b mb-4">
                <div className="w-12 h-12 bg-gradient-to-br from-amber-500 to-emerald-700 rounded-xl flex items-center justify-center text-white font-bold">
                  ⬆
                </div>
                <div>
                  <p className="font-bold">{isRtl ? eligibility.targetPackageNameAr : eligibility.targetPackageName}</p>
                  <p className="text-sm text-gray-500">{isRtl ? 'ترقية' : 'Upgrade'}</p>
                </div>
              </div>

              <div className="space-y-2 text-sm mb-4">
                <div className="flex justify-between">
                  <span className="text-gray-500">{isRtl ? 'صافي الترقية' : 'Upgrade subtotal'}</span>
                  <span>{formatIlsAmount(upgradePriceIls, true)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">{isRtl ? `ضريبة القيمة المضافة (${vatRate}%)` : `VAT (${vatRate}%)`}</span>
                  <span>{formatIlsAmount(vatIls, true)}</span>
                </div>
                <div className="flex justify-between font-bold text-base border-t pt-2">
                  <span>{isRtl ? 'الإجمالي' : 'Total'}</span>
                  <span>{formatIlsAmount(totalIls, true)}</span>
                </div>
              </div>

              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 mb-4 text-xs text-emerald-700 leading-6">
                {isRtl
                  ? `بعد الترقية، سيكون التجديد بسعر ${formatIlsAmount(upgradePricing.ilsRenewal ?? 0)}`
                  : `After upgrade, renewal will be ${formatIlsAmount(upgradePricing.ilsRenewal ?? 0)}`}
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-3 text-xs text-slate-600 leading-6 mb-4">
                {isRtl
                  ? 'الأسعار معروضة بالشيكل (₪). سيتم تأكيد المبلغ النهائي وتعليمات الحوالة البنكية مع فريق الدعم بعد إنشاء طلب الترقية.'
                  : 'Prices are shown in shekel (₪). The final amount and bank transfer instructions will be confirmed with the support team after the upgrade order is placed.'}
              </div>

              <div className="mb-4"><CheckoutIntentNotice intent={intent} busy={createUpgradeOrder.isPending} onNewPrepared={() => setTermsAccepted(false)} /></div>
              <div className="mb-4 flex items-start gap-3 text-sm text-gray-600">
                <input
                  id="upgrade-terms"
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                />
                <div className="leading-6">
                  <label htmlFor="upgrade-terms" className="cursor-pointer select-none">
                    {isRtl ? 'أوافق على ' : 'I agree to the '}
                  </label>
                  <a href={CURRENT_LEGAL_LINKS.terms} target="_blank" rel="noopener noreferrer"><span className="cursor-pointer font-medium text-emerald-700 underline">{isRtl ? 'الشروط والأحكام' : 'Terms & Conditions'}</span></a>
                  <span>{isRtl ? ' و' : ' and '}</span>
                  <a href={CURRENT_LEGAL_LINKS.refund} target="_blank" rel="noopener noreferrer"><span className="cursor-pointer font-medium text-emerald-700 underline">{isRtl ? 'سياسة الاسترداد' : 'Refund Policy'}</span></a>
                  <p className="mt-1 text-xs leading-5 text-gray-500">
                    {isRtl
                      ? 'لأغراض التحقق من طلب الترقية وحماية الطرفين عند وجود نزاع، سيتم حفظ وقت الموافقة وعنوان IP ومعلومات المتصفح/الجهاز مع هذا الطلب.'
                      : 'For upgrade verification and dispute protection, we record the acceptance time, IP address, and browser/device information with this order.'}
                  </p>
                </div>
              </div>

              <Button
                onClick={handleSubmit}
                disabled={createUpgradeOrder.isPending || !termsAccepted || !intent.ready}
                className="w-full h-12 text-base"
                size="lg"
              >
                {createUpgradeOrder.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin me-2" />
                ) : (
                  <ShieldCheck className="w-4 h-4 me-2" />
                )}
                {createUpgradeOrder.isPending
                  ? (isRtl ? 'جاري الإنشاء...' : 'Processing...')
                  : (isRtl ? 'تأكيد الترقية' : 'Confirm Upgrade')}
              </Button>
            </div>
          </div>
        </div>
        </div>
      </div>
    </ClientLayout>
  );
}
