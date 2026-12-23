import { useBudgetedPoll } from "@/hooks/useBudgetedPoll";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEngagementTracker } from "@/_core/hooks/useEngagementTracker";
import { trpc } from "@/lib/trpc";
import { keepPreviousData } from "@tanstack/react-query";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatPendingActivationDate, getPendingActivationDaysLeft, getPendingActivationWindow } from "@/lib/pendingActivation";
import { toast } from "sonner";
import { ArrowUpRight, Clock3, Copy, Flame, Heart, Rocket, ThumbsUp, Frown, Bell, BellOff, TrendingUp, BookOpen, MessageSquare, Building2, Megaphone, CheckCircle2 } from "lucide-react";
import ClientLayout from "@/components/ClientLayout";
import ClientGuideHelpButton from '@/components/ClientGuideHelpButton';
import { useLanguage } from "@/contexts/LanguageContext";
import { buildRecommendationThreads, groupRecommendationThreadsByDay } from "@/lib/recommendationThreads";
import { Link, useLocation } from "wouter";

const ARCHIVED_THREADS_PER_PAGE = 8;
const CLIENT_RECOMMENDATION_OPEN_THREADS_REFRESH_MS = 60_000;

const reactionIcons = {
  like: <ThumbsUp className="h-4 w-4" />,
  love: <Heart className="h-4 w-4" />,
  sad: <Frown className="h-4 w-4" />,
  fire: <Flame className="h-4 w-4" />,
  rocket: <Rocket className="h-4 w-4" />,
};

function getNumericCopyItems(message: any, t: (key: string) => string) {
  return [
    { key: 'entry', label: t('rec.copyEntry'), value: message.entryPrice },
    { key: 'sl', label: t('rec.copySL'), value: message.stopLoss },
    { key: 'tp1', label: t('rec.copyTP1'), value: message.takeProfit1 },
    { key: 'tp2', label: t('rec.copyTP2'), value: message.takeProfit2 },
    { key: 'tp3', label: t('rec.copyTP3'), value: message.takeProfit3 },
  ].filter((item) => !!item.value);
}

