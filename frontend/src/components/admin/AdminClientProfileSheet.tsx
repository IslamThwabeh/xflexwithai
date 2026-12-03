import ClientPaymentSummary from "./ClientPaymentSummary";
import ClientPasswordRecovery from "./ClientPasswordRecovery";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatAdminCurrencyFromIls } from "@/lib/adminCurrency";
import LegalDocumentLinks from '@/components/LegalDocumentLinks';
import { CURRENT_TERMS_VERSION, formatLegalAcceptanceTime } from "@/lib/legalVersions";
import { ACADEMY_TIME_LABEL_AR, ACADEMY_TIME_LABEL_EN } from "../../../../shared/academyLocale";
import { trpc } from "@/lib/trpc";
import { TimedServiceStatus, type ServiceStatusSnapshot } from "./TimedServiceStatus";
import { useRef, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import {
  Bot,
  Ban,
  BellOff,
  BellRing,
  Building2,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileCheck,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  ReceiptText,
  ShieldAlert,
  ShieldCheck,
  Undo2,
  TrendingUp,
  UserRound,
} from "lucide-react";

type AdminClientProfileSheetProps = {
  userId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenLexai?: (caseId: number | null) => void;
  onOpenSupport?: (conversationId: number | null) => void;
};

function formatDate(value: string | null | undefined, locale: string, includeTime = true) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString(
    locale,
    includeTime
      ? {
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }
      : {
          year: "numeric",
          month: "short",
          day: "numeric",
        },
  );
}

function getDisplayName(profile: any, isRtl: boolean) {
  if (profile?.user?.name) return profile.user.name;
  if (profile?.user?.email) return profile.user.email;
  if (profile?.user?.id == null) return isRtl ? "عميل محذوف" : "Deleted Client";
  return isRtl ? `عميل محذوف #${profile.user.id}` : `Deleted Client #${profile.user.id}`;
}

function getSecondaryLabel(profile: any, isRtl: boolean) {
  if (profile?.user?.email) return profile.user.email;
  return isRtl ? "السجل الأصلي لهذا العميل لم يعد موجوداً" : "Original client record no longer exists";
}

function getLoginSecurityModeLabel(mode: string | null | undefined, isRtl: boolean) {
  switch (mode) {
    case "password_only":
      return isRtl ? "كلمة المرور فقط" : "Password Only";
    case "password_plus_otp":
      return isRtl ? "كلمة المرور ثم رمز الدخول" : "Password + OTP";
    case "password_or_otp":
      return isRtl ? "كلمة المرور أو رمز الدخول" : "Password or OTP";
    default:
      return isRtl ? "غير معروف" : "Unknown";
  }
}

function getUserTypeLabel(userType: string | null | undefined, isStaff: boolean, isRtl: boolean) {
  if (isStaff) return isRtl ? "موظف" : "Staff";
  switch (userType) {
    case "telegram":
      return isRtl ? "تيليجرام" : "Telegram";
    case "web":
      return isRtl ? "ويب" : "Web";
    default:
      return isRtl ? "غير محدد" : "Unspecified";
  }
}

function getMigrationToneClasses(tone: "healthy" | "attention" | "risk") {
  switch (tone) {
    case "healthy":
      return "border-emerald-200 bg-emerald-50 text-emerald-900";
    case "risk":
      return "border-rose-200 bg-rose-50 text-rose-900";
    default:
      return "border-amber-200 bg-amber-50 text-amber-900";
  }
}

