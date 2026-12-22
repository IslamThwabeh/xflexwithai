import { ACADEMY_TIME_ZONE, ACADEMY_TIME_LABEL_AR, ACADEMY_TIME_LABEL_EN } from '@shared/academyLocale';
import { deliverySeconds } from '@shared/emailDeliveryLifecycle';
import DashboardLayout from '@/components/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import { trpc } from '@/lib/trpc';
import { ChevronDown, ChevronUp, Loader2, Mail, MailCheck, MailX, Pause, Play, RefreshCw, Send } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FEATURE_EMAIL_DELIVERY_CATEGORY,
  getEmailDeliveryEventCategory,
  type EmailDeliveryCategoryFilter,
} from '@shared/emailDeliveryCategories';

type DeliveryLogView = 'grouped' | 'detailed';
type DeliveryCategory = EmailDeliveryCategoryFilter;
type DeliveryDatePreset = 'all' | 'today' | 'yesterday' | 'last7' | 'custom';
type DeliveryStatus = 'all' | 'sent' | 'deferred' | 'delivered' | 'bounced_soft' | 'bounced_hard' | 'rejected' | 'complained' | 'failed' | 'skipped_unsubscribed' | 'skipped_suppressed' | 'skipped_deduped' | 'skipped_renewed';

const DELIVERY_CATEGORIES: Array<{ key: DeliveryCategory; labelEn: string; labelAr: string }> = [
  { key: 'all', labelEn: 'All', labelAr: 'الكل' },
  { key: 'recommendations', labelEn: 'Recommendations', labelAr: 'التوصيات' },
  { key: 'support', labelEn: 'Support', labelAr: 'الدعم' },
  { key: 'orders', labelEn: 'Orders', labelAr: 'الطلبات' },
  { key: 'login', labelEn: 'Login', labelAr: 'الدخول' },
  { key: 'lifecycle', labelEn: 'Lifecycle', labelAr: 'الاشتراكات' },
  { key: 'surveys', labelEn: 'Surveys', labelAr: 'الاستبيانات' },
  { key: 'rewards', labelEn: 'Rewards', labelAr: 'المكافآت' },
  { key: 'community', labelEn: 'Community', labelAr: 'المجتمع' },
  { key: 'jobs', labelEn: 'Job eligibility', labelAr: 'أهلية الوظائف' },
  { key: 'staff_performance', labelEn: 'Staff performance', labelAr: 'أداء الموظفين' },
  { key: 'system', labelEn: 'System', labelAr: 'النظام' },
];
const DELIVERY_PAGE_SIZE = 50;
const OUTBOX_HEALTH_REFRESH_MS = 5 * 60_000;

function getAcademyDateValue(offsetDays = 0) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: ACADEMY_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const date = new Date(formatter.format(new Date()) + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

// The audit table uses SQLite UTC timestamps. Resolve each boundary independently
// so that a Palestine clock change inside the selected range is respected.
function auditDayBoundary(day: string, end = false) {
  if (!day) return undefined;
  const wall = Date.parse(day + 'T00:00:00Z') + (end ? 86400000 : 0);
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: ACADEMY_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  let instant = wall;
  for (let i = 0; i < 2; i++) {
    const parts = Object.fromEntries(formatter.formatToParts(instant).map(p => [p.type, Number(p.value)]));
    instant += wall - Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  }
  return new Date(instant - (end ? 1000 : 0)).toISOString().slice(0, 19).replace('T', ' ');
}

function getDeliveryMetadata(log: any) {
  if (!log?.metadata) return {};
  try {
    return JSON.parse(log.metadata);
  } catch {
    return {};
  }
}

function getDeliveryGroupKey(log: any) {
  const metadata = getDeliveryMetadata(log);
  const batchKey = metadata.eventKey || metadata.batchId || metadata.messageId || metadata.recommendationId || metadata.orderId || metadata.flowId || '';
  return [
    log.eventType,
    log.templateId || '',
    log.subject || '',
    log.status,
    log.provider || '',
    log.errorMessage || '',
    batchKey,
  ].join('||');
}

function buildDeliveryGroups(logs: any[] = []) {
  const map = new Map<string, any>();

  for (const log of logs) {
    const key = getDeliveryGroupKey(log);
    const current = map.get(key);
    if (!current) {
      map.set(key, {
        key,
        eventType: log.eventType,
        templateId: log.templateId,
        subject: log.subject,
        status: log.status,
        provider: log.provider,
        providerRequestId: log.providerRequestId,
        providerEventName: log.providerEventName,
        providerEventAt: log.providerEventAt,
        errorMessage: log.errorMessage,
        metadata: log.metadata,
        latestCreatedAt: log.createdAt,
        recipientCount: 1,
        sentCount: ['sent', 'delivered'].includes(log.status) ? 1 : 0,
        failedCount: log.status === 'failed' ? 1 : 0,
        skippedCount: String(log.status || '').startsWith('skipped_') ? 1 : 0,
        recipients: [log],
      });
      continue;
    }

    current.recipientCount += 1;
    current.sentCount += ['sent', 'delivered'].includes(log.status) ? 1 : 0;
    current.failedCount += log.status === 'failed' ? 1 : 0;
    current.skippedCount += String(log.status || '').startsWith('skipped_') ? 1 : 0;
    current.recipients.push(log);
  }

  return Array.from(map.values());
}

function formatDeliveryLogTimestamp(value: string | null | undefined, locale: string, fallback: string) {
  if (!value) return fallback;

  const normalized = /^\d{4}-\d{2}-\d{2} /.test(value)
    ? value.replace(' ', 'T') + 'Z'
    : value;
  const parsed = new Date(normalized);

  return Number.isNaN(parsed.getTime()) ? fallback : parsed.toLocaleString(locale, { timeZone: ACADEMY_TIME_ZONE });
}

function RecommendationTiming({ log, ar }: { log: any; ar: boolean }) {
  const info = getDeliveryMetadata(log);
  if (info?.deliveryMode !== 'recipient_batch' || !info.acceptedAt) return null;
  const queue = deliverySeconds(info.queuedAt, info.acceptedAt);
  const delivery = log.status === 'delivered' && /^(email_)?(delivered|delivery)$/.test(log.providerEventName)
    ? deliverySeconds(info.acceptedAt, info.providerTimestamp) : null;
  const confirmation = deliverySeconds(info.acceptedAt, info.webhookReceivedAt);
  const unit = ar ? ' ث' : ' s';
  return (
    <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
      {queue !== null && <div>{ar ? 'من الانتظار حتى قبول المزود' : 'Queued to accepted'} · {queue}{unit}</div>}
      {log.status === 'sent' && <div>{ar ? 'لم يصل تأكيد فردي بعد' : 'Awaiting individual confirmation'}</div>}
      {log.status === 'delivered' && (delivery !== null
        ? <div>{ar ? 'من القبول حتى خادم البريد' : 'Accepted to mail server'} · {delivery}{unit}</div>
        : <div>{ar ? 'وقت التسليم الدقيق غير متاح' : 'Exact delivery time unavailable'}</div>)}
      {delivery === null && confirmation !== null && <div>
        {ar ? 'من القبول حتى وصول الإشعار للنظام' : 'Accepted to webhook receipt'} · {confirmation}{unit}
      </div>}
      {delivery !== null && <div>
        {ar ? 'استلام خادم البريد' : 'Mail server receipt'} · {formatDeliveryLogTimestamp(info.providerTimestamp, ar ? 'ar-PS' : 'en-GB', '—')}
      </div>}
      {info.webhookReceivedAt && <div>
        {ar ? 'وصول الإشعار للنظام' : 'Webhook received'} · {formatDeliveryLogTimestamp(info.webhookReceivedAt, ar ? 'ar-PS' : 'en-GB', '—')}
      </div>}
    </div>
  );
}

function formatMetadata(value: string | null | undefined) {
  if (!value) return '';
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return String(value);
  }
}