function formatCountdown(target: unknown, now: number) {
  const timestamp = new Date(target as string).getTime();
  if (Number.isNaN(timestamp)) return null;
  const totalSeconds = Math.max(0, Math.ceil((timestamp - now) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function getMessageTypeLabel(type: string, isArabic: boolean) {
  if (type === "result") return isArabic ? "نتيجة" : "Result";
  if (type === "update") return isArabic ? "رد" : "Reply";
  if (type === "alert") return isArabic ? "تنبيه" : "Alert";
  return isArabic ? "توصية" : "Recommendation";
}

function getMessageTypeClass(type: string) {
  if (type === "result") return "border-teal-300 text-teal-700 dark:text-teal-300";
  if (type === "update") return "border-amber-300 text-amber-700 dark:text-amber-300";
  if (type === "alert") return "border-emerald-300 text-emerald-700 dark:text-emerald-300";
  return "border-emerald-300 text-emerald-700 dark:text-emerald-400";
}

function formatMessageTimestamp(value: unknown, language: string) {
  if (!value) return "-";
  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) return "-";
  return parsed.toLocaleString(language === "ar" ? "ar-EG" : "en-US");
}

function getThreadContainerClass(paletteIndex: number) {
  return paletteIndex % 2 === 0
    ? "border-slate-200 bg-gradient-to-b from-white to-slate-50/80 shadow-[0_16px_40px_rgba(15,23,42,0.06)]"
    : "border-slate-300 bg-gradient-to-b from-slate-50 to-white shadow-[0_18px_42px_rgba(15,23,42,0.08)]";
}

function getThreadHeaderStripClass(paletteIndex: number) {
  return paletteIndex % 2 === 0
    ? "border-slate-200 bg-slate-50/95"
    : "border-slate-200 bg-white/95";
}

function getThreadRootPanelClass(paletteIndex: number) {
  return paletteIndex % 2 === 0
    ? "border-slate-200 bg-white/90"
    : "border-slate-200 bg-white/75";
}

function getThreadLaneClass(paletteIndex: number) {
  return paletteIndex % 2 === 0
    ? "border-slate-200"
    : "border-slate-300/90";
}

function getThreadChildPanelClass(type: string, paletteIndex: number) {
  if (type === "result") {
    return paletteIndex % 2 === 0
      ? "border-teal-200 bg-teal-50/85 dark:border-teal-800/40 dark:bg-teal-900/10"
      : "border-teal-200 bg-teal-100/65 dark:border-teal-800/40 dark:bg-teal-900/15";
  }

  return paletteIndex % 2 === 0
    ? "border-amber-200 bg-amber-50/85 dark:border-amber-800/40 dark:bg-amber-900/10"
    : "border-amber-200 bg-amber-100/65 dark:border-amber-800/40 dark:bg-amber-900/15";
}

function getThreadFollowUpLabel(count: number, isArabic: boolean) {
  if (isArabic) {
    return `${count} ${count === 1 ? "متابعة" : "متابعات"}`;
  }

  return `${count} ${count === 1 ? "follow-up" : "follow-ups"}`;
}

function parseThreadActionFromUrl() {
  if (typeof window === "undefined") return null;

  const params = new URLSearchParams(window.location.search);
  const threadAction = params.get("threadAction");
  const threadId = Number(params.get("threadId"));

  if (threadAction !== "unfollow" || !Number.isInteger(threadId) || threadId <= 0) {
    return null;
  }

  return { threadRootMessageId: threadId };
}

function parseArchivePageFromUrl() {
  if (typeof window === "undefined") return 1;

  const params = new URLSearchParams(window.location.search);
  const page = Number(params.get("archivePage"));
  return Number.isInteger(page) && page > 0 ? page : 1;
}

function writeArchivePageToUrl(page: number) {
  if (typeof window === "undefined") return;

  const params = new URLSearchParams(window.location.search);
  if (page <= 1) {
    params.delete("archivePage");
  } else {
    params.set("archivePage", String(page));
  }

  const nextSearch = params.toString();
  const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`;
  window.history.pushState({}, "", nextUrl);
}

export default function Recommendations() {
  const { user } = useAuth();
  const { track } = useEngagementTracker();
  const { t, language } = useLanguage();
  const utils = trpc.useUtils();
  const [location] = useLocation();
  const [now, setNow] = useState(() => Date.now());
  const [pendingThreadAction, setPendingThreadAction] = useState(() => parseThreadActionFromUrl());
  const [archivePage, setArchivePageState] = useState(() => parseArchivePageFromUrl());
  const recommendationFeedTopRef = useRef<HTMLDivElement | null>(null);
  const previousArchivePageRef = useRef(archivePage);
  const [isPageVisible, setIsPageVisible] = useState(
    () =>
      typeof document === "undefined" || document.visibilityState === "visible"
  );
  const wasPageVisibleRef = useRef(isPageVisible);
  const scrollRecommendationFeedToTop = useCallback(() => {
    window.requestAnimationFrame(() => {
      recommendationFeedTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);
  const setArchivePage = useCallback((nextPage: number | ((currentPage: number) => number)) => {
    setArchivePageState((currentPage) => {
      const resolvedPage = typeof nextPage === "function" ? nextPage(currentPage) : nextPage;
      const safePage = Number.isInteger(resolvedPage) && resolvedPage > 0 ? resolvedPage : 1;
      writeArchivePageToUrl(safePage);
      return safePage;
    });
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsPageVisible(document.visibilityState === "visible");
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  const { data: me, isLoading: meLoading } = trpc.recommendations.me.useQuery();
  const canRead = !!me && (me.hasSubscription || me.canPublish);
  const { data: activationStatus } = trpc.subscriptions.activationStatus.useQuery(undefined, {
    enabled: !!user,
  });
  const { data: serviceAccessSummary, isLoading: serviceAccessLoading } = trpc.subscriptions.serviceAccessSummary.useQuery(undefined, {
    enabled: !!user,
  });
  const { data: onboardingStatus } = trpc.onboarding.isComplete.useQuery(undefined, {
    enabled: !!user,
  });
  // Recommendations remain live while the eligible client is watching the
  // page, but hidden/logged-out tabs must not keep charging the D1 hot path.
  // Reactions and mute actions below still invalidate this feed immediately.
  const {
    data: openThreadFeed = [],
    isLoading: openThreadFeedLoading,
    refetch: refetchOpenThreadFeed,
  } = trpc.recommendations.openThreads.useQuery(undefined, {
    enabled: canRead,
    refetchInterval:
      canRead && isPageVisible
        ? CLIENT_RECOMMENDATION_OPEN_THREADS_REFRESH_MS
        : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    const wasVisible = wasPageVisibleRef.current;
    wasPageVisibleRef.current = isPageVisible;
    if (!wasVisible && isPageVisible && canRead) {
      void refetchOpenThreadFeed();
    }
  }, [canRead, isPageVisible, refetchOpenThreadFeed]);
  const archiveOffset = (archivePage - 1) * ARCHIVED_THREADS_PER_PAGE;
  const {
    data: archivedThreadFeed,
    isLoading: archivedThreadFeedLoading,
    isFetching: archivedThreadFeedFetching,
    error: archivedThreadFeedError,
  } = trpc.recommendations.threadMessages.useQuery(
    { status: 'closed', limit: ARCHIVED_THREADS_PER_PAGE, offset: archiveOffset },
    {
      enabled: !!me && (me.hasSubscription || me.canPublish),
      placeholderData: keepPreviousData,
    }
  );
  const { data: activeAlerts = [], refetch: refetchAlerts } = trpc.recommendations.activeAlerts.useQuery(undefined, {
    enabled: canRead && isPageVisible,
    refetchInterval: false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: "always",
  });

  useBudgetedPoll(canRead && isPageVisible, activeAlerts.length > 0, refetchAlerts);

  // Publishing updates the session after the message is saved. Fetch the
  // full feed on a change, retaining the minute fallback for other edits.
  const sessionRevision = activeAlerts
    .filter(alert => alert.updatedAt !== alert.notifiedAt)
    .map(alert => [alert.id, alert.updatedAt].join(":")).join("|");
  const lastRevision = useRef("");
  useEffect(() => {
    if (!canRead || !isPageVisible || sessionRevision === lastRevision.current) return;
    lastRevision.current = sessionRevision;
    if (sessionRevision) void refetchOpenThreadFeed();
  }, [canRead, isPageVisible, sessionRevision, refetchOpenThreadFeed]);

  const reactMutation = trpc.recommendations.react.useMutation({
    onSuccess: () => {
      void utils.recommendations.openThreads.invalidate();
      void utils.recommendations.threadMessages.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const muteThreadMutation = trpc.recommendations.muteThread.useMutation({
    onSuccess: (result) => {
      toast.success(result.alreadyMuted ? t('rec.toastThreadAlreadyMuted') : t('rec.toastThreadMuted'));
      setPendingThreadAction(null);
      void utils.recommendations.openThreads.invalidate();
      void utils.recommendations.threadMessages.invalidate();
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        params.delete('threadAction');
        params.delete('threadId');
        const nextSearch = params.toString();
        window.history.replaceState({}, '', `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`);
      }
    },
    onError: () => toast.error(t('rec.toastThreadActionFailed')),
  });
  const unmuteThreadMutation = trpc.recommendations.unmuteThread.useMutation({
    onSuccess: () => {
      toast.success(t('rec.toastThreadUnmuted'));
      void utils.recommendations.openThreads.invalidate();
      void utils.recommendations.threadMessages.invalidate();
    },
    onError: () => toast.error(t('rec.toastThreadActionFailed')),
  });

  const canManageThreadNotifications = !!me?.hasSubscription;
  const isFrozenRec = !!me && !me.hasSubscription && !me.canPublish && me.isFrozen;
  const recommendationAccess = serviceAccessSummary?.recommendation;
  const isArabic = language === 'ar';
  const { studyPeriodDays, entitlementDays } = getPendingActivationWindow(activationStatus);
  const activationDeadline = formatPendingActivationDate(activationStatus?.maxActivationDate, isArabic);
  const activationDaysLeft = getPendingActivationDaysLeft(activationStatus?.maxActivationDate);
  const remainingDays = useMemo(() => {
    if (!me?.subscription?.endDate) return 0;
    const end = new Date(me.subscription.endDate);
    if (Number.isNaN(end.getTime())) return 0;
    const diff = end.getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }, [me?.subscription?.endDate]);

  const openThreads = useMemo(() => buildRecommendationThreads(openThreadFeed), [openThreadFeed]);
  const archivedThreads = useMemo(() => buildRecommendationThreads(archivedThreadFeed?.messages ?? []), [archivedThreadFeed?.messages]);
  const archivedTotal = archivedThreadFeed?.total ?? 0;
  const totalArchivePages = archivedThreadFeed
    ? Math.max(1, Math.ceil(archivedTotal / ARCHIVED_THREADS_PER_PAGE))
    : Math.max(1, archivePage);
  const feedLoading = openThreadFeedLoading || archivedThreadFeedLoading;
  const visibleThreads = useMemo(
    () => archivePage === 1 ? [...openThreads, ...archivedThreads] : archivedThreads,
    [archivePage, archivedThreads, openThreads],
  );
  const threadGroups = useMemo(() => groupRecommendationThreadsByDay(visibleThreads, language), [visibleThreads, language]);
  const pendingThreadAlreadyMuted = !!pendingThreadAction && [...openThreads, ...archivedThreads].some(
    (thread) => thread.root.id === pendingThreadAction.threadRootMessageId && !!thread.root.isThreadMuted,
  );
  const archivePageNumbers = useMemo(() => {
    const pages = new Set<number>([1, totalArchivePages, archivePage - 1, archivePage, archivePage + 1]);
    return Array.from(pages)
      .filter((page) => page >= 1 && page <= totalArchivePages)
      .sort((left, right) => left - right);
  }, [archivePage, totalArchivePages]);

  const preparationAlerts = useMemo(() => {
    return activeAlerts.filter((alert: any) => {
      const notifiedAt = new Date(alert.notifiedAt).getTime();
      const updatedAt = new Date(alert.updatedAt).getTime();

      if (Number.isNaN(notifiedAt) || Number.isNaN(updatedAt)) {
        return true;
      }

      return updatedAt <= notifiedAt;
    });
  }, [activeAlerts]);

  useEffect(() => {
    if (!canRead || activeAlerts.length === 0) return;
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, [activeAlerts.length, canRead]);

  useEffect(() => {
    if (!canRead) return;

    track({
      eventType: "recommendation_view",
      entityType: "feature",
      metadata: { path: location },
    });
  }, [canRead, location, track]);

  useEffect(() => {
    setPendingThreadAction(parseThreadActionFromUrl());
  }, [location]);

  useEffect(() => {
    if (previousArchivePageRef.current !== archivePage) {
      previousArchivePageRef.current = archivePage;
      scrollRecommendationFeedToTop();
    }
  }, [archivePage, scrollRecommendationFeedToTop]);

  useEffect(() => {
    const syncArchivePageFromUrl = () => {
      setArchivePageState(parseArchivePageFromUrl());
    };

    window.addEventListener("popstate", syncArchivePageFromUrl);
    return () => window.removeEventListener("popstate", syncArchivePageFromUrl);
  }, []);

  useEffect(() => {
    if (archivedThreadFeed && archivePage > totalArchivePages) {
      setArchivePage(totalArchivePages);
    }
  }, [archivePage, archivedThreadFeed, totalArchivePages]);

  const copyNumericValue = (value: string) => {
    navigator.clipboard.writeText(String(value));
    toast.success(t('rec.toastCopied'));
  };

  const clearPendingThreadAction = () => {
    setPendingThreadAction(null);
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    params.delete('threadAction');
    params.delete('threadId');
    const nextSearch = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`);
  };

  const handleThreadMuteToggle = (threadRootMessageId: number, isThreadMuted: boolean) => {
    if (isThreadMuted) {
      unmuteThreadMutation.mutate({ threadRootMessageId });
      return;
    }

    muteThreadMutation.mutate({ threadRootMessageId });
  };

  if (meLoading || serviceAccessLoading) {
    return (
      <ClientLayout>
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[var(--color-xf-cream)]">
        <p className="text-muted-foreground">{language === 'ar' ? 'جاري التحميل...' : 'Loading...'}</p>
      </div>
      </ClientLayout>
    );
  }

  // Full-screen paywall — matches LexAI style
  if (!canRead) {
    // Frozen subscription — show specific frozen message
    if (isFrozenRec) {
      const frozenUntil = me?.frozenUntil;
      const frozenDate = frozenUntil ? new Date(frozenUntil).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US') : null;
      return (
        <ClientLayout>
        <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[var(--color-xf-cream)]">
          <Card className="max-w-lg mx-4">
            <CardHeader className="text-center">
              <div className="mx-auto w-16 h-16 bg-gradient-to-br from-amber-400 to-amber-500 rounded-full flex items-center justify-center mb-4">
                <TrendingUp className="h-8 w-8 text-white" />
              </div>
              <CardTitle className="text-2xl">
                {language === 'ar' ? 'اشتراك التوصيات مُجمّد مؤقتاً' : 'Recommendations Subscription Frozen'}
              </CardTitle>
              <CardDescription className="text-base mt-2">
                {language === 'ar'
                  ? 'تم تجميد اشتراكك مؤقتاً. سيتم استئنافه تلقائياً عند انتهاء فترة التجميد.'
                  : 'Your subscription is temporarily frozen. It will resume automatically when the freeze period ends.'}
              </CardDescription>
              {frozenDate && (
                <p className="text-sm font-medium text-amber-700 mt-3">
                  {language === 'ar' ? `ينتهي التجميد في: ${frozenDate}` : `Frozen until: ${frozenDate}`}
                </p>
              )}
            </CardHeader>
            <CardContent>
              <Link href="/support">
                <Button variant="outline" className="w-full">
                  {language === 'ar' ? 'تواصل مع الدعم' : 'Contact Support'}
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
        </ClientLayout>
      );
    }

    if (recommendationAccess?.status === 'expired') {
      return (
        <ClientLayout>
        <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[var(--color-xf-cream)]">
          <Card className="max-w-2xl w-full mx-4">
            <CardHeader className="text-center">
              <div className="mx-auto w-16 h-16 bg-gradient-to-br from-amber-500 to-orange-500 rounded-full flex items-center justify-center mb-4">
                <TrendingUp className="h-8 w-8 text-white" />
              </div>
              <CardTitle className="text-3xl">
                {language === 'ar' ? 'انتهت صلاحية قروب التوصيات' : 'Your Recommendations Access Expired'}
              </CardTitle>
              <CardDescription className="text-lg leading-8">
                {language === 'ar'
                  ? 'الدورة التعليمية ما زالت متاحة لك، لكن صلاحية قروب التوصيات انتهت وتحتاج الآن إلى مفتاح تجديد جديد لاستعادة التنبيهات والمتابعات.'
                  : 'Your course access is still available, but your Recommendations access ended and now needs a new renewal key to restore alerts and follow-ups.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Link href="/activate-key">
                <Button className="w-full bg-amber-600 hover:bg-amber-700" size="lg">
                  {language === 'ar' ? 'أدخل مفتاح تجديد التوصيات' : 'Enter Recommendations Renewal Key'}
                </Button>
              </Link>
              <Link href="/my-packages?focus=renewal">
                <Button variant="outline" className="w-full" size="lg">
                  {language === 'ar' ? 'عرض حالة التجديد في باقتي' : 'View Renewal Status in My Package'}
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
        </ClientLayout>
      );
    }

    // Pending activation — student is still inside the learning window
    if (activationStatus?.hasPending) {
      return (
        <ClientLayout>
        <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[var(--color-xf-cream)]">
          <Card className="max-w-lg mx-4">
            <CardHeader className="text-center">
              <div className="mx-auto w-16 h-16 bg-gradient-to-br from-emerald-400 to-emerald-500 rounded-full flex items-center justify-center mb-4">
                <BookOpen className="h-8 w-8 text-white" />
              </div>
              <CardTitle className="text-2xl">
                {isArabic ? 'فترة تعلم قروب التوصيات ما زالت فعالة' : 'Your Recommendations Learning Window Is Active'}
              </CardTitle>
              <CardDescription className="text-base mt-2">
                {isArabic
                  ? `لديك حتى ${studyPeriodDays} يومًا لإكمال الكورس وإعداد حساب الوسيط. وبعد التفعيل سيبقى قروب التوصيات متاحًا لمدة ${entitlementDays} يومًا ضمن فترة اشتراكك.`
                  : `You have up to ${studyPeriodDays} days to finish the course and broker setup. After activation, Recommendations stay available for ${entitlementDays} days during your subscription period.`}
              </CardDescription>
              {activationDeadline && (
                <p className="text-sm font-medium text-amber-700 mt-4">
                  {isArabic ? `آخر موعد قبل بدء التفعيل: ${activationDeadline}` : `Activation deadline: ${activationDeadline}`}
                </p>
              )}
              {activationDaysLeft !== null && (
                <p className="text-xs text-muted-foreground mt-2">
                  {isArabic
                    ? `يتبقى تقريبًا ${activationDaysLeft} يوم لإكمال الكورس وإعداد حساب الوسيط.`
                    : `You have about ${activationDaysLeft} days left to finish the course and broker setup.`}
                </p>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              <Link href="/courses">
                <Button className="w-full" size="lg">
                  {isArabic ? 'تابع الكورس' : 'Continue Course'}
                </Button>
              </Link>
              <Link href="/broker-onboarding">
                <Button variant="outline" className="w-full" size="lg">
                  <Building2 className="h-4 w-4 mr-2" />
                  {isArabic ? 'ابدأ إعداد الوسيط' : 'Start Broker Setup'}
                </Button>
              </Link>
              <p className="text-center text-xs text-muted-foreground">
                {isArabic
                  ? `أكمل إعداد الوسيط مبكرًا لتحصل على أقصى استفادة من فترة الـ${entitlementDays} يومًا.`
                  : `Complete your broker setup early to maximize your ${entitlementDays}-day access window.`}
              </p>
              <Link href="/support">
                <Button variant="outline" className="w-full" size="sm">
                  <MessageSquare className="h-4 w-4 mr-2" />
                  {isArabic ? 'تواصل مع الدعم' : 'Contact Support'}
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
        </ClientLayout>
      );
    }

    // Broker onboarding not complete — student must open broker account first
    if (onboardingStatus && !onboardingStatus.complete) {
      return (
        <ClientLayout>
        <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[var(--color-xf-cream)]">
          <Card className="w-full max-w-lg md:max-w-2xl mx-4">
            <CardHeader className="text-center">
              <div className="mx-auto w-16 h-16 bg-gradient-to-br from-amber-400 to-amber-500 rounded-full flex items-center justify-center mb-4">
                <Building2 className="h-8 w-8 text-white" />
              </div>
              <CardTitle className="text-2xl">
                {language === 'ar' ? 'افتح حساب وسيط أولاً' : 'Open a Broker Account First'}
              </CardTitle>
              <CardDescription className="text-base mt-2">
                {language === 'ar'
                  ? 'لاستخدام قروب التوصيات، يجب أولاً فتح حساب تداول حقيقي وإيداع الحد الأدنى المطلوب لدى الوسيط الذي اخترته. أكمل خطوات التسجيل لدى الوسيط.'
                  : 'To access Recommendations, you need to open a real trading account and deposit the minimum required by your selected broker. Complete the broker onboarding steps.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Link href="/broker-onboarding">
                <Button className="w-full btn-primary-xf" size="lg">
                  <Building2 className="h-4 w-4 mr-2" />
                  {language === 'ar' ? 'ابدأ التسجيل' : 'Start Broker Onboarding'}
                </Button>
              </Link>
              <Link href="/support">
                <Button variant="outline" className="w-full" size="sm">
                  <MessageSquare className="h-4 w-4 mr-2" />
                  {language === 'ar' ? 'تواصل مع الدعم' : 'Contact Support'}
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
        </ClientLayout>
      );
    }

    // No subscription — show standard paywall
    return (
      <ClientLayout>
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[var(--color-xf-cream)]">
        <Card className="max-w-2xl w-full mx-4">
          <CardHeader className="text-center">
            <div className="mx-auto w-16 h-16 bg-gradient-to-br from-emerald-500 to-teal-500 rounded-full flex items-center justify-center mb-4">
              <TrendingUp className="h-8 w-8 text-white" />
            </div>
            <CardTitle className="text-3xl">
              {language === 'ar' ? 'قروب التوصيات' : 'Recommendations Group'}
            </CardTitle>
            <CardDescription className="text-lg">
              {language === 'ar'
                ? 'تنبيهات وتوصيات مباشرة مع إمكانية نسخ سريع للتنفيذ'
                : 'Live alerts and trading recommendations with quick copy for execution'}
            </CardDescription>
            <p className="text-sm text-amber-700 mt-2">
              {language === 'ar'
                ? 'قروب التوصيات يتطلب مفتاح باقة مفعّل'
                : 'Recommendations requires an active package key'}
            </p>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4">
              <div className="flex items-start gap-3">
                <Bell className="h-5 w-5 text-emerald-600 mt-1" />
                <div>
                  <h4 className="font-semibold">
                    {language === 'ar' ? 'تنبيهات فورية' : 'Instant Alerts'}
                  </h4>
                  <p className="text-sm text-muted-foreground">
                    {language === 'ar' ? 'استقبل تنبيهات السوق فور صدورها' : 'Receive market alerts the moment they are published'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <TrendingUp className="h-5 w-5 text-emerald-600 mt-1" />
                <div>
                  <h4 className="font-semibold">
                    {language === 'ar' ? 'توصيات التداول' : 'Trading Recommendations'}
                  </h4>
                  <p className="text-sm text-muted-foreground">
                    {language === 'ar' ? 'نقاط دخول وخروج وإيقاف خسارة واضحة' : 'Clear entry, exit, and stop-loss points'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Copy className="h-5 w-5 text-emerald-600 mt-1" />
                <div>
                  <h4 className="font-semibold">
                    {language === 'ar' ? 'نسخ الأرقام مباشرة' : 'Copy Numbers Instantly'}
                  </h4>
                  <p className="text-sm text-muted-foreground">
                    {language === 'ar' ? 'انسخ الدخول أو وقف الخسارة أو كل هدف بشكل منفصل.' : 'Copy entry, stop loss, or each target separately.'}
                  </p>
                </div>
              </div>
            </div>
            <div className="border-t pt-6">
              <Link href="/activate-key">
                <Button className="w-full" size="lg">
                  {language === 'ar' ? 'تفعيل مفتاح الباقة' : 'Activate Your Package Key'}
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
      </ClientLayout>
    );
  }

  return (
    <ClientLayout>
    <div className="min-h-[calc(100vh-64px)] bg-[var(--color-xf-cream)]">
      <div className="container mx-auto px-3 py-6 space-y-6 sm:px-4 sm:py-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
          <h1 className="text-3xl font-bold">{t('rec.title')}</h1>
          <p className="text-muted-foreground">{t('rec.subtitle')}</p>
          </div>
          <ClientGuideHelpButton topic="recommendations" />
        </div>

        {recommendationAccess?.activationReason === 'protection_expired' && (
          <Alert className="border-emerald-200 bg-emerald-50 text-emerald-950">
            <CheckCircle2 className="h-4 w-4" />
            <AlertTitle>
              {isArabic ? 'تم التفعيل تلقائياً بعد فترة الحماية' : 'Activated Automatically After the Protection Period'}
            </AlertTitle>
            <AlertDescription className="space-y-1">
              <p>
                {isArabic
                  ? 'تم تجاوز شروط بدء الخدمة حسب السياسة، مع إبقاء تقدم الدورة وحالة الوسيط الفعلية بدون تغيير.'
                  : 'Service gates were waived by policy while your actual course and broker progress remain unchanged.'}
              </p>
              <p>
                {isArabic ? 'تقدم الدورة الفعلي' : 'Actual course progress'}: {serviceAccessSummary?.readiness.courseProgressPercent ?? 0}%
                {' · '}
                {isArabic ? 'حالة الوسيط' : 'Broker status'}: {serviceAccessSummary?.readiness.brokerReady
                  ? (isArabic ? 'مكتمل' : 'Complete')
                  : (isArabic ? 'غير مكتمل' : 'Incomplete')}
              </p>
              <p>
                {isArabic ? 'بداية الخدمة' : 'Effective start'}: {formatMessageTimestamp(recommendationAccess.startDate, language)}
                {' · '}
                {isArabic ? 'نهاية الخدمة' : 'Expires'}: {formatMessageTimestamp(recommendationAccess.endDate, language)}
              </p>
            </AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle>{t('rec.accessStatus')}</CardTitle>
            <CardDescription>{t('rec.accessDesc')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm">{t('rec.status')}: {t('rec.activated')}</p>
            <p className="text-sm">
              {t('rec.remainingDays')}: <span className="font-semibold">{remainingDays} {t('rec.daysSuffix')}</span>
            </p>
          </CardContent>
        </Card>

        {canManageThreadNotifications && pendingThreadAction && (
          <Alert className="border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/40 dark:bg-amber-900/10 dark:text-amber-100">
            <BellOff className="h-4 w-4" />
            <AlertTitle>{t('rec.threadMuteConfirmTitle')}</AlertTitle>
            <AlertDescription className="space-y-3">
              <p>
                {pendingThreadAlreadyMuted ? t('rec.threadAlreadyMutedHint') : t('rec.threadMuteConfirmDesc')}
              </p>
              <div className="flex flex-wrap gap-2">
                {!pendingThreadAlreadyMuted && (
                  <Button
                    size="sm"
                    className="bg-amber-600 text-white hover:bg-amber-700"
                    disabled={muteThreadMutation.isPending}
                    onClick={() => muteThreadMutation.mutate({ threadRootMessageId: pendingThreadAction.threadRootMessageId })}
                  >
                    <BellOff className="h-4 w-4 me-1" />
                    {t('rec.threadMuteConfirmBtn')}
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={clearPendingThreadAction}>
                  {t('rec.threadMuteCancel')}
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}

        {preparationAlerts.length > 0 && (
          <Alert className="border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/40 dark:bg-emerald-900/10 dark:text-emerald-100">
            <Megaphone className="h-4 w-4" />
            <AlertTitle>{language === 'ar' ? 'المحلل يجهز توصيات جديدة' : 'The analyst is preparing new recommendations'}</AlertTitle>
            <AlertDescription className="space-y-2">
              <p>
                {language === 'ar'
                  ? 'تابع هذه الصفحة. ستظهر التوصيات الجديدة هنا تلقائياً عند نشرها.'
                  : 'Keep this page open. New recommendations will appear here automatically when published.'}
              </p>
              <div className="space-y-2">
                {preparationAlerts.map((alert: any) => {
                  const unlockCountdown = formatCountdown(alert.unlockAt, now);
                  const expiryCountdown = formatCountdown(alert.expiresAt, now);
                  const unlockTime = alert.unlockAt ? new Date(alert.unlockAt).getTime() : 0;
                  const unlocked = unlockTime > 0 && unlockTime <= now;
                  return (
                    <div key={alert.id} className="rounded-lg border border-emerald-200 bg-white/80 p-3 text-sm dark:border-emerald-800/50 dark:bg-emerald-950/40">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className="bg-emerald-600 text-white">{language === 'ar' ? 'جلسة نشطة' : 'Active session'}</Badge>
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Clock3 className="h-3.5 w-3.5" />
                          {unlocked
                            ? (language === 'ar' ? 'قد تبدأ الرسائل في أي لحظة' : 'Messages can start any moment now')
                            : (language === 'ar'
                                ? `تبدأ الرسائل خلال ${unlockCountdown ?? '0:00'}`
                                : `Messages begin in ${unlockCountdown ?? '0:00'}`)}
                        </span>
                        {expiryCountdown && (
                          <span className="text-xs text-muted-foreground">
                            {language === 'ar' ? `يسقط التنبيه خلال ${expiryCountdown} إذا لم يبدأ المحلل الإرسال` : `This alert drops in ${expiryCountdown} if the analyst does not start sending`}
                          </span>
                        )}
                      </div>
                      {alert.note && (
                        <p className="mt-2 text-xs text-muted-foreground whitespace-pre-wrap break-words">{alert.note}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </AlertDescription>
          </Alert>
        )}

        {me?.canPublish && (
          <Card className="border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/40 dark:bg-emerald-900/10">
            <CardHeader>
              <CardTitle>{language === 'ar' ? 'استخدم مساحة المحلل المخصصة' : 'Use the dedicated analyst workspace'}</CardTitle>
              <CardDescription>
                {language === 'ar'
                  ? 'لوحة المحلل أصبحت أقرب للدردشة: تنبيه بسيط عند العودة بعد صمت طويل، ثم توصية رئيسية يتبعها ردود قصيرة داخل نفس الصفقة.'
                  : 'The analyst workspace is now closer to a chat: one simple alert when coming back after a long silence, then a main recommendation followed by short replies in the same trade thread.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/admin/recommendations">
                <Button className="bg-emerald-600 hover:bg-emerald-700 text-white">
                  <ArrowUpRight className="h-4 w-4 me-1" />
                  {language === 'ar' ? 'افتح لوحة نشر التوصيات' : 'Open recommendation publisher'}
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}

        {canRead && (
          <Card ref={recommendationFeedTopRef} className="border-slate-200 bg-white/95 shadow-[0_20px_60px_rgba(15,23,42,0.08)] scroll-mt-6">
            <CardHeader className="border-b bg-gradient-to-b from-white to-slate-50/80">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="bg-emerald-600 text-white">
                      {language === 'ar' ? 'قناة العملاء' : 'Client Channel'}
                    </Badge>
                    {openThreads.length > 0 && (
                      <Badge variant="outline" className="border-emerald-300 text-emerald-700">
                        {language === 'ar' ? `${openThreads.length} صفقات مفتوحة` : `${openThreads.length} open trades`}
                      </Badge>
                    )}
                    <Badge variant="outline" className="border-slate-300 text-slate-600">
                      {language === 'ar' ? `${archivedTotal} توصية مؤرشفة` : `${archivedTotal} archived recommendations`}
                    </Badge>
                  </div>
                  <CardTitle>{t('rec.messages')}</CardTitle>
                  <CardDescription>{t('rec.messagesDesc')}</CardDescription>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center sm:min-w-[360px]">
                  <div className="rounded-lg border bg-white px-3 py-2">
                    <p className="text-[11px] text-muted-foreground">{language === 'ar' ? 'المفتوحة' : 'Open'}</p>
                    <p className="text-lg font-semibold text-emerald-700">{openThreads.length}</p>
                  </div>
                  <div className="rounded-lg border bg-white px-3 py-2">
                    <p className="text-[11px] text-muted-foreground">{language === 'ar' ? 'المؤرشفة' : 'Archived'}</p>
                    <p className="text-lg font-semibold text-slate-800">{archivedTotal}</p>
                  </div>
                  <div className="rounded-lg border bg-white px-3 py-2">
                    <p className="text-[11px] text-muted-foreground">{language === 'ar' ? 'الصفحة' : 'Page'}</p>
                    <p className="text-lg font-semibold text-slate-800">{archivePage}/{totalArchivePages}</p>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {feedLoading ? (
                <p className="text-sm text-muted-foreground">{t('rec.loadingMessages')}</p>
              ) : threadGroups.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('rec.noMessages')}</p>
              ) : (
                <div className="space-y-5">
                  {archivedThreadFeedError && (
                    <Alert className="border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/40 dark:bg-amber-900/10 dark:text-amber-100">
                      <AlertTitle>{language === 'ar' ? 'تعذر تحميل صفحة الأرشيف' : 'Archive page could not load'}</AlertTitle>
                      <AlertDescription>
                        {language === 'ar'
                          ? 'بقيت الصفحة الحالية مفتوحة. حاول مرة أخرى أو حدّث الصفحة إذا استمر الاتصال.'
                          : 'The current page stayed in place. Try again or refresh if the connection continues failing.'}
                      </AlertDescription>
                    </Alert>
                  )}

                  {threadGroups.map((group) => (
                    <section key={group.key} className="space-y-3">
                      <div className="px-1">
                        <p className="text-xs font-semibold tracking-[0.18em] text-slate-500 uppercase dark:text-slate-400">
                          {group.label}
                        </p>
                      </div>

                      <div className="space-y-4 sm:space-y-5">
                        {group.threads.map((thread) => {
                          const message = thread.root;
                          const children = thread.children;

                          return (
                            <div key={message.id} className={`rounded-[28px] border p-3 space-y-4 sm:p-4 lg:p-5 ${getThreadContainerClass(thread.paletteIndex)}`}>
                              <div className={`rounded-2xl border px-4 py-3 sm:px-5 sm:py-4 ${getThreadHeaderStripClass(thread.paletteIndex)}`}>
                                <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                                  <div className="min-w-0 space-y-2">
                                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                      <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                                        {language === 'ar' ? 'خيط الصفقة' : 'Trade Thread'}
                                      </span>
                                      <Badge className={thread.isClosed ? 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200'}>
                                        {message.cancelledAt ? (language === 'ar' ? 'أُلغي قبل الدخول' : 'Cancelled before entry') : thread.isClosed
                                          ? (language === 'ar' ? 'مؤرشفة' : 'Archived')
                                          : (language === 'ar' ? 'مفتوحة' : 'Open')}
                                      </Badge>
                                      {message.symbol && <Badge className="bg-white text-slate-700 dark:bg-white/10 dark:text-slate-200">{message.symbol}</Badge>}
                                      {message.side && (
                                        <Badge className={message.side === 'BUY' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}>
                                          {message.side}
                                        </Badge>
                                      )}
                                      {children.length > 0 && (
                                        <Badge variant="secondary" className="bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-300">
                                          {getThreadFollowUpLabel(children.length, language === 'ar')}
                                        </Badge>
                                      )}
                                      {message.isThreadMuted && canManageThreadNotifications && (
                                        <Badge variant="secondary" className="bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
                                          {t('rec.threadMutedBadge')}
                                        </Badge>
                                      )}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 sm:text-xs">
                                      <span className="rounded-full border border-white/80 bg-white/90 px-2.5 py-1 dark:border-white/10 dark:bg-white/10">
                                        {language === 'ar' ? 'بدأت' : 'Started'} {formatMessageTimestamp(message.createdAt, language)}
                                      </span>
                                      {children.length > 0 && thread.latestActivityAt !== message.createdAt && (
                                        <span className="rounded-full border border-white/80 bg-white/90 px-2.5 py-1 dark:border-white/10 dark:bg-white/10">
                                          {language === 'ar' ? 'آخر تحديث' : 'Last update'} {formatMessageTimestamp(thread.latestActivityAt, language)}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  {canManageThreadNotifications && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className={`w-full sm:w-auto ${message.isThreadMuted
                                        ? 'border-amber-300 text-amber-800 hover:bg-amber-50 dark:border-amber-700 dark:text-amber-200'
                                        : 'border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200'}`}
                                      disabled={muteThreadMutation.isPending || unmuteThreadMutation.isPending}
                                      onClick={() => handleThreadMuteToggle(message.rootThreadId ?? message.id, !!message.isThreadMuted)}
                                    >
                                      {message.isThreadMuted ? <Bell className="h-4 w-4 me-1" /> : <BellOff className="h-4 w-4 me-1" />}
                                      {message.isThreadMuted ? t('rec.threadUnmute') : t('rec.threadMute')}
                                    </Button>
                                  )}
                                </div>
                              </div>

                              <div className={`rounded-2xl border p-4 space-y-3 sm:p-5 ${getThreadRootPanelClass(thread.paletteIndex)}`}>
                                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                                  <div className="space-y-2">
                                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                      <Badge variant="outline" className={getMessageTypeClass(message.type)}>
                                        {getMessageTypeLabel(message.type, language === 'ar')}
                                      </Badge>
                                    </div>
                                  </div>

                                  <div className="text-[11px] text-muted-foreground sm:text-xs lg:text-right">
                                    {formatMessageTimestamp(message.createdAt, language)}
                                  </div>
                                </div>

                                {(message.entryPrice || message.stopLoss || message.takeProfit1 || message.takeProfit2 || message.takeProfit3 || message.riskPercent) && (
                                  <div className="grid grid-cols-1 gap-2 rounded-xl border bg-muted/60 p-3 text-xs sm:grid-cols-2 sm:text-sm">
                                    {message.entryPrice && <div><span className="text-muted-foreground">{language === 'ar' ? 'دخول:' : 'Entry:'}</span> <span className="font-mono font-medium">{message.entryPrice}</span></div>}
                                    {message.stopLoss && <div><span className="text-muted-foreground">{language === 'ar' ? 'وقف:' : 'SL:'}</span> <span className="font-mono font-medium text-red-600">{message.stopLoss}</span></div>}
                                    {message.takeProfit1 && <div><span className="text-muted-foreground">{language === 'ar' ? 'هدف 1:' : 'TP1:'}</span> <span className="font-mono font-medium text-emerald-600">{message.takeProfit1}</span></div>}
                                    {message.takeProfit2 && <div><span className="text-muted-foreground">{language === 'ar' ? 'هدف 2:' : 'TP2:'}</span> <span className="font-mono font-medium text-emerald-600">{message.takeProfit2}</span></div>}
                                    {message.takeProfit3 && <div><span className="text-muted-foreground">{language === 'ar' ? 'هدف 3:' : 'TP3:'}</span> <span className="font-mono font-medium text-emerald-600">{message.takeProfit3}</span></div>}
                                    {message.riskPercent && <div><span className="text-muted-foreground">{language === 'ar' ? 'مخاطرة:' : 'Risk:'}</span> <span className="font-mono font-medium">{message.riskPercent}</span></div>}
                                  </div>
                                )}

                                <p className="text-sm whitespace-pre-wrap break-words">{message.content}</p>

                                {message.isThreadMuted && canManageThreadNotifications && (
                                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-6 text-amber-900 dark:border-amber-800/40 dark:bg-amber-900/10 dark:text-amber-100">
                                    {t('rec.threadMutedHint')}
                                  </p>
                                )}

                                <div className="flex items-center gap-2 flex-wrap">
                                  {getNumericCopyItems(message, t).map((item) => (
                                    <Button key={`${message.id}-${item.key}`} size="sm" variant="outline" onClick={() => copyNumericValue(item.value)}>
                                      <Copy className="h-4 w-4 me-1" /> {item.label}
                                    </Button>
                                  ))}

                                  {(Object.keys(reactionIcons) as Array<keyof typeof reactionIcons>).map((reaction) => (
                                    <Button
                                      key={reaction}
                                      size="sm"
                                      variant={message.myReaction === reaction ? 'default' : 'outline'}
                                      onClick={() => reactMutation.mutate({
                                        messageId: message.id,
                                        reaction: message.myReaction === reaction ? null : reaction,
                                      })}
                                    >
                                      {reactionIcons[reaction]}
                                      <span className="ms-1">{message.reactions?.[reaction] ?? 0}</span>
                                    </Button>
                                  ))}
                                </div>
                              </div>

                              {children.length > 0 && (
                                <div className="space-y-3">
                                  <div className={`rounded-xl border border-dashed px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-600 dark:text-slate-300 sm:text-xs ${getThreadHeaderStripClass(thread.paletteIndex)}`}>
                                    {language === 'ar'
                                      ? `مسار المتابعات ${getThreadFollowUpLabel(children.length, true)}`
                                      : `Follow-up lane ${getThreadFollowUpLabel(children.length, false)}`}
                                  </div>

                                  <div className={`space-y-3 border-s-2 ps-4 sm:ps-5 ${getThreadLaneClass(thread.paletteIndex)}`}>
                                    {children.map((child: any) => (
                                      <div key={child.id} className={`rounded-xl border p-3 space-y-2 ${getThreadChildPanelClass(child.type, thread.paletteIndex)}`}>
                                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                            <Badge variant="outline" className={getMessageTypeClass(child.type)}>
                                              {getMessageTypeLabel(child.type, language === 'ar')}
                                            </Badge>
                                          </div>
                                          <div className="text-[11px] text-muted-foreground sm:text-xs sm:whitespace-nowrap">
                                            {formatMessageTimestamp(child.createdAt, language)}
                                          </div>
                                        </div>

                                        <p className="text-sm whitespace-pre-wrap break-words">{child.content}</p>

                                        <div className="flex items-center gap-2 flex-wrap">
                                          {getNumericCopyItems(child, t).map((item) => (
                                            <Button key={`${child.id}-${item.key}`} size="sm" variant="outline" onClick={() => copyNumericValue(item.value)}>
                                              <Copy className="h-4 w-4 me-1" /> {item.label}
                                            </Button>
                                          ))}
                                          {(Object.keys(reactionIcons) as Array<keyof typeof reactionIcons>).map((reaction) => (
                                            <Button
                                              key={reaction}
                                              size="sm"
                                              variant={child.myReaction === reaction ? 'default' : 'outline'}
                                              onClick={() => reactMutation.mutate({
                                                messageId: child.id,
                                                reaction: child.myReaction === reaction ? null : reaction,
                                              })}
                                            >
                                              {reactionIcons[reaction]}
                                              <span className="ms-1">{child.reactions?.[reaction] ?? 0}</span>
                                            </Button>
                                          ))}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}

                  <div className="flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-muted-foreground">
                      {language === 'ar'
                        ? `الأرشيف: الصفحة ${archivePage} من ${totalArchivePages}`
                        : `Archive: page ${archivePage} of ${totalArchivePages}`}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={archivePage === 1 || archivedThreadFeedLoading}
                        onClick={() => setArchivePage((page) => Math.max(1, page - 1))}
                      >
                        {language === 'ar' ? 'السابق' : 'Previous'}
                      </Button>
                      {archivePageNumbers.map((page, index) => {
                        const previousPage = archivePageNumbers[index - 1];
                        const showGap = previousPage !== undefined && page - previousPage > 1;

                        return (
                          <span key={page} className="flex items-center gap-2">
                            {showGap && <span className="px-1 text-sm text-muted-foreground">...</span>}
                            <Button
                              type="button"
                              variant={archivePage === page ? 'default' : 'outline'}
                              size="sm"
                              className={archivePage === page ? 'bg-slate-900 text-white hover:bg-slate-800' : 'min-w-9'}
                              disabled={archivedThreadFeedFetching}
                              onClick={() => setArchivePage(page)}
                            >
                              {page}
                            </Button>
                          </span>
                        );
                      })}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={archivePage >= totalArchivePages || archivedThreadFeedFetching}
                        onClick={() => setArchivePage((page) => Math.min(totalArchivePages, page + 1))}
                      >
                        {language === 'ar' ? 'التالي' : 'Next'}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
    </ClientLayout>
  );
}