export default function AdminClientProfileSheet({
  userId,
  open,
  onOpenChange,
  onOpenLexai,
  onOpenSupport,
}: AdminClientProfileSheetProps) {
  const [, setLocation] = useLocation();
  const { language } = useLanguage();
  const isRtl = language === "ar";
  const locale = isRtl ? "ar-EG" : "en-US";
  const utils = trpc.useUtils();
  // The parent directory hides/unmounts this sheet during authority refresh.
  // Re-fetching again on that remount creates a refresh/unmount loop. Reuse the
  // shared authority result; server-side recovery mutations still authorize.
  const { data: recoveryAdminCheck } = trpc.auth.isAdmin.useQuery(undefined, { enabled: open, refetchOnMount: false, refetchOnWindowFocus: false, retry: false });
  const sheetTitleRef = useRef<HTMLHeadingElement>(null);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [restoreDialogOpen, setRestoreDialogOpen] = useState(false);
  const [notificationDialogOpen, setNotificationDialogOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [restoreReason, setRestoreReason] = useState("");
  const [notificationReason, setNotificationReason] = useState("");
  const [recordRefund, setRecordRefund] = useState(false);
  const [selectedSaleId, setSelectedSaleId] = useState("");
  const [refundAmountIls, setRefundAmountIls] = useState("");
  const [refundMethod, setRefundMethod] = useState<"bank_transfer" | "cash" | "other">("bank_transfer");
  const [refundReference, setRefundReference] = useState("");
  const [refundedAt, setRefundedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [deactivateServices, setDeactivateServices] = useState(false);

  const { data, isLoading, error, refetch: refreshProfile, isFetching: profileRefreshing } = trpc.clientProfiles.getProfile.useQuery(
    { userId: userId ?? 0 },
    {
      enabled: open && userId != null,
      staleTime: 30_000,
      retry: false,
    },
  );

  const profile = data;
  const refundableSales = profile?.accountManagement?.sales?.filter((sale: any) => sale.remainingRefundableIls > 0) ?? [];
  const selectedSale = refundableSales.find((sale: any) => String(sale.registrationKeyId) === selectedSaleId);
  const invalidateAccountViews = async () => {
    await Promise.all([
      utils.clientProfiles.getProfile.invalidate(),
      utils.reports.revenue.invalidate(),
      utils.reports.subscribers.invalidate(),
      utils.dashboard.stats.invalidate(),
    ]);
  };
  const blockMutation = trpc.clientProfiles.blockAccess.useMutation({
    onSuccess: async () => {
      await invalidateAccountViews();
      toast.success(isRtl ? "تم تقييد دخول الحساب وتسجيل القرار" : "Account access was restricted and audited");
      setBlockDialogOpen(false);
      setReason("");
      setRecordRefund(false);
      setSelectedSaleId("");
      setRefundAmountIls("");
      setRefundReference("");
      setDeactivateServices(false);
    },
    onError: (mutationError) => toast.error(mutationError.message),
  });
  const restoreMutation = trpc.clientProfiles.restoreAccess.useMutation({
    onSuccess: async () => {
      await invalidateAccountViews();
      toast.success(isRtl ? "تم السماح بالدخول مجدداً وتسجيل القرار" : "Account access was restored and audited");
      setRestoreDialogOpen(false);
      setRestoreReason("");
    },
    onError: (mutationError) => toast.error(mutationError.message),
  });
  const notificationMutation = trpc.clientProfiles.setRecommendationNotifications.useMutation({
    onSuccess: async () => {
      await utils.clientProfiles.getProfile.invalidate();
      toast.success(isRtl ? "تم تحديث إشعارات التوصيات وتسجيل القرار" : "Recommendation notifications were updated and audited");
      setNotificationDialogOpen(false);
      setNotificationReason("");
    },
    onError: (mutationError) => toast.error(mutationError.message),
  });
  const displayName = getDisplayName(profile, isRtl);
  const secondaryLabel = getSecondaryLabel(profile, isRtl);
  const packageCount = profile?.packageSummary?.activePackages?.length ?? 0;
  const lexaiCaseId = profile?.lexaiCase?.id ?? null;
  const supportConversationId = profile?.supportConversation?.id ?? null;
  const keySummary = profile?.keySummary ?? {
    assignedPackageKeys: 0,
    activatedPackageKeys: 0,
    latestActivatedAt: null,
    latestActivationSource: null,
    latestOrderId: null,
  };
  const lexaiState = profile?.lexaiSubscription?.subscriptionState ?? "no_subscription";
  const recommendationState = profile?.recommendationSubscription?.subscriptionState ?? "no_subscription";
  const termsAcceptances = profile?.termsAcceptances ?? [];
  const currentTermsAccepted = termsAcceptances.some((acceptance: any) => acceptance.termsVersion === CURRENT_TERMS_VERSION && !!acceptance.acceptedAt);
  const hasPendingService = lexaiState === "pending_activation" || recommendationState === "pending_activation";
  const hasActiveService = lexaiState === "active" || recommendationState === "active";
  const hasServiceRecord = !!profile?.lexaiSubscription || !!profile?.recommendationSubscription;
  const frozenServiceNames = [
    profile?.lexaiSubscription?.isPaused ? "LexAI" : null,
    profile?.recommendationSubscription?.isPaused ? (isRtl ? "التوصيات" : "Recommendations") : null,
  ].filter((name): name is string => !!name);
  const serviceHandoff = isRtl
    ? `يرجى من المسؤول أو مدير الاشتراكات إزالة التجميد اليدوي عن ${frozenServiceNames.join(" و ")} للعميل ${displayName} (#${userId}، ${profile?.user.email ?? ""}). أبقوا متطلبات التفعيل كما هي، وتحققوا من حالة كل خدمة بعد فك التجميد. الخدمات المعلّقة ستبقى بانتظار التفعيل. هذا طلب لفك تجميد الخدمات فقط.`
    : `Admin/subscription manager: please remove the manual freeze on ${frozenServiceNames.join(" and ")} for ${displayName} (#${userId}, ${profile?.user.email ?? ""}). Keep activation requirements in place and verify each service's status afterward. Pending services will still await activation. This request is for service unfreezing only.`;
  const migrationChecks: Array<{ title: string; detail: string; tone: "healthy" | "attention" | "risk" }> = [];

  if (profile?.user?.adminEmailCollision) {
    migrationChecks.push({
      tone: "risk",
      title: isRtl ? "تعارض بريد مع مسؤول" : "Admin Email Collision",
      detail: isRtl
        ? "نفس البريد موجود أيضاً في جدول المدراء. يجب مراجعة مسار الدخول حتى لا يضيع العميل بين /auth و /admin."
        : "This email also exists in the separate admins table. Review the login path so the client is not split between /auth and /admin.",
    });
  }

  if (keySummary.assignedPackageKeys === 0) {
    migrationChecks.push({
      tone: "attention",
      title: isRtl ? "لا يوجد مفتاح باقة نشط" : "No Active Package Key",
      detail: isRtl
        ? "لم يتم ربط أي مفتاح باقة نشط بهذا البريد بعد. ابدأ بتعيين المفتاح الصحيح قبل أي خطوات أخرى."
        : "No active package key is linked to this email yet. Assign the correct key before taking any other migration action.",
    });
  } else if (keySummary.activatedPackageKeys === 0) {
    migrationChecks.push({
      tone: "attention",
      title: isRtl ? "المفتاح معيّن لكنه غير مفعّل" : "Key Assigned But Not Activated",
      detail: isRtl
        ? "يوجد مفتاح باقة لهذا البريد لكنه لم يُفعّل بعد. الخطوة التالية للعميل هي التفعيل أو التحقق من حسابه."
        : "A package key exists for this email but has not been activated yet. The next client step is activation or account verification.",
    });
  } else {
    migrationChecks.push({
      tone: "healthy",
      title: isRtl ? "المفتاح تم تفعيله" : "Key Activated",
      detail: isRtl
        ? "يوجد على الأقل مفتاح باقة مفعّل لهذا البريد."
        : "There is at least one activated package key tied to this email.",
    });
  }

  if (keySummary.activatedPackageKeys > 0 && packageCount === 0) {
    migrationChecks.push({
      tone: "risk",
      title: isRtl ? "التفعيل موجود لكن الباقة مفقودة" : "Activation Present But Package Missing",
      detail: isRtl
        ? "هناك مفتاح مفعّل بدون باقة نشطة في الملف. هذا يشير غالباً إلى حاجة مزامنة أو إصلاح للـ entitlements."
        : "There is an activated key but no active package in the profile. This usually means the entitlements need a sync or repair.",
    });
  } else if (packageCount > 0) {
    migrationChecks.push({
      tone: "healthy",
      title: isRtl ? "الباقة النشطة موجودة" : "Active Package Present",
      detail: isRtl
        ? "الوصول الأساسي للدورة موجود الآن، لذلك يجب أن تُفتح الملفات ولوحة الباقة."
        : "Core course access is present, so documents and the package area should be unlocked.",
    });
  }

  if (profile?.user?.brokerOnboardingComplete && packageCount === 0) {
    migrationChecks.push({
      tone: "risk",
      title: isRtl ? "الوسيط مكتمل بدون باقة" : "Broker Complete Without Package",
      detail: isRtl
        ? "تم تعليم الوسيط كمكتمل لكن لا توجد باقة نشطة. راجع ترتيب الخطوات أو أصلح entitlements أولاً."
        : "Broker status is complete but there is no active package. Review the action order or repair entitlements first.",
    });
  } else if (hasPendingService && !profile?.user?.brokerOnboardingComplete) {
    migrationChecks.push({
      tone: "attention",
      title: isRtl ? "الخدمات بانتظار الوسيط" : "Services Are Waiting On Broker",
      detail: isRtl
        ? "هناك اشتراكات بانتظار التفعيل. إذا كان العميل أنهى خطوات الوسيط خارج النظام، استخدم تخطي الوسيط لا تخطي الدورة."
        : "Some services are pending activation. If the client already completed broker steps outside the system, use broker skip rather than course skip.",
    });
  } else if (profile?.user?.brokerOnboardingComplete && hasPendingService) {
    migrationChecks.push({
      tone: "risk",
      title: isRtl ? "الوسيط مكتمل لكن الخدمات ما زالت معلّقة" : "Broker Complete But Services Still Pending",
      detail: isRtl
        ? "حالة الوسيط مكتملة بينما LexAI أو التوصيات ما زالت بانتظار التفعيل. هذا يحتاج مراجعة أو إصلاح للحالة."
        : "Broker status is complete while LexAI or Recommendations are still pending. This needs a state review or repair.",
    });
  } else if (profile?.user?.brokerOnboardingComplete && hasServiceRecord && hasActiveService) {
    migrationChecks.push({
      tone: "healthy",
      title: isRtl ? "الخدمات الزمنية نشطة" : "Timed Services Active",
      detail: isRtl
        ? "حالة الوسيط والخدمات الزمنية متطابقة حالياً."
        : "Broker state and timed-service access currently line up.",
    });
  }

  if (!profile?.user?.emailVerified) {
    migrationChecks.push({
      tone: "attention",
      title: isRtl ? "البريد غير موثّق بعد" : "Email Not Verified Yet",
      detail: isRtl
        ? "هذا لا يمنع تسجيل الدخول دائماً، لكنه يعني أن العميل لم يثبت بريده بعد داخل الموقع."
        : "This does not always block login, but it means the client has not yet verified the email inside the website.",
    });
  }

  const openBlockDialog = () => {
    const firstSale = refundableSales[0];
    setReason("");
    setRecordRefund(false);
    setSelectedSaleId(firstSale ? String(firstSale.registrationKeyId) : "");
    setRefundAmountIls(firstSale ? String(firstSale.remainingRefundableIls) : "");
    setRefundMethod("bank_transfer");
    setRefundReference("");
    setRefundedAt(new Date().toISOString().slice(0, 16));
    setDeactivateServices(false);
    setBlockDialogOpen(true);
  };

  const changeSelectedSale = (registrationKeyId: string) => {
    setSelectedSaleId(registrationKeyId);
    const sale = refundableSales.find((item: any) => String(item.registrationKeyId) === registrationKeyId);
    setRefundAmountIls(sale ? String(sale.remainingRefundableIls) : "");
  };

  const submitBlock = () => {
    if (!profile || reason.trim().length < 5) {
      toast.error(isRtl ? "أدخل سبباً واضحاً لا يقل عن 5 أحرف" : "Enter a clear reason of at least 5 characters");
      return;
    }
    const amountIls = Number(refundAmountIls);
    if (recordRefund && (!selectedSale || !Number.isFinite(amountIls) || amountIls <= 0 || amountIls > selectedSale.remainingRefundableIls)) {
      toast.error(isRtl ? "تحقق من عملية البيع ومبلغ الاسترداد بالشيكل" : "Check the sale and ILS refund amount");
      return;
    }
    const refundDate = new Date(refundedAt);
    if (recordRefund && Number.isNaN(refundDate.getTime())) {
      toast.error(isRtl ? "تاريخ الاسترداد غير صحيح" : "Refund date is invalid");
      return;
    }

    blockMutation.mutate({
      userId: profile.user.id,
      reason: reason.trim(),
      deactivateServices,
      refund: recordRefund && profile?.permissions.canRecordFinancialRefund && selectedSale
        ? {
            requestId: crypto.randomUUID(),
            registrationKeyId: selectedSale.registrationKeyId,
            amountIls,
            method: refundMethod,
            reference: refundReference.trim() || null,
            refundedAt: refundDate.toISOString(),
          }
        : null,
    });
  };

  const submitRestore = () => {
    if (!profile || restoreReason.trim().length < 5) {
      toast.error(isRtl ? "أدخل سبباً واضحاً لا يقل عن 5 أحرف" : "Enter a clear reason of at least 5 characters");
      return;
    }
    restoreMutation.mutate({ userId: profile.user.id, reason: restoreReason.trim() });
  };

  const submitNotificationDecision = () => {
    if (!profile || notificationReason.trim().length < 5) {
      toast.error(isRtl ? "أدخل سبباً واضحاً لا يقل عن 5 أحرف" : "Enter a clear reason of at least 5 characters");
      return;
    }
    notificationMutation.mutate({
      userId: profile.user.id,
      disabled: !profile.recommendationNotifications.isDisabled,
      reason: notificationReason.trim(),
    });
  };

  const openLexai = () => {
    if (onOpenLexai) {
      onOpenLexai(lexaiCaseId);
      return;
    }
    setLocation(lexaiCaseId ? `/admin/lexai?caseId=${lexaiCaseId}` : "/admin/lexai");
  };

  const openSupport = () => {
    if (onOpenSupport) {
      onOpenSupport(supportConversationId);
      return;
    }
    setLocation(supportConversationId ? `/admin/support?conversationId=${supportConversationId}` : "/admin/support");
  };

  return (
    <>
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          sheetTitleRef.current?.focus();
        }}
        side={isRtl ? "left" : "right"}
        dir={isRtl ? "rtl" : "ltr"}
        className="w-full gap-0 overflow-hidden border-slate-200 bg-[var(--color-xf-cream)] p-0 sm:max-w-2xl"
      >
        <SheetHeader className="shrink-0 border-b border-emerald-100 bg-white/90">
          <SheetTitle ref={sheetTitleRef} tabIndex={-1} className="flex items-center gap-2 text-xl outline-none">
            <UserRound className="h-5 w-5 text-emerald-600" />
            {isRtl ? "ملف العميل" : "Client Profile"}
          </SheetTitle>
          <SheetDescription>
            {isRtl
              ? "سياق العميل والخدمات والدعم في مكان واحد، مع إبقاء السجل الزمني خاضعاً للصلاحية."
              : "Client context, service state, and support summary in one place, with timeline access still permission-gated."}
          </SheetDescription>
        </SheetHeader>

        {isLoading ? (
          <div className="flex h-full items-center justify-center p-6">
            <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
          </div>
        ) : error ? (
          <div className="p-4">
            <Card className="border-rose-200 bg-rose-50">
              <CardContent className="p-4 text-sm text-rose-700">
                {isRtl ? "تعذر تحميل ملف العميل حالياً. حاول مرة أخرى." : "The client profile could not be loaded right now. Please try again."}
              </CardContent>
            </Card>
          </div>
        ) : !profile ? (
          <div className="p-4">
            <Card>
              <CardContent className="p-4 text-sm text-muted-foreground">
                {isRtl ? "لا توجد بيانات متاحة لهذا العميل." : "No client data is available for this record."}
              </CardContent>
            </Card>
          </div>
        ) : (
          <ScrollArea className="min-h-0 flex-1">
            <div className="space-y-4 p-4">
              <Card className="border-emerald-100 bg-white/95">
                <CardHeader className="pb-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <CardTitle className="text-xl">{displayName}</CardTitle>
                      <CardDescription className="mt-1">{secondaryLabel}</CardDescription>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {profile.user.isDeleted && (
                        <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">
                          {isRtl ? "سجل محذوف" : "Deleted Record"}
                        </Badge>
                      )}
                      {profile.user.emailVerified && (
                        <Badge className="bg-emerald-100 text-emerald-800">
                          <CheckCircle2 className="me-1 h-3.5 w-3.5" />
                          {isRtl ? "البريد موثّق" : "Email Verified"}
                        </Badge>
                      )}
                      <Badge className={profile.user.brokerOnboardingComplete ? "bg-teal-100 text-teal-800" : "bg-amber-100 text-amber-800"}>
                        <Building2 className="me-1 h-3.5 w-3.5" />
                        {profile.user.brokerOnboardingComplete
                          ? (isRtl ? "الوسيط مكتمل" : "Broker Complete")
                          : (isRtl ? "الوسيط غير مكتمل" : "Broker Pending")}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <InfoLine icon={<Mail className="h-4 w-4 text-emerald-600" />} label={isRtl ? "البريد" : "Email"} value={profile.user.email || "-"} />
                    <InfoLine icon={<Phone className="h-4 w-4 text-emerald-600" />} label={isRtl ? "الهاتف" : "Phone"} value={profile.user.phone || "-"} />
                    <InfoLine icon={<MapPin className="h-4 w-4 text-emerald-600" />} label={isRtl ? "الموقع" : "Location"} value={[profile.user.city, profile.user.country].filter(Boolean).join(", ") || "-"} />
                    <InfoLine icon={<Clock3 className="h-4 w-4 text-emerald-600" />} label={isRtl ? "آخر دخول" : "Last Sign-In"} value={formatDate(profile.user.lastSignedIn, locale)} />
                    <InfoLine icon={<Package className="h-4 w-4 text-emerald-600" />} label={isRtl ? "الباقات النشطة" : "Active Packages"} value={String(packageCount)} />
                    <InfoLine icon={<Clock3 className="h-4 w-4 text-emerald-600" />} label={isRtl ? "تاريخ التسجيل" : "Registered"} value={formatDate(profile.user.createdAt, locale)} />
                  </div>

                  <div className="rounded-2xl border border-emerald-100 bg-[var(--color-xf-cream)] p-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      {isRtl ? "ملخص الباقة" : "Package Summary"}
                    </p>
                    {packageCount === 0 ? (
                      <p className="mt-2 text-sm text-muted-foreground">
                        {isRtl ? "لا توجد باقات نشطة حالياً." : "No active packages right now."}
                      </p>
                    ) : (
                      <div className="mt-3 space-y-2">
                        {profile.packageSummary.activePackages.map((pkg: any) => (
                          <div key={pkg.subscriptionId} className="rounded-xl border border-white bg-white p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <Badge className="bg-emerald-100 text-emerald-800">
                                <Package className="me-1 h-3.5 w-3.5" />
                                {isRtl ? pkg.nameAr : pkg.nameEn}
                              </Badge>
                              <span className="text-xs text-muted-foreground">
                                {isRtl ? "بدأ" : "Started"}: {formatDate(pkg.startDate, locale, false)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card className="border-teal-100 bg-white/95">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">{isRtl ? "الوصول والخطوة التالية" : "Access & next steps"}</CardTitle>
                  <CardDescription>
                    {isRtl ? "تجميد الخدمة وانتظار التفعيل وتقييد الدخول حالات منفصلة." : "Service freezes, pending activation, and sign-in restrictions are separate states."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <InfoLine label={isRtl ? "الدخول إلى الحساب" : "Account sign-in"} value={profile.user.isDeleted
                    ? (isRtl ? "الحساب محذوف" : "Account deleted")
                    : profile.user.loginBlockedAt ? (isRtl ? "مقيّد — راجع قسم إدارة الحساب" : "Restricted — review Account Management")
                      : (isRtl ? "مسموح؛ تجميد الخدمة لا يمنع الدخول أو التعلم" : "Allowed; a service freeze does not block sign-in or learning")} />
                  <InfoLine label={isRtl ? "أول تفعيل للباقة" : "First package activation"} value={formatDate(profile.user.firstPackageActivatedAt, locale)} />
                  <p className="text-xs text-muted-foreground">{isRtl ? "مهلة التفعيل تبدأ من تفعيل الباقة، وليس من تاريخ إنشاء الطلب. فك التجميد لا يتجاوز متطلبات التفعيل." : "The activation window starts at package activation, not order creation. Unfreezing does not bypass activation requirements."}</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <ServiceCard icon={<Bot className="h-5 w-5 text-emerald-600" />} title="LexAI" subscription={profile.lexaiSubscription} isRtl={isRtl} loginBlocked={!!profile.user.loginBlockedAt || profile.user.isDeleted} />
                    <ServiceCard icon={<TrendingUp className="h-5 w-5 text-teal-600" />} title={isRtl ? "التوصيات" : "Recommendations"} subscription={profile.recommendationSubscription} isRtl={isRtl} loginBlocked={!!profile.user.loginBlockedAt || profile.user.isDeleted} />
                  </div>
                  {frozenServiceNames.length > 0 && <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <Label htmlFor="service-handoff">{isRtl ? "تعليمات جاهزة للفريق" : "Team handoff"}</Label>
                    <Textarea id="service-handoff" readOnly value={serviceHandoff} className="min-h-32 bg-white text-sm" />
                    <Button variant="outline" size="sm" onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(serviceHandoff);
                        toast.success(isRtl ? "تم نسخ التعليمات" : "Handoff copied");
                      } catch {
                        toast.error(isRtl ? "حدّد النص أعلاه وانسخه يدوياً" : "Select the note above and copy it manually");
                      }
                    }}>{isRtl ? "نسخ التعليمات" : "Copy handoff"}</Button>
                  </div>}
                </CardContent>
              </Card>

              {profile.permissions.canViewClientPayments && <Card className="border-emerald-100 bg-white/95">
                <CardHeader className="pb-3"><CardTitle className="text-base">{isRtl ? "المدفوعات الموثقة" : "Recorded payments"}</CardTitle></CardHeader>
                <CardContent><ClientPaymentSummary summary={profile.paymentSummary} language={language} details canOpenOrders={profile.permissions.canManageAccountAccess || profile.permissions.canRecordFinancialRefund} /></CardContent>
              </Card>}

              {open && recoveryAdminCheck?.isAdmin && !profile.user.isStaff && !profile.user.isDeleted && !profile.user.loginBlockedAt && (
                <ClientPasswordRecovery key={profile.user.id} userId={profile.user.id} />
              )}

              {profile.permissions.canManageAccountAccess && (
                <Card className={profile.user.loginBlockedAt ? "border-rose-300 bg-rose-50/80" : "border-slate-200 bg-white/95"}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                          {profile.user.loginBlockedAt
                            ? <Ban className="h-5 w-5 text-rose-600" />
                            : <ShieldCheck className="h-5 w-5 text-emerald-600" />}
                          {isRtl ? "الدخول والاستردادات" : "Account Access & Refunds"}
                        </CardTitle>
                        <CardDescription className="mt-1">
                          {profile.user.loginBlockedAt
                            ? (isRtl ? "الدخول موقوف حالياً، ويُرفض أيضاً أي اتصال من جلسة قديمة." : "Login is currently blocked, including requests from an existing session.")
                            : (isRtl ? "الدخول مسموح. يمكن تقييده بسبب موثق مع قرار مستقل للخدمات والاسترداد." : "Login is allowed. Restriction requires a reason and separate service/refund decisions.")}
                        </CardDescription>
                      </div>
                      <Badge className={profile.user.loginBlockedAt ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"}>
                        {profile.user.loginBlockedAt
                          ? (isRtl ? "الدخول موقوف" : "Login Blocked")
                          : (isRtl ? "الدخول مسموح" : "Login Allowed")}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    {profile.user.loginBlockedAt && (
                      <div className="rounded-xl border border-rose-200 bg-white px-4 py-3">
                        <p className="font-medium text-rose-900" dir="auto">{profile.user.loginBlockedReason}</p>
                        <p className="mt-1 text-xs text-rose-700">
                          {formatDate(profile.user.loginBlockedAt, locale)}
                        </p>
                      </div>
                    )}

                    {profile.accountManagement.refunds.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-600">{isRtl ? "سجل الاستردادات بالشيكل" : "ILS Refund History"}</p>
                        {profile.accountManagement.refunds.slice(0, 5).map((refund: any) => (
                          <div key={refund.id} className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-rose-700">-{formatAdminCurrencyFromIls(refund.amountIls, language)}</span>
                              <span className="text-xs text-muted-foreground">{formatDate(refund.refundedAt, locale)}</span>
                            </div>
                            <p className="mt-1 text-xs text-slate-700" dir="auto">{refund.reason}</p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {refund.orderId ? `${isRtl ? "طلب" : "Order"} #${refund.orderId} · ` : ""}
                              {isRtl ? "مفتاح" : "Key"} #{refund.registrationKeyId}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {!profile.user.isDeleted && !profile.user.isStaff && (
                      <div className="flex flex-wrap gap-2">
                        {profile.user.loginBlockedAt ? (
                          <>
                            <Button variant="outline" onClick={() => setRestoreDialogOpen(true)}>
                              <Undo2 className="me-2 h-4 w-4" />
                              {isRtl ? "السماح بالدخول مجدداً" : "Restore Login"}
                            </Button>
                            <Button variant="destructive" onClick={openBlockDialog}>
                              <ReceiptText className="me-2 h-4 w-4" />
                              {isRtl ? "تسجيل استرداد أو تحديث القرار" : "Record Refund or Update Decision"}
                            </Button>
                          </>
                        ) : (
                          <Button variant="destructive" onClick={openBlockDialog}>
                            <Ban className="me-2 h-4 w-4" />
                            {isRtl ? "تقييد دخول الحساب" : "Restrict Account Login"}
                          </Button>
                        )}
                      </div>
                    )}
                    <p className="text-xs leading-5 text-muted-foreground">
                      {isRtl
                        ? "تقييد الدخول وإيقاف الخدمات وتسجيل الاسترداد قرارات منفصلة. المدفوعات الموثقة منفصلة عن قيم المفاتيح؛ السجلات التاريخية قد تحتاج إلى تحقق."
                        : "Login restriction, service deactivation, and refund recording are separate decisions. Recorded payments are shown separately from operational key values; historical records may need verification."}
                    </p>
                  </CardContent>
                </Card>
              )}

              {profile.permissions.canManageClientNotifications && (
                <Card className={profile.recommendationNotifications.isDisabled ? "border-amber-300 bg-amber-50/80" : "border-emerald-100 bg-white/95"}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                          {profile.recommendationNotifications.isDisabled
                            ? <BellOff className="h-5 w-5 text-amber-700" />
                            : <BellRing className="h-5 w-5 text-emerald-600" />}
                          {isRtl ? "إشعارات التوصيات" : "Recommendation Notifications"}
                        </CardTitle>
                        <CardDescription className="mt-1">
                          {isRtl
                            ? "يتحكم في رسائل البريد والتنبيهات داخل الموقع للتوصيات المستقبلية فقط. لا يؤثر على رسائل الأمان أو الفوترة أو الدعم."
                            : "Controls future recommendation emails and in-app alerts only. Security, billing, and support messages are unaffected."}
                        </CardDescription>
                      </div>
                      <Badge className={profile.recommendationNotifications.isDisabled ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800"}>
                        {profile.recommendationNotifications.isDisabled
                          ? (isRtl ? "متوقفة لهذا العميل" : "Disabled for Client")
                          : (isRtl ? "مسموحة عند تفعيل الخدمة" : "Allowed when service is active")}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <p className="text-xs leading-5 text-muted-foreground">
                      {isRtl
                        ? "السماح بالإشعارات لا يفعّل الاشتراك ولا يفك تجميده. لن تصل تنبيهات جديدة ما دامت الخدمة مجمّدة أو بانتظار التفعيل. راجع حالة الخدمة أعلاه."
                        : "Allowing notifications does not activate or unfreeze the subscription. New alerts remain blocked while the service is frozen or awaiting activation. Check the service status above."}
                    </p>
                    {profile.recommendationNotifications.control && (
                      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                        <p className="font-medium text-slate-900" dir="auto">{profile.recommendationNotifications.control.reason}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatDate(profile.recommendationNotifications.control.updatedAt, locale)}
                        </p>
                      </div>
                    )}
                    {!profile.user.isDeleted && !profile.user.isStaff && (
                      <Button
                        variant={profile.recommendationNotifications.isDisabled ? "outline" : "destructive"}
                        onClick={() => {
                          setNotificationReason("");
                          setNotificationDialogOpen(true);
                        }}
                      >
                        {profile.recommendationNotifications.isDisabled
                          ? <BellRing className="me-2 h-4 w-4" />
                          : <BellOff className="me-2 h-4 w-4" />}
                        {profile.recommendationNotifications.isDisabled
                          ? (isRtl ? "إعادة تفعيل الإشعارات" : "Enable Notifications")
                          : (isRtl ? "إيقاف الإشعارات لهذا العميل" : "Disable for This Client")}
                      </Button>
                    )}
                    <p className="text-xs leading-5 text-muted-foreground">
                      {isRtl
                        ? "يتطلب هذا الإجراء صلاحية يمنحها المسؤول. سيتم عزل الرسائل المنتظرة، لكن لا يمكن سحب رسالة قَبِلها مزود البريد بالفعل."
                        : "This action requires an admin-granted permission. Queued messages are quarantined, but a message already accepted by the email provider cannot be recalled."}
                    </p>
                  </CardContent>
                </Card>
              )}

              <Card className="border-emerald-100 bg-white/95">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FileCheck className="h-5 w-5 text-emerald-600" />
                    {isRtl ? "قبول الشروط والأحكام" : "Terms & Conditions Acceptance"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl
                      ? "أدلة الموافقة على مستوى الحساب، سواء تمت أثناء الطلب أو عبر بوابة الدخول."
                      : "Account-level evidence captured during checkout or through the login gate."}
                  </CardDescription>
                  <Button variant="outline" size="sm" className="mt-2 w-fit" disabled={profileRefreshing} onClick={() => refreshProfile()}>
                    {isRtl ? "تحديث سجل الموافقات" : "Refresh acceptance records"}
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className={`rounded-xl border px-4 py-3 ${currentTermsAccepted ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
                    {currentTermsAccepted
                      ? (isRtl ? `تم قبول النسخة الحالية ${CURRENT_TERMS_VERSION}` : `Current version ${CURRENT_TERMS_VERSION} accepted`)
                      : (isRtl ? `لم تُقبل النسخة الحالية ${CURRENT_TERMS_VERSION} — مطلوب قبولها لمتابعة الخدمات` : `Current version ${CURRENT_TERMS_VERSION} not accepted — acceptance required to continue services`)}
                    <p className="mt-1 text-xs">{isRtl ? "الموافقات السابقة محفوظة أدناه ولا تُعد موافقة على النسخة الجديدة." : "Earlier acceptances are preserved below and do not constitute consent to the new version."}</p>
                  </div>
                  {termsAcceptances.length === 0 ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-800">
                      {isRtl
                        ? "لا يوجد قبول شروط مثبت لهذا العميل. سيُطلب منه القبول الصريح عند تسجيل الدخول."
                        : "No evidenced terms acceptance exists. The client will be explicitly prompted at sign-in."}
                    </div>
                  ) : (
                    termsAcceptances.map((acceptance: any) => {
                      return (
                      <div key={acceptance.id} className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge className="bg-emerald-100 text-emerald-800">
                              {acceptance.termsVersion === CURRENT_TERMS_VERSION
                                ? (isRtl ? "تم قبول النسخة الحالية" : "Current version accepted")
                                : (isRtl ? "موافقة على نسخة سابقة" : "Historical acceptance")}
                            </Badge>
                            <Badge variant="outline">
                              {acceptance.source === "login_gate"
                                ? (isRtl ? "بوابة الدخول" : "Login gate")
                                : (isRtl ? "طلب شراء" : "Checkout")}
                            </Badge>
                            {acceptance.orderId && <Badge variant="outline">#{acceptance.orderId}</Badge>}
                            {acceptance.termsVersion && <Badge variant="outline">{acceptance.termsVersion}</Badge>}
                          </div>
                          <span className="text-xs font-medium text-emerald-900">
                            {formatLegalAcceptanceTime(acceptance.acceptedAt, language)} · {isRtl ? ACADEMY_TIME_LABEL_AR : ACADEMY_TIME_LABEL_EN}
                          </span>
                        </div>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <InfoLine
                            label={isRtl ? "مصدر الموافقة" : "Acceptance Source"}
                            value={acceptance.source === "login_gate" ? (isRtl ? "بوابة الدخول" : "Login gate") : (isRtl ? "طلب شراء" : "Checkout order")}
                          />
                          <InfoLine
                            label={isRtl ? "رقم الطلب" : "Order ID"}
                            value={acceptance.orderId ? `#${acceptance.orderId}` : "-"}
                          />
                          <InfoLine
                            label={isRtl ? "عنوان IP" : "IP Address"}
                            value={acceptance.ipAddress || "-"}
                          />
                          <InfoLine
                            label={isRtl ? "المتصفح/الجهاز" : "Browser/Device"}
                            value={acceptance.userAgent || "-"}
                          />
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <LegalDocumentLinks version={acceptance.termsVersion} language={language} />
                        </div>
                      </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>

              <Card className="border-amber-200 bg-white/95">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ShieldAlert className="h-5 w-5 text-amber-600" />
                    {isRtl ? "جاهزية الترحيل" : "Migration Health"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl
                      ? "ملخص سريع لما إذا كان العميل جاهزاً للدخول والوصول، وما هي الخطوة التالية لفريق الدعم."
                      : "A quick summary of login and access readiness, plus the next support action for this client."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
                    <p className="font-medium">{isRtl ? "الترتيب المعتمد" : "Approved Order"}</p>
                    <p className="mt-1 text-xs leading-6 text-amber-800">
                      {isRtl
                        ? "المسار الصحيح للعملاء المرحّلين هو: المفتاح أولاً، ثم تخطي الوسيط فقط إذا كان العميل أنهى خطوات الوسيط خارج الموقع، ثم التأكد من لوحة الطالب والملفات وLexAI والتوصيات. تخطي الدورة يحدّث حالة الدورة فقط ويحافظ على التقدم الحقيقي."
                        : "The correct path for migrated clients is: key first, then broker skip only if the client already completed broker steps outside the site, then verify the dashboard, documents, LexAI, and Recommendations. Course skip only updates the course status and preserves real progress."}
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <InfoLine
                      icon={<Mail className="h-4 w-4 text-emerald-600" />}
                      label={isRtl ? "وضع الدخول" : "Login Mode"}
                      value={getLoginSecurityModeLabel(profile.user.loginSecurityMode, isRtl)}
                    />
                    <InfoLine
                      icon={<UserRound className="h-4 w-4 text-emerald-600" />}
                      label={isRtl ? "مصدر الحساب" : "Account Source"}
                      value={getUserTypeLabel(profile.user.userType, profile.user.isStaff, isRtl)}
                    />
                    <InfoLine
                      icon={<Package className="h-4 w-4 text-emerald-600" />}
                      label={isRtl ? "مفاتيح الباقات" : "Package Keys"}
                      value={isRtl
                        ? `${keySummary.activatedPackageKeys} مفعّل من ${keySummary.assignedPackageKeys}`
                        : `${keySummary.activatedPackageKeys} of ${keySummary.assignedPackageKeys} activated`}
                    />
                    <InfoLine
                      icon={<Clock3 className="h-4 w-4 text-emerald-600" />}
                      label={isRtl ? "آخر تفعيل مفتاح" : "Latest Key Activation"}
                      value={formatDate(keySummary.latestActivatedAt, locale, false)}
                    />
                    <InfoLine
                      icon={<ShieldCheck className="h-4 w-4 text-emerald-600" />}
                      label={isRtl ? "مصدر التفعيل" : "Activation Source"}
                      value={keySummary.latestActivationSource === 'order'
                        ? (isRtl ? `طلب معتمد${keySummary.latestOrderId ? ` #${keySummary.latestOrderId}` : ''}` : `Approved order${keySummary.latestOrderId ? ` #${keySummary.latestOrderId}` : ''}`)
                        : keySummary.latestActivationSource === 'manual'
                          ? (isRtl ? 'إصدار يدوي معتمد' : 'Approved manual issuance')
                          : (isRtl ? 'لا يوجد تفعيل' : 'No activation')}
                    />
                  </div>

                  <div className="space-y-2">
                    {migrationChecks.map((item, index) => (
                      <div key={`${item.title}-${index}`} className={`rounded-xl border px-3 py-3 ${getMigrationToneClasses(item.tone)}`}>
                        <p className="text-sm font-semibold">{item.title}</p>
                        <p className="mt-1 text-xs leading-5 opacity-90">{item.detail}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="border-teal-100 bg-white/95">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <MessageSquare className="h-5 w-5 text-teal-600" />
                    {isRtl ? "الدعم المرتبط" : "Linked Support"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl ? "آخر محادثة دعم مرتبطة بهذا العميل." : "The most recent support thread for this client."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {profile.supportConversation ? (
                    <>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant="outline">#{profile.supportConversation.id}</Badge>
                        <Badge className={profile.supportConversation.status === "open" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}>
                          {profile.supportConversation.status === "open"
                            ? (isRtl ? "مفتوحة" : "Open")
                            : (isRtl ? "مغلقة" : "Closed")}
                        </Badge>
                        {profile.supportConversation.needsHuman && (
                          <Badge className="bg-amber-100 text-amber-800">
                            <ShieldAlert className="me-1 h-3.5 w-3.5" />
                            {isRtl ? "بحاجة رد بشري" : "Needs Human"}
                          </Badge>
                        )}
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <InfoLine label={isRtl ? "آخر تحديث" : "Last Updated"} value={formatDate(profile.supportConversation.updatedAt, locale)} />
                        <InfoLine label={isRtl ? "أغلق في" : "Closed At"} value={formatDate(profile.supportConversation.closedAt, locale)} />
                      </div>
                    </>
                  ) : (
                    <p className="text-muted-foreground">
                      {isRtl ? "لا توجد محادثة دعم مرتبطة بهذا العميل حالياً." : "There is no linked support conversation for this client right now."}
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card className="border-amber-100 bg-white/95">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ExternalLink className="h-5 w-5 text-amber-600" />
                    {isRtl ? "إجراءات سريعة" : "Quick Actions"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2 sm:grid-cols-2">
                  <Button onClick={openLexai} className="bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:from-emerald-600 hover:to-teal-700">
                    <Bot className="me-2 h-4 w-4" />
                    {isRtl ? "فتح مساحة LexAI" : "Open LexAI Workspace"}
                  </Button>
                  <Button variant="outline" onClick={openSupport} disabled={!profile.supportConversation}>
                    <MessageSquare className="me-2 h-4 w-4" />
                    {isRtl ? "فتح الدعم" : "Open Support"}
                  </Button>
                </CardContent>
              </Card>

              <Card className="border-emerald-100 bg-white/95">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Clock3 className="h-5 w-5 text-emerald-600" />
                    {isRtl ? "السجل الزمني" : "Timeline"}
                  </CardTitle>
                  <CardDescription>
                    {isRtl ? "التفعيل والتسجيل والأحداث التعليمية المرتبطة بالعميل." : "Activation, enrollment, and learning events tied to the client."}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {!profile.permissions.canViewTimeline ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                      {isRtl
                        ? "عرض السجل الزمني يحتاج صلاحية مشاهدة التقدم. بقية سياق الخدمة ما زال متاحاً لك هنا."
                        : "Viewing the timeline requires the View Progress permission. The rest of the service context is still available here."}
                    </div>
                  ) : profile.timeline.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {isRtl ? "لا توجد أحداث زمنية بعد." : "No timeline events yet."}
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {profile.timeline.map((event: any, index: number) => (
                        <div key={`${event.type}-${event.date}-${index}`} className="relative ps-5">
                          <span className="absolute start-0 top-2 h-2.5 w-2.5 rounded-full bg-emerald-500" />
                          <p className="text-sm font-medium">{isRtl ? event.labelAr : event.labelEn}</p>
                          {event.details && <p className="mt-1 text-xs text-muted-foreground whitespace-pre-wrap">{event.details}</p>}
                          <p className="mt-1 text-xs text-muted-foreground">{formatDate(event.date, locale)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </ScrollArea>
        )}
      </SheetContent>
    </Sheet>

    <Dialog open={blockDialogOpen} onOpenChange={(nextOpen) => !blockMutation.isPending && setBlockDialogOpen(nextOpen)}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto" closeLabel={isRtl ? "إغلاق" : "Close"} dir={isRtl ? "rtl" : "ltr"}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Ban className="h-5 w-5 text-rose-600" />
            {isRtl ? "تقييد دخول الحساب" : "Restrict Account Login"}
          </DialogTitle>
          <DialogDescription>
            {isRtl
              ? "سيُرفض تسجيل الدخول بكلمة المرور أو رمز البريد، وستتوقف الجلسات الحالية عند الطلب التالي. حدّد بشكل مستقل إن كنت تريد تسجيل استرداد أو إيقاف الخدمات."
              : "Password and email-code login will be rejected, and existing sessions stop on their next request. Decide separately whether to record a refund or deactivate services."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <div className="space-y-2">
            <Label htmlFor="account-block-reason">{isRtl ? "سبب تقييد الدخول *" : "Restriction reason *"}</Label>
            <Textarea
              id="account-block-reason"
              dir="auto"
              maxLength={1000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={isRtl ? "اكتب السبب الذي سيظهر في سجل الإدارة والدعم..." : "Enter the reason shown in the admin/support audit trail..."}
            />
          </div>

          {profile?.permissions.canRecordFinancialRefund && <div className="rounded-2xl border border-slate-200 p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <Checkbox checked={recordRefund} onCheckedChange={(checked) => setRecordRefund(checked === true)} />
              <span>
                <span className="block text-sm font-semibold">{isRtl ? "تسجيل استرداد مالي الآن" : "Record a financial refund now"}</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {isRtl ? "جميع المبالغ بالشيكل. ستبقى عملية البيع الأصلية محفوظة ويُخصم الاسترداد من صافي الدخل." : "All amounts are in ILS. The original sale remains preserved and the refund reduces net income."}
                </span>
              </span>
            </label>

            {recordRefund && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="refund-sale">{isRtl ? "عملية البيع" : "Sale"}</Label>
                  <select
                    id="refund-sale"
                    value={selectedSaleId}
                    onChange={(event) => changeSelectedSale(event.target.value)}
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  >
                    <option value="">{isRtl ? "اختر عملية بيع مفعّلة" : "Select an activated sale"}</option>
                    {refundableSales.map((sale: any) => (
                      <option key={sale.registrationKeyId} value={sale.registrationKeyId}>
                        {`${isRtl ? sale.packageNameAr : sale.packageName} · ${isRtl ? "مفتاح" : "Key"} #${sale.registrationKeyId}${sale.orderId ? ` · ${isRtl ? "طلب" : "Order"} #${sale.orderId}` : ""} · ${formatAdminCurrencyFromIls(sale.remainingRefundableIls, language)} ${isRtl ? "متاح" : "available"}`}
                      </option>
                    ))}
                  </select>
                  {refundableSales.length === 0 && (
                    <p className="text-xs text-rose-700">{isRtl ? "لا توجد عملية بيع مفعّلة لها مبلغ متبقٍ للاسترداد." : "No activated sale has a remaining refundable ILS amount."}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="refund-amount">{isRtl ? "المبلغ المسترد (₪)" : "Refund Amount (₪)"}</Label>
                  <Input
                    id="refund-amount"
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.01"
                    max={selectedSale?.remainingRefundableIls}
                    value={refundAmountIls}
                    onChange={(event) => setRefundAmountIls(event.target.value)}
                  />
                  {selectedSale && (
                    <p className="text-xs text-muted-foreground">
                      {isRtl ? "الحد المتبقي:" : "Remaining limit:"} {formatAdminCurrencyFromIls(selectedSale.remainingRefundableIls, language)}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="refund-method">{isRtl ? "طريقة الاسترداد" : "Refund Method"}</Label>
                  <select
                    id="refund-method"
                    value={refundMethod}
                    onChange={(event) => setRefundMethod(event.target.value as typeof refundMethod)}
                    className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                  >
                    <option value="bank_transfer">{isRtl ? "حوالة بنكية" : "Bank Transfer"}</option>
                    <option value="cash">{isRtl ? "نقداً" : "Cash"}</option>
                    <option value="other">{isRtl ? "أخرى" : "Other"}</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="refund-date">{isRtl ? "تاريخ ووقت الاسترداد" : "Refund Date & Time"}</Label>
                  <Input id="refund-date" type="datetime-local" value={refundedAt} onChange={(event) => setRefundedAt(event.target.value)} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="refund-reference">{isRtl ? "مرجع الحوالة أو ملاحظة" : "Transfer Reference or Note"}</Label>
                  <Input id="refund-reference" dir="auto" maxLength={255} value={refundReference} onChange={(event) => setRefundReference(event.target.value)} />
                </div>
              </div>
            )}
          </div>}

          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <Checkbox checked={deactivateServices} onCheckedChange={(checked) => setDeactivateServices(checked === true)} />
              <span>
                <span className="block text-sm font-semibold text-amber-950">{isRtl ? "إيقاف الباقة والخدمات الحالية أيضاً" : "Also deactivate current package and services"}</span>
                <span className="mt-1 block text-xs leading-5 text-amber-800">
                  {isRtl ? "يشمل الباقة والدورة وLexAI والتوصيات. إلغاء تقييد الدخول لاحقاً لا يعيد هذه الخدمات تلقائياً." : "Includes package, course, LexAI, and Recommendations. Restoring login later does not reactivate these services automatically."}
                </span>
              </span>
            </label>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={blockMutation.isPending} onClick={() => setBlockDialogOpen(false)}>
            {isRtl ? "إلغاء" : "Cancel"}
          </Button>
          <Button variant="destructive" disabled={blockMutation.isPending} onClick={submitBlock}>
            {blockMutation.isPending ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Ban className="me-2 h-4 w-4" />}
            {isRtl ? "تأكيد وتسجيل القرار" : "Confirm & Audit Decision"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog open={restoreDialogOpen} onOpenChange={(nextOpen) => !restoreMutation.isPending && setRestoreDialogOpen(nextOpen)}>
      <DialogContent className="max-w-lg" closeLabel={isRtl ? "إغلاق" : "Close"} dir={isRtl ? "rtl" : "ltr"}>
        <DialogHeader>
          <DialogTitle>{isRtl ? "السماح بالدخول مجدداً" : "Restore Account Login"}</DialogTitle>
          <DialogDescription>
            {isRtl ? "هذا يعيد تسجيل الدخول فقط. لا يلغي الاستردادات ولا يعيد الخدمات التي أوقفت سابقاً." : "This restores login only. It does not reverse refunds or reactivate previously deactivated services."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-2">
          <Label htmlFor="account-restore-reason">{isRtl ? "سبب إعادة الدخول *" : "Restore reason *"}</Label>
          <Textarea id="account-restore-reason" dir="auto" maxLength={1000} value={restoreReason} onChange={(event) => setRestoreReason(event.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={restoreMutation.isPending} onClick={() => setRestoreDialogOpen(false)}>{isRtl ? "إلغاء" : "Cancel"}</Button>
          <Button disabled={restoreMutation.isPending} onClick={submitRestore}>
            {restoreMutation.isPending ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Undo2 className="me-2 h-4 w-4" />}
            {isRtl ? "السماح بالدخول" : "Restore Login"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog open={notificationDialogOpen} onOpenChange={(nextOpen) => !notificationMutation.isPending && setNotificationDialogOpen(nextOpen)}>
      <DialogContent className="max-w-lg" closeLabel={isRtl ? "إغلاق" : "Close"} dir={isRtl ? "rtl" : "ltr"}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {profile?.recommendationNotifications?.isDisabled
              ? <BellRing className="h-5 w-5 text-emerald-600" />
              : <BellOff className="h-5 w-5 text-amber-700" />}
            {profile?.recommendationNotifications?.isDisabled
              ? (isRtl ? "إعادة تفعيل إشعارات التوصيات" : "Enable Recommendation Notifications")
              : (isRtl ? "إيقاف إشعارات التوصيات" : "Disable Recommendation Notifications")}
          </DialogTitle>
          <DialogDescription>
            {profile?.recommendationNotifications?.isDisabled
              ? (isRtl ? "ستصل التنبيهات المستقبلية فقط إذا كان اشتراك التوصيات نشطاً وغير مجمّد أو منتهي." : "Future alerts will resume only while the recommendation subscription is active, unfrozen, and unexpired.")
              : (isRtl ? "سيتم منع رسائل وتنبيهات التوصيات المستقبلية وعزل الرسائل المنتظرة. لن تتأثر رسائل الأمان أو الفوترة أو الدعم." : "Future recommendation emails and alerts will be blocked and queued deliveries quarantined. Security, billing, and support messages remain enabled.")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-2">
          <Label htmlFor="notification-control-reason">{isRtl ? "سبب القرار *" : "Decision reason *"}</Label>
          <Textarea
            id="notification-control-reason"
            dir="auto"
            maxLength={1000}
            value={notificationReason}
            onChange={(event) => setNotificationReason(event.target.value)}
            placeholder={isRtl ? "اكتب السبب الذي سيظهر في سجل التدقيق..." : "Enter the reason shown in the audit trail..."}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={notificationMutation.isPending} onClick={() => setNotificationDialogOpen(false)}>
            {isRtl ? "إلغاء" : "Cancel"}
          </Button>
          <Button
            variant={profile?.recommendationNotifications?.isDisabled ? "default" : "destructive"}
            disabled={notificationMutation.isPending}
            onClick={submitNotificationDecision}
          >
            {notificationMutation.isPending
              ? <Loader2 className="me-2 h-4 w-4 animate-spin" />
              : profile?.recommendationNotifications?.isDisabled
                ? <BellRing className="me-2 h-4 w-4" />
                : <BellOff className="me-2 h-4 w-4" />}
            {profile?.recommendationNotifications?.isDisabled
              ? (isRtl ? "تفعيل وتسجيل القرار" : "Enable & Audit")
              : (isRtl ? "إيقاف وتسجيل القرار" : "Disable & Audit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}

function InfoLine({
  icon,
  label,
  value,
}: {
  icon?: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon}
        <span>{label}</span>
      </div>
      <p className="mt-1 text-sm font-medium text-slate-800">{value}</p>
    </div>
  );
}

function ServiceCard({ icon, title, subscription, isRtl, loginBlocked }: {
  icon: ReactNode;
  title: string;
  subscription?: ServiceStatusSnapshot | null;
  isRtl: boolean;
  loginBlocked: boolean;
}) {
  return (
    <Card className="min-w-0 border-emerald-100 bg-white/95">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">{icon}{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <TimedServiceStatus subscription={subscription} isRtl={isRtl} loginBlocked={loginBlocked} />
      </CardContent>
    </Card>
  );
}