function formatRelativeEmailAge(value: string | null | undefined, fallback: string) {
  if (!value) return fallback;
  const normalized = /^\d{4}-\d{2}-\d{2} /.test(value)
    ? value.replace(' ', 'T') + 'Z'
    : value;
  const parsed = new Date(normalized).getTime();
  if (!Number.isFinite(parsed)) return fallback;
  const diffMs = Math.max(0, Date.now() - parsed);
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return '<1m';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
}

function getStatusLabel(status: string, isRtl: boolean) {
  if (status === 'sent') return isRtl ? 'قَبِلها المزود' : 'Provider accepted';
  if (status === 'deferred') return isRtl ? 'مؤجل لدى المزود' : 'Provider deferred';
  if (status === 'delivered') return isRtl ? 'استلم خادم البريد' : 'Mail server accepted';
  if (status === 'bounced_soft') return isRtl ? 'ارتداد مؤقت' : 'Soft bounce';
  if (status === 'bounced_hard') return isRtl ? 'ارتداد نهائي' : 'Hard bounce';
  if (status === 'rejected') return isRtl ? 'رفضها المزود' : 'Provider rejected';
  if (status === 'complained') return isRtl ? 'شكوى بريد مزعج' : 'Spam complaint';
  if (status === 'failed') return isRtl ? 'فشل' : 'Failed';
  if (status === 'skipped_unsubscribed') return isRtl ? 'تخطي: إلغاء الاشتراك' : 'Skipped: Unsubscribed';
  if (status === 'skipped_suppressed') return isRtl ? 'تخطي: محظور نهائياً' : 'Skipped: Suppressed';
  if (status === 'skipped_deduped') return isRtl ? 'تخطي: مكرر' : 'Skipped: Deduped';
  if (status === 'skipped_renewed') return isRtl ? 'تخطي: تم التجديد' : 'Skipped: Renewed';
  return status;
}

function getStatusBadgeClass(status: string) {
  if (status === 'delivered') return 'bg-emerald-100 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-200';
  if (status === 'sent') return 'bg-blue-100 text-blue-800 hover:bg-blue-100 dark:bg-blue-900/40 dark:text-blue-200';
  if (status === 'failed' || status === 'rejected' || status === 'bounced_hard' || status === 'complained') return 'bg-red-100 text-red-800 hover:bg-red-100 dark:bg-red-900/40 dark:text-red-200';
  if (status === 'deferred' || status === 'bounced_soft') return 'bg-orange-100 text-orange-800 hover:bg-orange-100 dark:bg-orange-900/40 dark:text-orange-200';
  return 'bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/40 dark:text-amber-200';
}

export default function AdminEmailLogs() {
  const { language } = useLanguage();
  const isRtl = language === 'ar';
  const utils = trpc.useUtils();
  const { data: adminCheck } = trpc.auth.isAdmin.useQuery();
  const isAdmin = !!adminCheck?.isAdmin;
  const canViewEmailLogs = isAdmin || (adminCheck?.staffRoles ?? []).includes('email_logs_viewer');
  const [recipientQueryDraft, setRecipientQueryDraft] = useState('');
  const [recipientQuery, setRecipientQuery] = useState('');
  const [deliveryStatus, setDeliveryStatus] = useState<DeliveryStatus>('all');
  const [deliveryEventTypeDraft, setDeliveryEventTypeDraft] = useState('');
  const [deliveryEventType, setDeliveryEventType] = useState('');
  const [deliveryFromDate, setDeliveryFromDate] = useState(() => getAcademyDateValue(-6));
  const [deliveryToDate, setDeliveryToDate] = useState(() => getAcademyDateValue());
  const [deliveryOffset, setDeliveryOffset] = useState(0);
  const [deliveryView, setDeliveryView] = useState<DeliveryLogView>('detailed');
  const requestedFeature = new URLSearchParams(window.location.search).get('feature');
  const requestedFeatureCategory: DeliveryCategory = requestedFeature && requestedFeature in FEATURE_EMAIL_DELIVERY_CATEGORY
    ? FEATURE_EMAIL_DELIVERY_CATEGORY[requestedFeature as keyof typeof FEATURE_EMAIL_DELIVERY_CATEGORY]
    : 'all';
  const [deliveryCategory, setDeliveryCategory] = useState<DeliveryCategory>(requestedFeatureCategory);
  const [deliveryDatePreset, setDeliveryDatePreset] = useState<DeliveryDatePreset>('last7');
  const [expandedDeliveryGroups, setExpandedDeliveryGroups] = useState<Record<string, boolean>>({});
  const [isPageVisible, setIsPageVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible',
  );
  const deliveryListTopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsPageVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  const deliveryFilters = useMemo(() => ({
    limit: DELIVERY_PAGE_SIZE,
    offset: deliveryOffset,
    recipientQuery: recipientQuery.trim() || undefined,
    status: deliveryStatus === 'all' ? undefined : deliveryStatus,
    eventType: deliveryEventType.trim() || undefined,
    eventCategory: deliveryCategory === 'all' ? undefined : deliveryCategory,
    fromDate: auditDayBoundary(deliveryFromDate),
    toDate: auditDayBoundary(deliveryToDate, true),
  }), [deliveryOffset, recipientQuery, deliveryStatus, deliveryEventType, deliveryCategory, deliveryFromDate, deliveryToDate]);

  const deliverySummaryFilters = useMemo(() => ({
    recipientQuery: recipientQuery.trim() || undefined,
    status: deliveryStatus === 'all' ? undefined : deliveryStatus,
    eventType: deliveryEventType.trim() || undefined,
    eventCategory: deliveryCategory === 'all' ? undefined : deliveryCategory,
    fromDate: auditDayBoundary(deliveryFromDate),
    toDate: auditDayBoundary(deliveryToDate, true),
  }), [recipientQuery, deliveryStatus, deliveryEventType, deliveryCategory, deliveryFromDate, deliveryToDate]);

  const applyTextFilters = () => {
    setRecipientQuery(recipientQueryDraft.trim());
    setDeliveryEventType(deliveryEventTypeDraft.trim());
    setDeliveryOffset(0);
  };

  const clearTextFilters = () => {
    setRecipientQueryDraft('');
    setDeliveryEventTypeDraft('');
    setRecipientQuery('');
    setDeliveryEventType('');
    setDeliveryOffset(0);
  };

  const { data: deliveryLogs, isLoading: deliveryLogsLoading } = trpc.adminEmail.deliveryLogs.useQuery(
    deliveryFilters,
    { enabled: canViewEmailLogs }
  );
  const { data: deliverySummary, isLoading: deliverySummaryLoading } = trpc.adminEmail.deliveryLogSummary.useQuery(
    deliverySummaryFilters,
    { enabled: canViewEmailLogs }
  );
  const { data: outboxHealth, isLoading: outboxHealthLoading } = trpc.adminEmail.outboxHealth.useQuery(
    undefined,
    {
      enabled: isAdmin,
      refetchInterval: isAdmin && isPageVisible ? OUTBOX_HEALTH_REFRESH_MS : false,
      refetchIntervalInBackground: false,
      refetchOnWindowFocus: true,
    }
  );
  const drainDueOutboxMutation = trpc.adminEmail.drainDueOutbox.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.adminEmail.outboxHealth.invalidate(),
        utils.adminEmail.deliveryLogs.invalidate(),
        utils.adminEmail.deliveryLogSummary.invalidate(),
      ]);
    },
  });
  const setBulkDeliveryPausedMutation = trpc.adminEmail.setBulkDeliveryPaused.useMutation({
    onSuccess: async () => {
      await utils.adminEmail.outboxHealth.invalidate();
    },
  });

  const deliveryTotal = deliverySummary?.total ?? 0;
  const hasOlderDeliveryLogs = deliveryOffset + (deliveryLogs?.length ?? 0) < deliveryTotal;
  const currentPage = Math.floor(deliveryOffset / DELIVERY_PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(deliveryTotal / DELIVERY_PAGE_SIZE));
  const visibleDeliveryLogs = useMemo(
    () => (deliveryLogs ?? []).filter((log: any) => (
      deliveryCategory === 'all' || getEmailDeliveryEventCategory(log.eventType) === deliveryCategory
    )),
    [deliveryLogs, deliveryCategory],
  );
  const deliveryGroups = useMemo(() => buildDeliveryGroups(visibleDeliveryLogs), [visibleDeliveryLogs]);
  const deliveryStats = useMemo(() => {
    const logs = visibleDeliveryLogs;
    return {
      total: deliverySummary?.total ?? logs.length,
      sent: deliverySummary?.sent ?? logs.filter((log: any) => log.status === 'sent').length,
      delivered: deliverySummary?.delivered ?? logs.filter((log: any) => log.status === 'delivered').length,
      bounced: (deliverySummary?.bounced ?? logs.filter((log: any) => log.status === 'deferred' || String(log.status).startsWith('bounced_')).length)
        + (deliverySummary?.complained ?? logs.filter((log: any) => log.status === 'complained').length),
      failed: deliverySummary?.failed ?? logs.filter((log: any) => ['failed', 'rejected'].includes(log.status)).length,
      skipped: deliverySummary?.skipped ?? logs.filter((log: any) => String(log.status || '').startsWith('skipped_')).length,
      grouped: deliveryGroups.length,
    };
  }, [visibleDeliveryLogs, deliveryGroups.length, deliverySummary]);

  useEffect(() => {
    setDeliveryOffset(0);
  }, [recipientQuery, deliveryStatus, deliveryEventType, deliveryFromDate, deliveryToDate, deliveryCategory]);

  useEffect(() => {
    setExpandedDeliveryGroups({});
  }, [deliveryOffset, recipientQuery, deliveryStatus, deliveryEventType, deliveryFromDate, deliveryToDate, deliveryCategory]);

  const applyDeliveryDatePreset = (preset: DeliveryDatePreset) => {
    setDeliveryDatePreset(preset);
    if (preset === 'all') {
      setDeliveryFromDate('');
      setDeliveryToDate('');
      return;
    }
    if (preset === 'today') {
      const today = getAcademyDateValue();
      setDeliveryFromDate(today);
      setDeliveryToDate(today);
      return;
    }
    if (preset === 'yesterday') {
      const yesterday = getAcademyDateValue(-1);
      setDeliveryFromDate(yesterday);
      setDeliveryToDate(yesterday);
      return;
    }
    if (preset === 'last7') {
      setDeliveryFromDate(getAcademyDateValue(-6));
      setDeliveryToDate(getAcademyDateValue());
    }
  };

  const unavailableDateLabel = isRtl ? 'تاريخ غير متوفر' : 'Date unavailable';
  const deliveryShownStart = visibleDeliveryLogs.length ? deliveryOffset + 1 : 0;
  const deliveryShownEnd = deliveryOffset + visibleDeliveryLogs.length;
  const deliveryRangeLabel = deliveryTotal
    ? isRtl
      ? `عرض ${deliveryShownStart} - ${deliveryShownEnd} من ${deliveryTotal}`
      : `Showing ${deliveryShownStart} - ${deliveryShownEnd} of ${deliveryTotal}`
    : isRtl
      ? `عرض ${deliveryShownStart} - ${deliveryShownEnd}`
      : `Showing ${deliveryShownStart} - ${deliveryShownEnd}`;
  const pageLabel = isRtl
    ? `الصفحة ${currentPage} من ${totalPages}`
    : `Page ${currentPage} of ${totalPages}`;
  const scrollDeliveryListToTop = () => {
    window.requestAnimationFrame(() => {
      deliveryListTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };
  const goToPreviousPage = () => {
    setDeliveryOffset((current) => Math.max(0, current - DELIVERY_PAGE_SIZE));
    scrollDeliveryListToTop();
  };
  const goToNextPage = () => {
    setDeliveryOffset((current) => current + DELIVERY_PAGE_SIZE);
    scrollDeliveryListToTop();
  };

  return (
    <DashboardLayout>
      <div className="p-4 md:p-6 space-y-6" dir={isRtl ? 'rtl' : 'ltr'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Mail className="w-6 h-6 text-emerald-500" />
              {isRtl ? 'سجل تسليم البريد' : 'Email Delivery Logs'}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {isRtl
                ? 'مكان منفصل لمراجعة محاولات إرسال البريد الإلكتروني بدون البحث داخل صفحة الإشعارات.'
                : 'A dedicated place to review email send attempts without digging through the notifications page.'}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {isAdmin && <div className="bg-white dark:bg-slate-800 border rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold flex items-center gap-2">
                  <RefreshCw className="w-4 h-4" />
                  {isRtl ? 'حالة صندوق الإرسال' : 'Outbox Health'}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {isRtl
                    ? 'راقب الرسائل المنتظرة والمستحقة قبل أن تظهر كمشكلة عند العملاء.'
                    : 'Monitor queued and due emails before clients feel the delay.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => drainDueOutboxMutation.mutate()}
                  disabled={drainDueOutboxMutation.isPending}
                >
                  {drainDueOutboxMutation.isPending ? (
                    <Loader2 className="me-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="me-2 h-4 w-4" />
                  )}
                  {isRtl ? 'إرسال المستحق الآن' : 'Drain due now'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={outboxHealth?.bulkDeliveryControl?.mode === 'manual_paused' ? 'default' : 'outline'}
                  disabled={setBulkDeliveryPausedMutation.isPending}
                  onClick={() => {
                    const currentlyManualPaused = outboxHealth?.bulkDeliveryControl?.mode === 'manual_paused';
                    const prompt = currentlyManualPaused
                      ? (isRtl ? 'إعادة الإرسال الجماعي إلى الوضع التلقائي؟' : 'Return bulk email delivery to automatic control?')
                      : (isRtl ? 'إيقاف جميع رسائل البريد الجماعية مؤقتاً؟' : 'Pause all bulk email delivery?');
                    if (window.confirm(prompt)) {
                      setBulkDeliveryPausedMutation.mutate({ paused: !currentlyManualPaused });
                    }
                  }}
                >
                  {setBulkDeliveryPausedMutation.isPending ? (
                    <Loader2 className="me-2 h-4 w-4 animate-spin" />
                  ) : outboxHealth?.bulkDeliveryControl?.mode === 'manual_paused' ? (
                    <Play className="me-2 h-4 w-4" />
                  ) : (
                    <Pause className="me-2 h-4 w-4" />
                  )}
                  {outboxHealth?.bulkDeliveryControl?.mode === 'manual_paused'
                    ? (isRtl ? 'العودة للوضع التلقائي' : 'Return to automatic')
                    : (isRtl ? 'إيقاف الإرسال الجماعي' : 'Pause bulk delivery')}
                </Button>
              </div>
            </div>

            <div className={`rounded-lg border px-4 py-3 text-sm ${outboxHealth?.bulkDeliveryControl?.isPaused
              ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/20 dark:text-amber-100'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-100'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">
                  {outboxHealthLoading
                    ? (isRtl ? 'جارٍ تحميل حالة الإرسال الجماعي...' : 'Loading bulk delivery status...')
                    : outboxHealth?.bulkDeliveryControl?.isPaused
                      ? (isRtl ? 'الإرسال الجماعي متوقف مؤقتاً' : 'Bulk delivery is paused')
                      : (isRtl ? 'الإرسال الجماعي يعمل تلقائياً' : 'Bulk delivery is running automatically')}
                </span>
                <Badge variant="outline">
                  {outboxHealth?.bulkDeliveryControl?.mode === 'manual_paused'
                    ? (isRtl ? 'إيقاف يدوي' : 'Manual pause')
                    : (isRtl ? 'تحكم تلقائي' : 'Automatic control')}
                </Badge>
              </div>
              {outboxHealth?.bulkDeliveryControl?.reason && (
                <p className="mt-1 text-xs opacity-80">
                  {outboxHealth.bulkDeliveryControl.reason === 'priority_delivery_delayed'
                    ? (isRtl ? 'تم الإيقاف لأن البريد العاجل متأخر أكثر من خمس دقائق.' : 'Paused because priority email is delayed by more than five minutes.')
                    : (isRtl ? 'تم الإيقاف يدوياً بواسطة الإدارة.' : 'Paused manually by an administrator.')}
                </p>
              )}
              {outboxHealth?.bulkDeliveryControl?.healthySince && (
                <p className="mt-1 text-xs opacity-80">
                  {isRtl
                    ? 'تمت استعادة صحة البريد العاجل؛ سيستأنف الإرسال بعد عشر دقائق مستقرة.'
                    : 'Priority email is healthy again; bulk delivery resumes after ten stable minutes.'}
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
              <div className="rounded-lg border bg-slate-50 px-3 py-2 dark:bg-slate-900/40">
                <p className="text-xs text-muted-foreground">{isRtl ? 'معلقة' : 'Pending'}</p>
                <p className="text-lg font-semibold">{outboxHealthLoading ? '...' : outboxHealth?.pending ?? 0}</p>
              </div>
              <div className={`rounded-lg border px-3 py-2 ${outboxHealth?.duePending ? 'bg-amber-50 dark:bg-amber-900/10' : 'bg-slate-50 dark:bg-slate-900/40'}`}>
                <p className={`text-xs ${outboxHealth?.duePending ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground'}`}>{isRtl ? 'مستحقة الآن' : 'Due Now'}</p>
                <p className={`text-lg font-semibold ${outboxHealth?.duePending ? 'text-amber-700 dark:text-amber-300' : ''}`}>{outboxHealthLoading ? '...' : outboxHealth?.duePending ?? 0}</p>
              </div>
              <div className={`rounded-lg border px-3 py-2 ${outboxHealth?.staleDuePending ? 'bg-red-50 dark:bg-red-900/10' : 'bg-slate-50 dark:bg-slate-900/40'}`}>
                <p className={`text-xs ${outboxHealth?.staleDuePending ? 'text-red-700 dark:text-red-300' : 'text-muted-foreground'}`}>{isRtl ? 'متأخرة' : 'Stale Due'}</p>
                <p className={`text-lg font-semibold ${outboxHealth?.staleDuePending ? 'text-red-700 dark:text-red-300' : ''}`}>{outboxHealthLoading ? '...' : outboxHealth?.staleDuePending ?? 0}</p>
              </div>
              <div className="rounded-lg border bg-slate-50 px-3 py-2 dark:bg-slate-900/40">
                <p className="text-xs text-muted-foreground">{isRtl ? 'ردود الدعم المستحقة' : 'Support Due'}</p>
                <p className="text-lg font-semibold">{outboxHealthLoading ? '...' : outboxHealth?.supportReplyDue ?? 0}</p>
              </div>
              <div className="rounded-lg border bg-slate-50 px-3 py-2 dark:bg-slate-900/40">
                <p className="text-xs text-muted-foreground">{isRtl ? 'فشل قابل للإعادة' : 'Retryable Failed'}</p>
                <p className="text-lg font-semibold">{outboxHealthLoading ? '...' : outboxHealth?.failedDue ?? 0}</p>
              </div>
              <div className={`rounded-lg border px-3 py-2 ${outboxHealth?.deadLetter ? 'bg-red-50 dark:bg-red-900/10' : 'bg-slate-50 dark:bg-slate-900/40'}`}>
                <p className={`text-xs ${outboxHealth?.deadLetter ? 'text-red-700 dark:text-red-300' : 'text-muted-foreground'}`}>{isRtl ? 'فشل نهائي' : 'Dead Letter'}</p>
                <p className={`text-lg font-semibold ${outboxHealth?.deadLetter ? 'text-red-700 dark:text-red-300' : ''}`}>{outboxHealthLoading ? '...' : outboxHealth?.deadLetter ?? 0}</p>
              </div>
            </div>

            {outboxHealth?.supportStaff && (
              <div role="status" className="rounded-lg border px-3 py-2 text-sm">
                <p className="font-medium">{isRtl ? 'تنبيهات محادثات الدعم للفريق' : 'Staff support conversation alerts'}</p>
                <p className="text-xs text-muted-foreground">
                  {outboxHealth.supportStaff.mode === 'shadow'
                    ? (isRtl ? 'مراقبة فقط؛ لم يتغير الإرسال الحالي.' : 'Observation only; current sending is unchanged.')
                    : (isRtl ? `معلقة: ${outboxHealth.supportStaff.pending}، قيد الإرسال: ${outboxHealth.supportStaff.processing}`
                      : `Pending: ${outboxHealth.supportStaff.pending}, processing: ${outboxHealth.supportStaff.processing}`)}
                </p>
                {(outboxHealth.supportStaff.review > 0 || outboxHealth.supportStaff.failed > 0 || outboxHealth.supportStaff.stale) && (
                  <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                    {isRtl ? `تحتاج متابعة: ${outboxHealth.supportStaff.review}، فشل الإرسال: ${outboxHealth.supportStaff.failed}. راجع سجل التسليم وحالة المحادثات قبل إعادة الإرسال.`
                      : `Needs review: ${outboxHealth.supportStaff.review}, failed: ${outboxHealth.supportStaff.failed}. Check delivery evidence and conversation status before resending.`}
                  </p>
                )}
                {outboxHealth.supportStaff.stale && <p className="text-xs text-amber-700 dark:text-amber-300">{isRtl ? 'بعض تنبيهات الفريق متأخرة وتحتاج إلى متابعة.' : 'Some staff alerts are delayed and need attention.'}</p>}
                {!!outboxHealth.supportStaff.issues?.length && (
                  <ul className="mt-2 space-y-1 text-xs">
                    {outboxHealth.supportStaff.issues.map(issue => (
                      <li key={issue.id}>
                        <a className="underline underline-offset-2" href={`/admin/support?conversationId=${issue.conversationId}`}>
                          {isRtl ? `محادثة ${issue.conversationId} — ${issue.state === 'review' ? 'تحتاج مراجعة التسليم' : 'فشل الإرسال'}`
                            : `Conversation ${issue.conversationId} — ${issue.state === 'review' ? 'delivery needs review' : 'send failed'}`}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
              <span>
                {isRtl ? 'أقدم معلقة: ' : 'Oldest pending: '}
                {formatRelativeEmailAge(outboxHealth?.oldestPendingCreatedAt, isRtl ? 'لا يوجد' : 'none')}
              </span>
              <span>
                {isRtl ? 'أقدم موعد مستحق: ' : 'Oldest due: '}
                {formatRelativeEmailAge(outboxHealth?.oldestDueNextAttemptAt, isRtl ? 'لا يوجد' : 'none')}
              </span>
              <span>
                {isRtl ? 'آخر إرسال: ' : 'Last sent: '}
                {formatDeliveryLogTimestamp(outboxHealth?.lastSentAt, isRtl ? 'ar-EG' : 'en-US', isRtl ? 'غير متوفر' : 'unavailable')}
              </span>
            </div>

            {drainDueOutboxMutation.data && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-100">
                {isRtl
                  ? `تمت المحاولة: ${drainDueOutboxMutation.data.total.claimed}، تم الإرسال: ${drainDueOutboxMutation.data.total.sent}، فشل: ${drainDueOutboxMutation.data.total.failed}، تخطي: ${drainDueOutboxMutation.data.total.skipped}.`
                  : `Claimed ${drainDueOutboxMutation.data.total.claimed}, sent ${drainDueOutboxMutation.data.total.sent}, failed ${drainDueOutboxMutation.data.total.failed}, skipped ${drainDueOutboxMutation.data.total.skipped}.`}
              </div>
            )}
          </div>}

          <div ref={deliveryListTopRef} className="bg-white dark:bg-slate-800 border rounded-xl p-5 space-y-4 scroll-mt-6">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h3 className="font-semibold flex items-center gap-2">
                  <Mail className="w-4 h-4" />
                  {isRtl ? 'سجل تسليم البريد' : 'Email Delivery Logs'}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {isRtl
                    ? 'ابحث باسم العميل أو بريده. إذا لم يظهر أي سجل، فهذا يعني أنه لم يتم تسجيل محاولة إرسال من المسارات التي تمر عبر المرسل المركزي.'
                    : 'Search by client name or email. If no rows appear, no send attempt was recorded through the central sender path.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex rounded-lg border p-1 text-xs dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setDeliveryView('grouped')}
                    className={`rounded-md px-3 py-1.5 ${deliveryView === 'grouped' ? 'bg-emerald-600 text-white' : 'text-muted-foreground hover:bg-slate-100 dark:hover:bg-slate-900'}`}
                  >
                    {isRtl ? 'مجمّع' : 'Grouped'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryView('detailed')}
                    className={`rounded-md px-3 py-1.5 ${deliveryView === 'detailed' ? 'bg-emerald-600 text-white' : 'text-muted-foreground hover:bg-slate-100 dark:hover:bg-slate-900'}`}
                  >
                    {isRtl ? 'تفصيلي' : 'Detailed'}
                  </button>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={deliveryOffset === 0 || deliveryLogsLoading}
                  onClick={goToPreviousPage}
                >
                  {isRtl ? 'السابق' : 'Previous'}
                </Button>
                <span className="rounded-md border px-3 py-2 text-xs font-medium text-muted-foreground dark:border-slate-700">
                  {pageLabel}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!hasOlderDeliveryLogs || deliveryLogsLoading}
                  onClick={goToNextPage}
                >
                  {isRtl ? 'التالي' : 'Next'}
                </Button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-7">
              <div className="rounded-lg border bg-slate-50 px-3 py-2 dark:bg-slate-900/40">
                <p className="text-xs text-muted-foreground">{isRtl ? 'المحاولات المطابقة' : 'Matching Attempts'}</p>
                <p className="text-lg font-semibold">{deliverySummaryLoading ? '...' : deliveryStats.total}</p>
              </div>
              <div className="rounded-lg border bg-emerald-50 px-3 py-2 dark:bg-emerald-900/10">
                <p className="text-xs text-emerald-700 dark:text-emerald-300">{isRtl ? 'قَبِلها المزود' : 'Provider Accepted'}</p>
                <p className="text-lg font-semibold text-emerald-700 dark:text-emerald-300">{deliverySummaryLoading ? '...' : deliveryStats.sent}</p>
              </div>
              <div className="rounded-lg border bg-emerald-50 px-3 py-2 dark:bg-emerald-900/10">
                <p className="text-xs text-emerald-700 dark:text-emerald-300">{isRtl ? 'تم التسليم' : 'Delivered'}</p>
                <p className="text-lg font-semibold text-emerald-700 dark:text-emerald-300">{deliverySummaryLoading ? '...' : deliveryStats.delivered}</p>
              </div>
              <div className="rounded-lg border bg-orange-50 px-3 py-2 dark:bg-orange-900/10">
                <p className="text-xs text-orange-700 dark:text-orange-300">{isRtl ? 'مؤجل / مرتد / شكوى' : 'Deferred / bounced / complaints'}</p>
                <p className="text-lg font-semibold text-orange-700 dark:text-orange-300">{deliverySummaryLoading ? '...' : deliveryStats.bounced}</p>
              </div>
              <div className="rounded-lg border bg-red-50 px-3 py-2 dark:bg-red-900/10">
                <p className="text-xs text-red-700 dark:text-red-300">{isRtl ? 'فشل' : 'Failed'}</p>
                <p className="text-lg font-semibold text-red-700 dark:text-red-300">{deliverySummaryLoading ? '...' : deliveryStats.failed}</p>
              </div>
              <div className="rounded-lg border bg-amber-50 px-3 py-2 dark:bg-amber-900/10">
                <p className="text-xs text-amber-700 dark:text-amber-300">{isRtl ? 'تم التخطي' : 'Skipped'}</p>
                <p className="text-lg font-semibold text-amber-700 dark:text-amber-300">{deliverySummaryLoading ? '...' : deliveryStats.skipped}</p>
              </div>
              <div className="rounded-lg border bg-teal-50 px-3 py-2 dark:bg-teal-900/10">
                <p className="text-xs text-teal-700 dark:text-teal-300">{isRtl ? 'مجموعات الصفحة' : 'Page Groups'}</p>
                <p className="text-lg font-semibold text-teal-700 dark:text-teal-300">{deliveryStats.grouped}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {DELIVERY_CATEGORIES.map((category) => (
                <Button
                  key={category.key}
                  type="button"
                  variant={deliveryCategory === category.key ? 'default' : 'outline'}
                  size="sm"
                  aria-pressed={deliveryCategory === category.key}
                  onClick={() => setDeliveryCategory(category.key)}
                  className={deliveryCategory === category.key ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : ''}
                >
                  {isRtl ? category.labelAr : category.labelEn}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {([
                { key: 'all', labelEn: 'All dates', labelAr: 'كل التواريخ' },
                { key: 'today', labelEn: 'Today', labelAr: 'اليوم' },
                { key: 'yesterday', labelEn: 'Yesterday', labelAr: 'أمس' },
                { key: 'last7', labelEn: 'Last 7 days', labelAr: 'آخر 7 أيام' },
                { key: 'custom', labelEn: 'Custom', labelAr: 'مخصص' },
              ] as Array<{ key: DeliveryDatePreset; labelEn: string; labelAr: string }>).map((preset) => (
                <Button
                  key={preset.key}
                  type="button"
                  variant={deliveryDatePreset === preset.key ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => applyDeliveryDatePreset(preset.key)}
                  className={deliveryDatePreset === preset.key ? 'bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : ''}
                >
                  {isRtl ? preset.labelAr : preset.labelEn}
                </Button>
              ))}
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              <div className="xl:col-span-2">
                <label className="text-sm font-medium">{isRtl ? 'بحث المستلم' : 'Recipient Search'}</label>
                <input
                  value={recipientQueryDraft}
                  onChange={(e) => setRecipientQueryDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') applyTextFilters(); }}
                  className="w-full mt-1 border rounded px-3 py-2 text-sm dark:bg-slate-900 dark:border-slate-700"
                  placeholder={isRtl ? 'اسم العميل أو البريد الإلكتروني' : 'Client name or email'}
                />
              </div>
              <div>
                <label className="text-sm font-medium">{isRtl ? 'الحالة' : 'Status'}</label>
                <select
                  value={deliveryStatus}
                  onChange={(e) => setDeliveryStatus(e.target.value as DeliveryStatus)}
                  className="w-full mt-1 border rounded px-3 py-2 text-sm dark:bg-slate-900 dark:border-slate-700"
                >
                  <option value="all">{isRtl ? 'الكل' : 'All'}</option>
                  <option value="sent">{isRtl ? 'قَبِلها المزود' : 'Provider accepted'}</option>
                  <option value="deferred">{isRtl ? 'مؤجل لدى المزود' : 'Provider deferred'}</option>
                  <option value="delivered">{isRtl ? 'تم التسليم' : 'Delivered'}</option>
                  <option value="bounced_soft">{isRtl ? 'ارتداد مؤقت' : 'Soft bounce'}</option>
                  <option value="bounced_hard">{isRtl ? 'ارتداد نهائي' : 'Hard bounce'}</option>
                  <option value="rejected">{isRtl ? 'رفضها المزود' : 'Provider rejected'}</option>
                  <option value="complained">{isRtl ? 'شكوى بريد مزعج' : 'Spam complaint'}</option>
                  <option value="failed">{isRtl ? 'فشل' : 'Failed'}</option>
                  <option value="skipped_unsubscribed">{isRtl ? 'تخطي: إلغاء الاشتراك' : 'Skipped: Unsubscribed'}</option>
                  <option value="skipped_suppressed">{isRtl ? 'تخطي: محظور نهائياً' : 'Skipped: Suppressed'}</option>
                  <option value="skipped_deduped">{isRtl ? 'تخطي: مكرر' : 'Skipped: Deduped'}</option>
                  <option value="skipped_renewed">{isRtl ? 'تخطي: تم التجديد' : 'Skipped: Renewed'}</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-medium">{isRtl ? 'نوع الحدث' : 'Event Type'}</label>
                <input
                  value={deliveryEventTypeDraft}
                  onChange={(e) => setDeliveryEventTypeDraft(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') applyTextFilters(); }}
                  className="w-full mt-1 border rounded px-3 py-2 text-sm dark:bg-slate-900 dark:border-slate-700"
                  placeholder={isRtl ? 'مثال: welcome' : 'Example: welcome'}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium">{isRtl ? 'من' : 'From'}</label>
                  <input
                    type="date"
                    value={deliveryFromDate}
                    onChange={(e) => { setDeliveryDatePreset('custom'); setDeliveryFromDate(e.target.value); }}
                    className="w-full mt-1 border rounded px-3 py-2 text-sm dark:bg-slate-900 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">{isRtl ? 'إلى' : 'To'}</label>
                  <input
                    type="date"
                    value={deliveryToDate}
                    onChange={(e) => { setDeliveryDatePreset('custom'); setDeliveryToDate(e.target.value); }}
                    className="w-full mt-1 border rounded px-3 py-2 text-sm dark:bg-slate-900 dark:border-slate-700"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" onClick={applyTextFilters} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                {isRtl ? 'تطبيق البحث' : 'Apply search'}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={clearTextFilters}>
                {isRtl ? 'مسح البحث' : 'Clear search'}
              </Button>
              <p className="text-xs text-muted-foreground">
                {isRtl
                  ? 'لن تُرسل استعلامات أثناء الكتابة. البريد الكامل يستخدم بحثاً مطابقاً ومفهرساً.'
                  : 'Typing does not query the database. A complete email uses an indexed exact match.'}
              </p>
            </div>

            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-100 space-y-1">
              <p>{isRtl ? 'إذا لم تجد أي صف: لم تُسجَّل محاولة إرسال من هذا المسار بعد.' : 'If you find no rows: no send attempt has been logged for that flow yet.'}</p>
              <p>{isRtl ? 'تنبيهات انتهاء الاشتراك، LexAI، التجديد، الترحيب، الإنجازات، والخمول موجودة تحت تصنيف الاشتراكات.' : 'Subscription expiry, LexAI expiry, renewal, welcome, milestone, and inactivity emails are under Lifecycle.'}</p>
              <p>{isRtl ? 'إذا كانت الحالة فشل: راجع رسالة الخطأ لمعرفة رفض ZeptoMail أو فشل المزود.' : 'If status is failed: inspect the error message for provider rejection or transport failure.'}</p>
              <p>{isRtl
                ? `الأوقات ${ACADEMY_TIME_LABEL_AR}. قبول ZeptoMail يؤكد بدء الإرسال. استلام خادم البريد لا يحدد وقت ظهور الرسالة أو إشعار الهاتف.`
                : `Times shown in ${ACADEMY_TIME_LABEL_EN}. ZeptoMail acceptance starts delivery. Mail server confirmation cannot tell when an inbox or phone displayed the message.`}</p>
              <p>{isRtl ? 'ردود الدعم البشري تُرسل الآن كإشعار داخل المنصة وبريد إلكتروني للعميل دائماً، بغض النظر عن حالة اتصاله.' : 'Human support replies now create both an in-app notification and a client email, regardless of online status.'}</p>
              {!!deliverySummary?.legacyTimestampCount && (
                <p>
                  {isRtl
                    ? `${deliverySummary.legacyTimestampCount} سجل قديم لديه وقت غير دقيق من مرحلة التسجيل الأولى؛ السجلات الجديدة تُحفظ بوقت فعلي.`
                    : `${deliverySummary.legacyTimestampCount} older rows have legacy unknown timestamps from the first audit rollout; new rows are timestamped normally.`}
                </p>
              )}
            </div>
          </div>

          {deliveryLogsLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin" /></div>
          ) : !visibleDeliveryLogs.length ? (
            <div className="text-center py-12 text-muted-foreground bg-white dark:bg-slate-800 border rounded-xl">
              <Mail className="w-10 h-10 mx-auto mb-3 text-gray-300" />
              <p>{isRtl ? 'لا توجد سجلات مطابقة' : 'No matching delivery logs'}</p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-800 border rounded-xl overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b px-4 py-3 text-xs text-muted-foreground dark:border-slate-700">
                <span>{deliveryRangeLabel}</span>
                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline rounded-md border px-3 py-2 font-medium dark:border-slate-700">
                    {pageLabel}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={deliveryOffset === 0 || deliveryLogsLoading}
                    onClick={goToPreviousPage}
                  >
                    {isRtl ? 'السابق' : 'Previous'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!hasOlderDeliveryLogs || deliveryLogsLoading}
                    onClick={goToNextPage}
                  >
                    {isRtl ? 'التالي' : 'Next'}
                  </Button>
                </div>
              </div>

              {deliveryView === 'grouped' ? (
                <div className="divide-y dark:divide-slate-700">
                  {deliveryGroups.map((group: any) => {
                    const isExpanded = !!expandedDeliveryGroups[group.key];
                    const metadataText = formatMetadata(group.metadata);

                    return (
                      <div key={group.key} className="p-4">
                        <button
                          type="button"
                          onClick={() => setExpandedDeliveryGroups((current) => ({ ...current, [group.key]: !isExpanded }))}
                          className="flex w-full flex-col gap-3 text-start lg:flex-row lg:items-start lg:justify-between"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {isExpanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                              <Badge variant="outline">{group.eventType}</Badge>
                              {group.templateId && <Badge variant="secondary">{group.templateId}</Badge>}
                              <Badge className={getStatusBadgeClass(group.status)}>
                                {getStatusLabel(group.status, isRtl)}
                              </Badge>
                            </div>
                            <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">{group.subject}</p>
                            <p className="text-xs text-muted-foreground">
                              {formatDeliveryLogTimestamp(group.latestCreatedAt, isRtl ? 'ar-EG' : 'en-US', unavailableDateLabel)}
                              {' - '}
                              {group.provider || (isRtl ? 'مزود غير محدد' : 'No provider')}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2 lg:justify-end">
                            <Badge className="bg-slate-100 text-slate-800 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-100">
                              {isRtl ? `المستلمون ${group.recipientCount}` : `Recipients ${group.recipientCount}`}
                            </Badge>
                            <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-200">
                              {isRtl ? `تم بنجاح ${group.sentCount}` : `Successful ${group.sentCount}`}
                            </Badge>
                            {group.failedCount > 0 && (
                              <Badge className="bg-red-100 text-red-800 hover:bg-red-100 dark:bg-red-900/40 dark:text-red-200">
                                {isRtl ? `فشل ${group.failedCount}` : `Failed ${group.failedCount}`}
                              </Badge>
                            )}
                            {group.skippedCount > 0 && (
                              <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/40 dark:text-amber-200">
                                {isRtl ? `تم التخطي ${group.skippedCount}` : `Skipped ${group.skippedCount}`}
                              </Badge>
                            )}
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="mt-4 space-y-3 rounded-lg border bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/40">
                            {group.errorMessage && (
                              <div className="rounded border border-red-100 bg-red-50 p-2 text-xs text-red-700 dark:border-red-900/40 dark:bg-red-950/20 dark:text-red-300">
                                {group.errorMessage}
                              </div>
                            )}
                            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                              {group.recipients.map((recipient: any) => (
                                <div key={recipient.id} className="rounded-md border bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-950/40">
                                  <div className="font-medium text-gray-900 dark:text-gray-100">{recipient.recipientName || recipient.recipientEmail}</div>
                                  {recipient.recipientName && <div className="text-muted-foreground">{recipient.recipientEmail}</div>}
                                  <div className="mt-1 flex items-center gap-2">
                                    {['sent', 'delivered'].includes(recipient.status)
                                      ? <MailCheck className="h-3.5 w-3.5 text-emerald-600" />
                                      : <MailX className={`h-3.5 w-3.5 ${String(recipient.status || '').startsWith('skipped_') ? 'text-amber-600' : 'text-red-600'}`} />}
                                    <span className="text-muted-foreground">{formatDeliveryLogTimestamp(recipient.createdAt, isRtl ? 'ar-EG' : 'en-US', unavailableDateLabel)}</span>
                                  </div>
                                  <RecommendationTiming log={recipient} ar={isRtl} />
                                </div>
                              ))}
                            </div>
                            {metadataText && (
                              <details>
                                <summary className="cursor-pointer text-xs text-emerald-700 dark:text-emerald-300">
                                  {isRtl ? 'عرض البيانات' : 'View metadata'}
                                </summary>
                                <pre className="mt-2 text-[11px] whitespace-pre-wrap break-words rounded bg-white dark:bg-slate-950/40 border dark:border-slate-700 p-2 text-muted-foreground">{metadataText}</pre>
                              </details>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50 dark:bg-slate-900/40 text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3 text-start">{isRtl ? 'التاريخ' : 'Date'}<br />{isRtl ? ACADEMY_TIME_LABEL_AR : ACADEMY_TIME_LABEL_EN}</th>
                        <th className="px-4 py-3 text-start">{isRtl ? 'المستلم' : 'Recipient'}</th>
                        <th className="px-4 py-3 text-start">{isRtl ? 'الحدث' : 'Event'}</th>
                        <th className="px-4 py-3 text-start">{isRtl ? 'الحالة' : 'Status'}</th>
                        <th className="px-4 py-3 text-start">{isRtl ? 'المزود' : 'Provider'}</th>
                        <th className="px-4 py-3 text-start">{isRtl ? 'الخطأ / البيانات' : 'Error / Metadata'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleDeliveryLogs.map((log: any) => {
                        const metadataText = formatMetadata(log.metadata);

                        return (
                          <tr key={log.id} className="border-t dark:border-slate-700 align-top">
                            <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                              {formatDeliveryLogTimestamp(log.createdAt, isRtl ? 'ar-EG' : 'en-US', unavailableDateLabel)}
                            </td>
                            <td className="px-4 py-3 min-w-[220px]">
                              <div className="font-medium text-gray-900 dark:text-gray-100">{log.recipientName || log.recipientEmail}</div>
                              {log.recipientName && (
                                <div className="text-xs text-muted-foreground mt-0.5">{log.recipientEmail}</div>
                              )}
                            </td>
                            <td className="px-4 py-3 min-w-[180px]">
                              <div className="font-medium">{log.eventType}</div>
                              {log.templateId && (
                                <div className="text-xs text-muted-foreground mt-0.5">{log.templateId}</div>
                              )}
                              <div className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{log.subject}</div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <Badge className={getStatusBadgeClass(log.status)}>
                                {getStatusLabel(log.status, isRtl)}
                              </Badge>
                              <RecommendationTiming log={log} ar={isRtl} />
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-xs">
                              <div>{log.provider || '-'}</div>
                              {log.providerEventName && <div className="mt-1 text-muted-foreground">{log.providerEventName}</div>}
                              {log.providerEventAt && getDeliveryMetadata(log)?.deliveryMode !== 'recipient_batch' && <div className="mt-1 text-muted-foreground">{formatDeliveryLogTimestamp(log.providerEventAt, isRtl ? 'ar-EG' : 'en-US', unavailableDateLabel)}</div>}
                              {log.providerRequestId && <div className="mt-1 max-w-[180px] truncate text-muted-foreground" title={log.providerRequestId}>{log.providerRequestId}</div>}
                            </td>
                            <td className="px-4 py-3 min-w-[260px]">
                              {log.errorMessage ? (
                                <div className="text-xs text-red-600 bg-red-50 border border-red-100 rounded p-2 dark:bg-red-950/20 dark:border-red-900/40 dark:text-red-300">
                                  {log.errorMessage}
                                </div>
                              ) : (
                                <span className="text-xs text-muted-foreground">-</span>
                              )}
                              {metadataText && (
                                <details className="mt-2">
                                  <summary className="cursor-pointer text-xs text-emerald-700 dark:text-emerald-300">
                                    {isRtl ? 'عرض البيانات' : 'View metadata'}
                                  </summary>
                                  <pre className="mt-2 text-[11px] whitespace-pre-wrap break-words rounded bg-gray-50 dark:bg-slate-900/40 border dark:border-slate-700 p-2 text-muted-foreground">{metadataText}</pre>
                                </details>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
