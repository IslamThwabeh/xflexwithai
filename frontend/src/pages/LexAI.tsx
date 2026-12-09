import { useAuth } from "@/_core/hooks/useAuth";
import { useEngagementTracker } from "@/_core/hooks/useEngagementTracker";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { FileUpload } from "@/components/FileUpload";
import { useLanguage } from "@/contexts/LanguageContext";
import { groupLexaiMessagesByDay } from "@/lib/lexaiMessages";
import {
  formatPendingActivationDate,
  getPendingActivationDaysLeft,
  getPendingActivationWindow,
} from "@/lib/pendingActivation";
import { trpc } from "@/lib/trpc";
import {
  Sparkles,
  Crown,
  CheckCircle2,
  ImageIcon,
  Trash2,
  BookOpen,
  MessageSquare,
  Building2,
  ArrowUpCircle,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { useState, useRef, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { Link } from "wouter";
import ClientLayout from "@/components/ClientLayout";
import LexaiAnalysisMessage from "@/components/LexaiAnalysisMessage";
import {
  readLexaiDraft,
  writeLexaiDraft,
  removeLexaiDraft,
  type LexaiGuidedFlow,
} from "@/lib/lexaiSession";
import {
  formatAcademyDateTime,
  ACADEMY_TIME_LABEL_AR,
  ACADEMY_TIME_LABEL_EN,
} from "../../../shared/academyLocale";
import type { LexaiResult } from "../../../shared/lexai";
import ClientGuideHelpButton from "@/components/ClientGuideHelpButton";

export default function LexAI() {
  const { user, loading: authLoading } = useAuth();
  const { track } = useEngagementTracker();
  const { language } = useLanguage();
  const isArabic = language === "ar";
  const utils = trpc.useUtils();

  const copy = {
    loading: isArabic ? "جاري التحميل..." : "Loading...",
    signInRequired: isArabic ? "تسجيل الدخول مطلوب" : "Sign In Required",
    signInToAccess: isArabic
      ? "يرجى تسجيل الدخول للوصول إلى LexAI"
      : "Please sign in to access LexAI",
    goHome: isArabic ? "العودة للرئيسية" : "Go to Home",
    title: isArabic ? "تحليل العملات LexAI" : "LexAI Currency Analysis",
    subscribeDesc: isArabic
      ? "احصل على تحليل وتوصيات تداول مدعومة بالذكاء الاصطناعي"
      : "Get AI-powered analysis and recommendations for your trading charts",
    featurePro: isArabic ? "تحليل احترافي" : "Professional Analysis",
    featureProDesc: isArabic
      ? "اكتشاف متقدم للأنماط وتحليل الاتجاه"
      : "Advanced chart pattern recognition and trend analysis",
    featureRealtime: isArabic ? "توصيات فورية" : "Real-time Recommendations",
    featureRealtimeDesc: isArabic
      ? "احصل على إشارات تداول ونقاط دخول/خروج واضحة"
      : "Get actionable trading signals and entry/exit points",
    featureUpload: isArabic ? "دعم رفع الشارت" : "Chart Upload Support",
    featureUploadDesc: isArabic
      ? "ارفع شارت التداول للحصول على تحليل مفصل"
      : "Upload your trading charts for detailed analysis",
    analysesPerMonth: isArabic
      ? "تحليل الشارت خلال صلاحية الخدمة"
      : "Chart analysis during service access",
    enterKey: isArabic ? "أدخل مفتاح LexAI" : "Enter LexAI key",
    activating: isArabic ? "جاري التفعيل..." : "Activating...",
    activateKey: isArabic ? "تفعيل المفتاح" : "Activate Key",
    noCommitment: isArabic
      ? "إلغاء الاشتراك في أي وقت. بدون التزام."
      : "Cancel anytime. No commitment required.",
    adminPreview: isArabic ? "وضع معاينة المسؤول" : "Admin preview mode",
    analysesRemaining: isArabic
      ? "تحليل متبقٍ هذا الشهر"
      : "analyses remaining this month",
    backHome: isArabic ? "العودة للرئيسية" : "Back to Home",
    monthlyUsage: isArabic ? "الاستخدام الشهري" : "Monthly Usage",
    remainingDays: isArabic
      ? "الأيام المتبقية من صلاحية المفتاح"
      : "Remaining Key Validity Days",
    daysSuffix: isArabic ? "يوم" : "days",
    chatTitle: isArabic ? "الدردشة مع LexAI" : "Chat with LexAI",
    chatDesc: isArabic
      ? "ارفع شارت أو اكتب طلب التحليل"
      : "Upload a chart or describe your analysis needs",
    loadingMessages: isArabic ? "جاري تحميل الرسائل..." : "Loading messages...",
    startAnalysis: isArabic ? "ابدأ التحليل" : "Start Your Analysis",
    startAnalysisDesc: isArabic
      ? "ارفع شارت تداول أو اطرح سؤالًا للبدء بالتحليل الذكي"
      : "Upload a trading chart or ask a question to get started with AI-powered analysis",
    monthlyLimitReached: isArabic
      ? "تم الوصول للحد الشهري"
      : "Monthly limit reached",
    renewOn: isArabic ? "سيتم التجديد في" : "Your subscription will renew on",
    m15Analysis: isArabic ? "تحليل M15" : "M15 Analysis",
    h4Analysis: isArabic ? "تحليل H4" : "H4 Analysis",
    singleImage: isArabic ? "صورة واحدة" : "Single Image",
    feedbackOnly: isArabic ? "مراجعة فقط" : "Feedback Only",
    feedbackImage: isArabic ? "مراجعة + صورة" : "Feedback + Image",
    timeframe: isArabic ? "الإطار الزمني" : "Timeframe",
    uploadChartImage: isArabic ? "رفع صورة الشارت" : "Upload Chart Image",
    yourAnalysis: isArabic ? "تحليلك" : "Your Analysis",
    analysisPlaceholder: isArabic
      ? "اكتب تحليلك الفني هنا..."
      : "Write your technical analysis here...",
    h4Hint: isArabic
      ? "أكمل تحليل M15 قبل طلب H4."
      : "Complete an M15 analysis before requesting H4.",
    cappedNotice: isArabic
      ? "الفكرة المشروطة تحتاج تأكيدًا ولا تنشئ أمرًا لدى الوسيط."
      : "Conditional ideas need confirmation and do not create broker orders.",
    analyzing: isArabic ? "جاري التحليل..." : "Analyzing...",
    runAnalysis: isArabic ? "تشغيل التحليل" : "Run Analysis",
    errUploadImageFirst: isArabic
      ? "يرجى رفع صورة أولاً"
      : "Please upload an image first",
    errEnterAnalysis: isArabic
      ? "يرجى إدخال التحليل"
      : "Please enter your analysis",
    errRequestFailed: isArabic ? "فشل الطلب" : "Request failed",
    errEnterKey: isArabic ? "يرجى إدخال المفتاح" : "Please enter a key",
    keyActivated: isArabic ? "تم تفعيل مفتاح LexAI" : "LexAI key activated",
    keyActivationFailed: isArabic
      ? "فشل تفعيل المفتاح"
      : "Key activation failed",
    keyRequired: isArabic
      ? "LexAI يتطلب مفتاح تسجيل مفعّل"
      : "LexAI requires an activated registration key",
    alreadyHaveKeyTitle: isArabic
      ? "لدي مفتاح مسجل مسبقًا"
      : "I already have an assigned key",
    emailForAssignedKey: isArabic
      ? "أدخل البريد الإلكتروني المرتبط بالمفتاح"
      : "Enter the email assigned to your key",
    verifyEmailKey: isArabic ? "التحقق بالبريد الإلكتروني" : "Verify by Email",
    verifying: isArabic ? "جاري التحقق..." : "Verifying...",
    assignedKeyVerified: isArabic
      ? "تم التحقق من المفتاح المرتبط بالبريد بنجاح"
      : "Assigned key verified successfully",
    deleteHistory: isArabic ? "حذف سجل المحادثة" : "Delete Chat History",
    deleteHistoryDone: isArabic
      ? "تم حذف سجل المحادثة"
      : "Chat history deleted",
    deleteHistoryConfirmTitle: isArabic
      ? "تأكيد حذف سجل المحادثة"
      : "Confirm Chat History Deletion",
    deleteHistoryConfirmDesc: isArabic
      ? "سيتم حذف جميع الرسائل القديمة نهائيًا. هل تريد المتابعة؟"
      : "This will permanently delete all old messages. Continue?",
    confirmDelete: isArabic ? "نعم، احذف" : "Yes, delete",
    cancelDelete: isArabic ? "إلغاء" : "Cancel",
    flowGreeting: isArabic
      ? "اهلا بك، تفضل بالاختيار مما يلي:"
      : "Welcome, please choose one option:",
    flowSpecialized: isArabic
      ? "تحليل تشارت متخصص"
      : "Specialized Chart Analysis",
    flowSingle: isArabic
      ? "تحليل فريم واحد (اي فريم)"
      : "Single Timeframe Analysis",
    flowWithFeedback: isArabic
      ? "فريم مع تحليلي الشخصي"
      : "Frame + My Analysis",
    flowRestart: isArabic ? "ابدأ من جديد" : "Start Over",
    chooseOptionFirst: isArabic
      ? "يرجى اختيار نوع التحليل أولاً"
      : "Please choose an analysis option first",
    uploadM15First: isArabic
      ? "📊 لتحليل متخصص، الرجاء إرسال صورة الشارت للإطار 15 دقيقة أولاً"
      : "For specialized analysis, upload M15 chart first",
    uploadH4Second: isArabic
      ? "✅ تم تحليل الإطار 15 دقيقة. الرجاء إرسال صورة الإطار 4 ساعات لنفس زوج العملات للتحليل المتكامل."
      : "M15 completed. Please upload H4 chart for full analysis.",
    uploadH4Label: isArabic ? "رفع صورة شارت H4" : "Upload H4 Chart Image",
    m15Done: isArabic ? "تم تحليل M15 بنجاح" : "M15 analyzed successfully",
    flowDoneBackMenu: isArabic
      ? "✅ تم التحليل بنجاح. يمكنك اختيار عملية جديدة من القائمة."
      : "Analysis completed. You can start a new flow from the menu.",
    restartDone: isArabic ? "تمت إعادة ضبط الجلسة" : "Session reset",
    runM15: isArabic ? "تحليل M15" : "Analyze M15",
    runH4: isArabic ? "تحليل H4" : "Analyze H4",
    cancelFlow: isArabic ? "إلغاء" : "Cancel",
  };

  const { data: subscription, isLoading: subLoading } =
    trpc.lexai.getSubscription.useQuery();
  const { data: messages, isLoading: messagesLoading } =
    trpc.lexai.getMessages.useQuery();
  const { data: adminCheck, isLoading: adminLoading } =
    trpc.auth.isAdmin.useQuery(undefined, {
      enabled: !!user,
    });
  const { data: serviceAccessSummary, isLoading: serviceAccessLoading } =
    trpc.subscriptions.serviceAccessSummary.useQuery(undefined, {
      enabled: !!user,
    });
  const { data: activationStatus, isLoading: activationStatusLoading } =
    trpc.subscriptions.activationStatus.useQuery(undefined, {
      enabled: !!user,
    });
  const { data: onboardingStatus, isLoading: onboardingLoading } =
    trpc.onboarding.isComplete.useQuery(undefined, {
      enabled: !!user,
    });
  const { data: upgradeEligibility, isLoading: upgradeLoading } =
    trpc.upgrade.checkEligibility.useQuery(undefined, {
      enabled: !!user,
    });
  const { studyPeriodDays, entitlementDays } =
    getPendingActivationWindow(activationStatus);
  const activationDeadline = formatPendingActivationDate(
    activationStatus?.maxActivationDate,
    isArabic
  );
  const activationDaysLeft = getPendingActivationDaysLeft(
    activationStatus?.maxActivationDate
  );

  const uploadImage = trpc.lexai.uploadImage.useMutation();
  const analyzeM15 = trpc.lexai.analyzeM15.useMutation();
  const analyzeH4 = trpc.lexai.analyzeH4.useMutation();
  const analyzeSingle = trpc.lexai.analyzeSingle.useMutation();
  const analyzeFeedback = trpc.lexai.analyzeFeedback.useMutation();
  const analyzeFeedbackWithImage =
    trpc.lexai.analyzeFeedbackWithImage.useMutation();
  const clearHistory = trpc.lexai.clearHistory.useMutation();

  const [guidedFlow, setGuidedFlow] = useState<LexaiGuidedFlow>("menu");
  const [sessionKey, setSessionKey] = useState<string>(() =>
    crypto.randomUUID()
  );
  const [parentRequestKey, setParentRequestKey] = useState<string | null>(null);
  const [pendingRequest, setPendingRequest] = useState<{
    key: string;
    fingerprint: string;
  } | null>(null);
  const pendingRef = useRef<typeof pendingRequest>(null);
  const requestInFlightRef = useRef(false);
  const [requestState, setRequestState] = useState<
    "idle" | "pending" | "unknown"
  >("idle");
  const [statusChecking, setStatusChecking] = useState(false);
  const [draftOwner, setDraftOwner] = useState<number | null>(null);
  const currentUserIdRef = useRef(user?.id);
  currentUserIdRef.current = user?.id;
  const activeSessionRef = useRef(sessionKey);
  activeSessionRef.current = sessionKey;
  const [imageUrl, setImageUrl] = useState("");
  const [h4ImageUrl, setH4ImageUrl] = useState("");
  const [timeframe, setTimeframe] = useState("M15");
  const [userAnalysis, setUserAnalysis] = useState("");
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [expandedMessageDays, setExpandedMessageDays] = useState<
    Record<string, boolean>
  >({});
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user || user.id <= 0) return;
    const draft = readLexaiDraft(sessionStorage, user.id);
    if (draft) {
      setGuidedFlow(draft.flow);
      setSessionKey(draft.sessionKey);
      setParentRequestKey(draft.parentRequestKey);
      setImageUrl(draft.imageUrl);
      setH4ImageUrl(draft.h4ImageUrl);
      setTimeframe(draft.timeframe);
      setUserAnalysis(draft.userAnalysis);
      pendingRef.current = draft.pending;
      setPendingRequest(draft.pending);
      setRequestState(draft.pending ? "unknown" : "idle");
    } else {
      setGuidedFlow("menu");
      setSessionKey(crypto.randomUUID());
      setParentRequestKey(null);
      setImageUrl("");
      setH4ImageUrl("");
      setTimeframe("M15");
      setUserAnalysis("");
      pendingRef.current = null;
      setPendingRequest(null);
      setRequestState("idle");
    }
    requestInFlightRef.current = false;
    setDraftOwner(user.id);
  }, [user?.id]);
  useEffect(() => {
    if (!user || user.id <= 0 || draftOwner !== user.id) return;
    writeLexaiDraft(sessionStorage, user.id, {
      flow: guidedFlow,
      sessionKey,
      parentRequestKey,
      imageUrl,
      h4ImageUrl,
      timeframe,
      userAnalysis,
      pending: pendingRequest,
    });
  }, [
    user?.id,
    draftOwner,
    guidedFlow,
    sessionKey,
    parentRequestKey,
    imageUrl,
    h4ImageUrl,
    timeframe,
    userAnalysis,
    pendingRequest,
  ]);

  // Auto-scroll to bottom when messages load or change
  useEffect(() => {
    const scrollToBottom = () => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    };
    // Scroll immediately and after a short delay to ensure DOM is rendered
    scrollToBottom();
    const timer = setTimeout(scrollToBottom, 100);
    return () => clearTimeout(timer);
  }, [messages, messagesLoading]);

  const sortedMessages = useMemo(() => {
    return (messages ?? []).slice().sort((a, b) => {
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
  }, [messages]);
  const messageDayGroups = useMemo(
    () =>
      groupLexaiMessagesByDay(
        sortedMessages,
        language === "ar" ? "ar-EG" : "en-US"
      ),
    [language, sortedMessages]
  );

  useEffect(() => {
    const latestDay = messageDayGroups.at(-1)?.key;
    if (!latestDay) {
      setExpandedMessageDays({});
      return;
    }

    setExpandedMessageDays(current => {
      if (current[latestDay]) return current;
      return { ...current, [latestDay]: true };
    });
  }, [messageDayGroups]);

  const isAdmin = !!adminCheck?.isAdmin;
  const frozenSubscription =
    subscription?.kind === "frozen" ? subscription : null;
  const isFrozenSub = !!frozenSubscription;
  const activeSubscription =
    subscription?.kind === "active" ? subscription : null;
  const lexaiAccess = serviceAccessSummary?.lexai;
  const hasTimedLexaiAccess =
    lexaiAccess?.status === "active" || lexaiAccess?.status === "expiring";
  const hasActiveSubscription =
    hasTimedLexaiAccess && !!activeSubscription?.isActive;

  const isBusy =
    statusChecking ||
    uploadImage.isPending ||
    analyzeM15.isPending ||
    analyzeH4.isPending ||
    analyzeSingle.isPending ||
    analyzeFeedback.isPending ||
    analyzeFeedbackWithImage.isPending ||
    clearHistory.isPending;

  const isArabicText = (value: string) => /[\u0600-\u06FF]/.test(value);

  const remainingDays = useMemo(() => {
    if (typeof lexaiAccess?.daysLeft === "number") return lexaiAccess.daysLeft;
    if (!activeSubscription) return 0;
    const end = new Date(activeSubscription.endDate ?? "");
    if (Number.isNaN(end.getTime())) return 0;
    const diff = end.getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }, [activeSubscription, lexaiAccess?.daysLeft]);

  const formatMessageDate = (
    value: string | number | Date | null | undefined
  ) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return formatAcademyDateTime(date, language);
  };

  useEffect(() => {
    if (!hasActiveSubscription) return;
    const timer = setTimeout(() => {
      window.scrollTo({ top: document.body.scrollHeight, behavior: "auto" });
    }, 150);
    return () => clearTimeout(timer);
  }, [hasActiveSubscription, messagesLoading]);

  const handleUpload = async (file: File) => {
    const originUserId = user?.id;
    const originSessionKey = sessionKey;
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result?.toString() ?? "";
        const parts = result.split(",");
        resolve(parts.length > 1 ? parts[1] : result);
      };
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsDataURL(file);
    });

    const contentType = (file.type ||
      (/\.png$/i.test(file.name)
        ? "image/png"
        : /\.webp$/i.test(file.name)
          ? "image/webp"
          : "image/jpeg")) as "image/jpeg" | "image/png" | "image/webp";
    if (!["image/jpeg", "image/png", "image/webp"].includes(contentType))
      throw new Error(
        isArabic
          ? "أرسل صورة JPEG أو PNG أو WebP."
          : "Use a JPEG, PNG or WebP image."
      );
    const result = await uploadImage.mutateAsync({
      fileName: file.name.slice(0, 200),
      fileData: base64,
      contentType,
    });

    if (
      currentUserIdRef.current !== originUserId ||
      activeSessionRef.current !== originSessionKey
    )
      throw new Error(
        isArabic
          ? "تغيّرت جلسة التحليل؛ اختر الصورة في الجلسة الحالية."
          : "The analysis session changed; select the image in the current session."
      );
    return result.url;
  };

  const resetInputs = () => {
    setImageUrl("");
    setH4ImageUrl("");
    setUserAnalysis("");
  };

  const trackLexAIAnalysis = (
    flow: string,
    metadata?: Record<string, unknown>
  ) => {
    track({
      eventType: "lexai_chat",
      entityType: "analysis",
      metadata: {
        flow,
        ...metadata,
      },
    });
  };

  const restartFlow = () => {
    if (!hasActiveSubscription) {
      toast.error(copy.keyRequired);
      return;
    }

    resetInputs();
    setParentRequestKey(null);
    setSessionKey(crypto.randomUUID());
    setGuidedFlow("menu");
    toast.success(copy.restartDone);
  };

  const rememberRequest = (value: typeof pendingRequest) => {
    pendingRef.current = value;
    setPendingRequest(value);
  };
  const finishAnalysis = async (
    response: { requestKey: string; result: LexaiResult },
    flow: LexaiGuidedFlow
  ) => {
    rememberRequest(null);
    setRequestState("idle");
    trackLexAIAnalysis(flow, {
      requestKey: response.requestKey,
      outcome: response.result.outcome,
    });
    if (response.result.outcome === "needs_image") {
      toast.info(
        isArabic
          ? "راجع الإرشاد في نتيجة التحليل وأرسل صورة مناسبة."
          : "Review the result guidance and upload a suitable chart."
      );
    } else if (flow === "specialized_m15") {
      setParentRequestKey(response.requestKey);
      setImageUrl("");
      setGuidedFlow("specialized_h4");
      toast.success(copy.uploadH4Second);
    } else {
      resetInputs();
      setParentRequestKey(null);
      setSessionKey(crypto.randomUUID());
      setGuidedFlow("menu");
      toast.success(copy.flowDoneBackMenu);
    }
    await Promise.allSettled([
      utils.lexai.getMessages.invalidate(),
      utils.lexai.getSubscription.invalidate(),
    ]);
  };
  const checkRequest = async () => {
    const pending = pendingRef.current;
    if (!pending || statusChecking) return;
    const originUserId = user?.id;
    setStatusChecking(true);
    try {
      const status = await utils.lexai.getRequest.fetch({
        requestKey: pending.key,
      });
      if (
        currentUserIdRef.current !== originUserId ||
        pendingRef.current?.key !== pending.key
      )
        return;
      if (status?.response) {
        await finishAnalysis(status.response, guidedFlow);
        return;
      }
      if (!status) {
        setRequestState("idle");
        toast.info(
          isArabic
            ? "يمكنك إعادة المحاولة بنفس المدخلات."
            : "You can retry with the same inputs."
        );
        return;
      }
      if (["failed", "cleared"].includes(status.state)) {
        rememberRequest(null);
        setRequestState("idle");
        toast.info(
          isArabic
            ? "لم يُحفظ تحليل ناجح. يمكنك تصحيح المدخل ثم المحاولة."
            : "No successful analysis was saved. Correct the input and retry."
        );
      } else
        setRequestState(status.state === "unknown" ? "unknown" : "pending");
    } catch {
      if (currentUserIdRef.current !== originUserId) return;
      setRequestState("unknown");
      toast.error(
        isArabic
          ? "تعذر التحقق الآن. احتفظنا بالطلب والمدخلات."
          : "Status could not be checked. Your request and inputs are retained."
      );
    } finally {
      if (currentUserIdRef.current === originUserId) setStatusChecking(false);
    }
  };
  const handleAnalyze = async () => {
    if (requestInFlightRef.current || requestState !== "idle") return;
    if (guidedFlow === "menu") {
      toast.error(copy.chooseOptionFirst);
      return;
    }
    if (guidedFlow === "specialized_h4" && (!h4ImageUrl || !parentRequestKey)) {
      toast.error(parentRequestKey ? copy.errUploadImageFirst : copy.h4Hint);
      return;
    }
    if (guidedFlow !== "specialized_h4" && !imageUrl) {
      toast.error(copy.errUploadImageFirst);
      return;
    }
    if (guidedFlow === "feedback_image" && userAnalysis.trim().length < 5) {
      toast.error(copy.errEnterAnalysis);
      return;
    }
    const data = {
      flow: guidedFlow,
      imageUrl: guidedFlow === "specialized_h4" ? h4ImageUrl : imageUrl,
      language,
      timeframe: guidedFlow === "single" ? timeframe : undefined,
      userAnalysis: guidedFlow === "feedback_image" ? userAnalysis : undefined,
      parentRequestKey:
        guidedFlow === "specialized_h4" ? parentRequestKey : undefined,
      sessionKey,
    };
    const fingerprint = JSON.stringify(data);
    const pending =
      pendingRef.current?.fingerprint === fingerprint
        ? pendingRef.current
        : { key: crypto.randomUUID(), fingerprint };
    const originUserId = user?.id;
    rememberRequest(pending);
    requestInFlightRef.current = true;
    try {
      const common = {
        imageUrl: data.imageUrl,
        language,
        requestKey: pending.key,
        sessionKey,
      };
      const response =
        guidedFlow === "specialized_m15"
          ? await analyzeM15.mutateAsync(common)
          : guidedFlow === "specialized_h4"
            ? await analyzeH4.mutateAsync({
                ...common,
                parentRequestKey: parentRequestKey!,
              })
            : guidedFlow === "single"
              ? await analyzeSingle.mutateAsync({ ...common, timeframe })
              : await analyzeFeedbackWithImage.mutateAsync({
                  ...common,
                  userAnalysis,
                });
      if (currentUserIdRef.current === originUserId)
        await finishAnalysis(response, guidedFlow);
    } catch (error) {
      if (currentUserIdRef.current !== originUserId) return;
      toast.error(
        error instanceof Error ? error.message : copy.errRequestFailed
      );
      // A failed browser response may hide a successful commit. Read its status
      // once, with no polling or automatic second provider request.
      try {
        const status = await utils.lexai.getRequest.fetch({
          requestKey: pending.key,
        });
        if (currentUserIdRef.current !== originUserId) return;
        if (status?.response) await finishAnalysis(status.response, guidedFlow);
        else if (status && ["failed", "cleared"].includes(status.state)) {
          rememberRequest(null);
          setRequestState("idle");
        } else
          setRequestState(
            status?.state === "unknown" || !status ? "unknown" : "pending"
          );
      } catch {
        if (currentUserIdRef.current !== originUserId) return;
        setRequestState("unknown");
      }
    } finally {
      if (currentUserIdRef.current === originUserId)
        requestInFlightRef.current = false;
    }
  };

  const handleClearHistory = async () => {
    try {
      await clearHistory.mutateAsync();
      await utils.lexai.getMessages.invalidate();
      rememberRequest(null);
      setRequestState("idle");
      setParentRequestKey(null);
      setSessionKey(crypto.randomUUID());
      if (user) removeLexaiDraft(sessionStorage, user.id);
      toast.success(copy.deleteHistoryDone);
      resetInputs();
      setGuidedFlow("menu");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : copy.errRequestFailed
      );
    }
  };

  if (
    authLoading ||
    subLoading ||
    adminLoading ||
    serviceAccessLoading ||
    activationStatusLoading ||
    onboardingLoading ||
    upgradeLoading
  ) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>{copy.loading}</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--color-xf-cream)]">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>{copy.signInRequired}</CardTitle>
            <CardDescription>{copy.signInToAccess}</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/">
              <Button className="w-full">{copy.goHome}</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!hasActiveSubscription) {
    // Show the eligible upgrade before service-expiry or broker-setup gates.
    if (upgradeEligibility?.eligible) {
      return (
        <ClientLayout>
          <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[var(--color-xf-cream)]">
            <Card className="max-w-lg mx-4">
              <CardHeader className="text-center">
                <div className="mx-auto w-16 h-16 bg-gradient-to-br from-emerald-500 to-teal-500 rounded-full flex items-center justify-center mb-4">
                  <Crown className="h-8 w-8 text-white" />
                </div>
                <CardTitle className="text-2xl">
                  {isArabic
                    ? "LexAI متاح في الباقة الشاملة فقط"
                    : "LexAI Is Included in the Comprehensive Plan"}
                </CardTitle>
                <CardDescription className="text-base mt-2">
                  {isArabic
                    ? "للحصول على LexAI والتوصيات، أنشئ طلب الباقة الشاملة. إذا دفعت بالفعل، ارفع إيصالك في صفحة الطلب لمراجعة الدعم وإصدار مفتاح التفعيل."
                    : "Create your Comprehensive order to access LexAI and recommendations. Already paid? Upload your receipt on the order page so support can review it and issue your activation key."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Link
                  href={
                    upgradeEligibility.pendingOrderId
                      ? `/orders/${upgradeEligibility.pendingOrderId}`
                      : upgradeEligibility.isUpgrade
                        ? "/upgrade"
                        : "/checkout/comprehensive"
                  }
                >
                  <Button className="w-full btn-primary-xf" size="lg">
                    <ArrowUpCircle className="h-4 w-4 mr-2" />
                    {upgradeEligibility.pendingOrderId
                      ? isArabic
                        ? "عرض الطلب"
                        : "View Order"
                      : upgradeEligibility.isUpgrade
                        ? isArabic
                          ? "ترقية إلى الباقة الشاملة"
                          : "Upgrade to Comprehensive"
                        : isArabic
                          ? "شراء الباقة الشاملة"
                          : "Buy Comprehensive"}
                  </Button>
                </Link>
                <Link href="/support">
                  <Button variant="outline" className="w-full" size="sm">
                    <MessageSquare className="h-4 w-4 mr-2" />
                    {isArabic ? "تواصل مع الدعم" : "Contact Support"}
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </div>
        </ClientLayout>
      );
    }

    // Frozen subscription — show specific frozen message
    if (isFrozenSub) {
      const frozenUntil = frozenSubscription?.frozenUntil;
      const frozenDate = frozenUntil
        ? new Date(frozenUntil).toLocaleDateString(
            language === "ar" ? "ar-EG" : "en-US"
          )
        : null;
      return (
        <ClientLayout>
          <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[var(--color-xf-cream)]">
            <Card className="max-w-lg mx-4">
              <CardHeader className="text-center">
                <div className="mx-auto w-16 h-16 bg-gradient-to-br from-amber-400 to-amber-500 rounded-full flex items-center justify-center mb-4">
                  <Sparkles className="h-8 w-8 text-white" />
                </div>
                <CardTitle className="text-2xl">
                  {language === "ar"
                    ? "اشتراك LexAI مُجمّد مؤقتاً"
                    : "LexAI Subscription Frozen"}
                </CardTitle>
                <CardDescription className="text-base mt-2">
                  {language === "ar"
                    ? "تم تجميد اشتراكك مؤقتاً. سيتم استئنافه تلقائياً عند انتهاء فترة التجميد."
                    : "Your subscription is temporarily frozen. It will resume automatically when the freeze period ends."}
                </CardDescription>
                {frozenDate && (
                  <p className="text-sm font-medium text-amber-700 mt-3">
                    {language === "ar"
                      ? `ينتهي التجميد في: ${frozenDate}`
                      : `Frozen until: ${frozenDate}`}
                  </p>
                )}
              </CardHeader>
              <CardContent>
                <Link href="/support">
                  <Button variant="outline" className="w-full">
                    {language === "ar" ? "تواصل مع الدعم" : "Contact Support"}
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </div>
        </ClientLayout>
      );
    }

    if (lexaiAccess?.status === "expired") {
      return (
        <ClientLayout>
          <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[var(--color-xf-cream)]">
            <Card className="max-w-2xl w-full mx-4">
              <CardHeader className="text-center">
                <div className="mx-auto w-16 h-16 bg-gradient-to-br from-amber-500 to-orange-500 rounded-full flex items-center justify-center mb-4">
                  <Sparkles className="h-8 w-8 text-white" />
                </div>
                <CardTitle className="text-3xl">
                  {language === "ar"
                    ? "انتهت صلاحية LexAI"
                    : "Your LexAI Access Expired"}
                </CardTitle>
                <CardDescription className="text-lg leading-8">
                  {language === "ar"
                    ? "هذا لا يعني أن باقتك انتهت. الدورة التعليمية ما زالت متاحة لك، لكن خدمة LexAI الشهرية انتهت وتحتاج إلى مفتاح تجديد جديد."
                    : "This does not mean your package expired. Your course access is still available, but the monthly LexAI service ended and needs a new renewal key."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Link href="/activate-key">
                  <Button
                    className="w-full bg-amber-600 hover:bg-amber-700"
                    size="lg"
                  >
                    {language === "ar"
                      ? "أدخل مفتاح تجديد LexAI"
                      : "Enter LexAI Renewal Key"}
                  </Button>
                </Link>
                <Link href="/my-packages?focus=renewal">
                  <Button variant="outline" className="w-full" size="lg">
                    {language === "ar"
                      ? "عرض حالة التجديد في باقتي"
                      : "View Renewal Status in My Package"}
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
                  {isArabic
                    ? "فترة تعلم LexAI ما زالت فعالة"
                    : "Your LexAI Learning Window Is Active"}
                </CardTitle>
                <CardDescription className="text-base mt-2">
                  {isArabic
                    ? `لديك حتى ${studyPeriodDays} يومًا لإكمال الكورس وإعداد حساب الوسيط. وبعد التفعيل ستبقى خدمة LexAI متاحة لمدة ${entitlementDays} يومًا ضمن فترة اشتراكك.`
                    : `You have up to ${studyPeriodDays} days to finish the course and broker setup. After activation, LexAI stays available for ${entitlementDays} days during your subscription period.`}
                </CardDescription>
                {activationDeadline && (
                  <p className="text-sm font-medium text-amber-700 mt-4">
                    {isArabic
                      ? `آخر موعد قبل بدء التفعيل: ${activationDeadline}`
                      : `Activation deadline: ${activationDeadline}`}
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
                    {isArabic ? "تابع الكورس" : "Continue Course"}
                  </Button>
                </Link>
                <Link href="/broker-onboarding">
                  <Button variant="outline" className="w-full" size="lg">
                    <Building2 className="h-4 w-4 mr-2" />
                    {isArabic ? "ابدأ إعداد الوسيط" : "Start Broker Setup"}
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
                    {isArabic ? "تواصل مع الدعم" : "Contact Support"}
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
                  {isArabic
                    ? "افتح حساب وسيط أولاً"
                    : "Open a Broker Account First"}
                </CardTitle>
                <CardDescription className="text-base mt-2">
                  {isArabic
                    ? "لاستخدام LexAI، يجب أولاً فتح حساب تداول حقيقي وإيداع الحد الأدنى المطلوب لدى الوسيط الذي اخترته. أكمل خطوات التسجيل لدى الوسيط."
                    : "To use LexAI, you need to open a real trading account and deposit the minimum required by your selected broker. Complete the broker onboarding steps."}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <Link href="/broker-onboarding">
                  <Button className="w-full btn-primary-xf" size="lg">
                    <Building2 className="h-4 w-4 mr-2" />
                    {isArabic ? "ابدأ التسجيل" : "Start Broker Onboarding"}
                  </Button>
                </Link>
                <Link href="/support">
                  <Button variant="outline" className="w-full" size="sm">
                    <MessageSquare className="h-4 w-4 mr-2" />
                    {isArabic ? "تواصل مع الدعم" : "Contact Support"}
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
          <Card className="max-w-2xl">
            <CardHeader className="text-center">
              <div className="mx-auto w-16 h-16 bg-gradient-to-br from-emerald-500 to-teal-500 rounded-full flex items-center justify-center mb-4">
                <Sparkles className="h-8 w-8 text-white" />
              </div>
              <CardTitle className="text-3xl">{copy.title}</CardTitle>
              <CardDescription className="text-lg">
                {copy.subscribeDesc}
              </CardDescription>
              <p className="text-sm text-amber-700 mt-2">{copy.keyRequired}</p>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-4">
                <div className="flex items-start gap-3">
                  <Crown className="h-5 w-5 text-emerald-600 mt-1" />
                  <div>
                    <h4 className="font-semibold">{copy.featurePro}</h4>
                    <p className="text-sm text-muted-foreground">
                      {copy.featureProDesc}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Sparkles className="h-5 w-5 text-emerald-600 mt-1" />
                  <div>
                    <h4 className="font-semibold">{copy.featureRealtime}</h4>
                    <p className="text-sm text-muted-foreground">
                      {copy.featureRealtimeDesc}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ImageIcon className="h-5 w-5 text-emerald-600 mt-1" />
                  <div>
                    <h4 className="font-semibold">{copy.featureUpload}</h4>
                    <p className="text-sm text-muted-foreground">
                      {copy.featureUploadDesc}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t pt-6">
                <Link href="/activate-key">
                  <Button className="w-full" size="lg">
                    {language === "ar"
                      ? "تفعيل مفتاح الباقة"
                      : "Activate Your Package Key"}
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
      <div className="min-h-[calc(100vh-64px)] md:min-h-0 bg-[var(--color-xf-cream)] flex flex-col">
        {/* Sub-header with title and stats */}
        <div className="container max-w-5xl py-2 md:py-4 px-2 md:px-0 shrink-0">
          {lexaiAccess?.activationReason === "protection_expired" && (
            <Alert className="mb-3 border-emerald-200 bg-emerald-50 text-emerald-950">
              <CheckCircle2 className="h-4 w-4" />
              <AlertTitle>
                {isArabic
                  ? "تم التفعيل تلقائياً بعد فترة الحماية"
                  : "Activated Automatically After the Protection Period"}
              </AlertTitle>
              <AlertDescription>
                {isArabic
                  ? `تم تجاوز شروط بدء الخدمة حسب السياسة. تقدم الدورة الفعلي ${serviceAccessSummary?.readiness.courseProgressPercent ?? 0}%، وحالة الوسيط ${serviceAccessSummary?.readiness.brokerReady ? "مكتملة" : "غير مكتملة"}.`
                  : `Service gates were waived by policy. Actual course progress is ${serviceAccessSummary?.readiness.courseProgressPercent ?? 0}%, and broker onboarding is ${serviceAccessSummary?.readiness.brokerReady ? "complete" : "incomplete"}.`}
                <br />
                {isArabic ? "البداية" : "Effective start"}:{" "}
                {lexaiAccess.startDate
                  ? new Date(lexaiAccess.startDate).toLocaleString(
                      isArabic ? "ar-EG" : "en-US"
                    )
                  : "—"}
                {" · "}
                {isArabic ? "النهاية" : "Expires"}:{" "}
                {lexaiAccess.endDate
                  ? new Date(lexaiAccess.endDate).toLocaleString(
                      isArabic ? "ar-EG" : "en-US"
                    )
                  : "—"}
              </AlertDescription>
            </Alert>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 md:gap-3">
              <div className="w-10 h-10 md:w-12 md:h-12 bg-gradient-to-br from-emerald-500 to-teal-500 rounded-xl md:rounded-2xl flex items-center justify-center shadow-md">
                <Sparkles className="h-5 w-5 md:h-6 md:w-6 text-white" />
              </div>
              <div>
                <h1 className="text-lg md:text-2xl font-bold tracking-tight">
                  {copy.title}
                </h1>
                <p className="text-xs text-muted-foreground hidden md:block">
                  {copy.chatDesc}
                </p>
                <p className="text-xs text-muted-foreground md:hidden">
                  {remainingDays} {copy.daysSuffix}
                </p>
              </div>
            </div>
            <ClientGuideHelpButton topic="lexai" />
          </div>

          {/* Remaining days - desktop only */}
          <div className="mt-2 text-sm text-right text-muted-foreground hidden md:block">
            <span>
              {isArabic ? ACADEMY_TIME_LABEL_AR : ACADEMY_TIME_LABEL_EN} ·{" "}
              {copy.remainingDays}:{" "}
            </span>
            <span className="font-semibold text-slate-900">
              {remainingDays} {copy.daysSuffix}
            </span>
          </div>
        </div>

        {/* Chat Interface - fills remaining space on mobile */}
        <Card className="flex flex-col gap-0 py-0 flex-1 md:flex-none md:h-[680px] max-w-3xl w-full mx-auto shadow-lg md:rounded-3xl rounded-t-3xl rounded-b-none md:rounded-b-3xl overflow-hidden md:mb-6">
          <CardHeader className="border-b py-4 shrink-0">
            <CardTitle className="text-lg">{copy.chatTitle}</CardTitle>
            <CardDescription>{copy.chatDesc}</CardDescription>
          </CardHeader>

          {/* Messages */}
          <div
            className="flex-1 min-h-0 p-3 md:p-4 overflow-y-auto bg-slate-50/70 bg-[radial-gradient(circle_at_top,_rgba(16,185,129,0.12),_transparent_55%),radial-gradient(circle_at_bottom,_rgba(20,184,166,0.10),_transparent_55%)]"
            ref={scrollRef}
          >
            {messagesLoading ? (
              <p className="text-center text-muted-foreground">
                {copy.loadingMessages}
              </p>
            ) : (
              <div className="space-y-3 md:space-y-4">
                {/* Welcome message when no history */}
                {(!messages || messages.length === 0) && (
                  <div className="flex justify-center py-6">
                    <div className="text-center max-w-md">
                      <Sparkles className="h-10 w-10 text-emerald-500 mx-auto mb-3" />
                      <h3 className="text-base font-semibold mb-1">
                        {copy.startAnalysis}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {copy.startAnalysisDesc}
                      </p>
                    </div>
                  </div>
                )}

                {/* Chat messages */}
                {messageDayGroups.map((group, groupIndex) => {
                  const isExpanded =
                    expandedMessageDays[group.key] ??
                    groupIndex === messageDayGroups.length - 1;
                  return (
                    <div key={group.key} className="space-y-3">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedMessageDays(current => ({
                            ...current,
                            [group.key]: !isExpanded,
                          }))
                        }
                        className="mx-auto flex items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-xs font-medium text-slate-600 shadow-sm transition hover:border-emerald-200 hover:text-emerald-700"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                        <span>{group.label}</span>
                        <span className="text-slate-400">
                          ({group.messages.length})
                        </span>
                      </button>

                      {isExpanded &&
                        group.messages.map(message => {
                          const rtl = isArabicText(message.content);
                          return (
                            <div
                              key={message.id}
                              className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                            >
                              <div
                                className={`max-w-[82%] rounded-2xl px-3 py-2.5 md:px-4 md:py-3 shadow ${
                                  message.role === "user"
                                    ? "bg-gradient-to-br from-emerald-500 to-teal-500 text-white"
                                    : "bg-white border border-slate-200"
                                }`}
                              >
                                {message.imageUrl && (
                                  <div className="mb-2">
                                    <img
                                      src={message.imageUrl}
                                      alt="Chart"
                                      className="rounded-lg max-w-[120px] max-h-[90px] object-cover bg-black/5 cursor-pointer hover:opacity-80 transition-opacity"
                                      onClick={() => {
                                        if (message.imageUrl)
                                          window.open(
                                            message.imageUrl,
                                            "_blank"
                                          );
                                      }}
                                    />
                                  </div>
                                )}
                                <div
                                  dir={rtl ? "rtl" : "ltr"}
                                  className={`whitespace-pre-wrap leading-relaxed text-[0.9rem] md:text-[0.95rem] ${
                                    rtl ? "text-right" : "text-left"
                                  }`}
                                >
                                  {message.role === "assistant" ? (
                                    <LexaiAnalysisMessage
                                      resultJson={message.analysisResult}
                                      text={message.content}
                                      language={language}
                                    />
                                  ) : (
                                    message.content
                                  )}
                                </div>
                                <p
                                  className={`text-xs mt-2 ${
                                    message.role === "user"
                                      ? "text-emerald-100"
                                      : "text-muted-foreground"
                                  }`}
                                >
                                  {formatMessageDate(message.createdAt)}
                                </p>
                                {message.role === "assistant" &&
                                  message.analysisRequestKey && (
                                    <details className="text-xs mt-2 text-slate-500">
                                      <summary>
                                        {isArabic
                                          ? "مرجع التحليل للدعم"
                                          : "Analysis reference for support"}
                                      </summary>
                                      <span
                                        dir="ltr"
                                        className="block break-all font-mono"
                                      >
                                        {message.analysisRequestKey}
                                      </span>
                                    </details>
                                  )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  );
                })}

                {/* Flow selection bubble - always visible at bottom of chat */}
                <div className="flex justify-center pt-2">
                  <div
                    className="w-full max-w-[95%] md:max-w-[80%] rounded-2xl border border-slate-200 bg-white/95 backdrop-blur px-3 py-3 md:px-4 md:py-3 shadow-sm"
                    dir="rtl"
                  >
                    <p className="text-xs md:text-sm text-muted-foreground text-right mb-2">
                      {copy.flowGreeting}
                    </p>
                    <div className="flex flex-col gap-2">
                      <Button
                        size="sm"
                        className="w-full justify-center"
                        disabled={isBusy || requestState !== "idle"}
                        variant={
                          guidedFlow === "specialized_m15" ||
                          guidedFlow === "specialized_h4"
                            ? "default"
                            : "outline"
                        }
                        onClick={() => {
                          resetInputs();
                          setParentRequestKey(null);
                          setSessionKey(crypto.randomUUID());
                          setGuidedFlow("specialized_m15");
                        }}
                      >
                        {copy.flowSpecialized}
                      </Button>
                      <Button
                        size="sm"
                        className="w-full justify-center"
                        disabled={isBusy || requestState !== "idle"}
                        variant={
                          guidedFlow === "single" ? "default" : "outline"
                        }
                        onClick={() => {
                          resetInputs();
                          setParentRequestKey(null);
                          setSessionKey(crypto.randomUUID());
                          setGuidedFlow("single");
                        }}
                      >
                        {copy.flowSingle}
                      </Button>
                      <Button
                        size="sm"
                        className="w-full justify-center"
                        disabled={isBusy || requestState !== "idle"}
                        variant={
                          guidedFlow === "feedback_image"
                            ? "default"
                            : "outline"
                        }
                        onClick={() => {
                          resetInputs();
                          setParentRequestKey(null);
                          setSessionKey(crypto.randomUUID());
                          setGuidedFlow("feedback_image");
                        }}
                      >
                        {copy.flowWithFeedback}
                      </Button>
                      <Button
                        size="sm"
                        className="w-full justify-center"
                        variant="outline"
                        disabled={isBusy || requestState !== "idle"}
                        onClick={restartFlow}
                      >
                        {copy.flowRestart}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {requestState !== "idle" && (
            <div
              className="border-t bg-amber-50 p-3 space-y-2 shrink-0"
              role="status"
            >
              <p className="text-sm">
                {requestState === "pending"
                  ? isArabic
                    ? "الطلب قيد المعالجة؛ تحقّق من حالته."
                    : "The request is processing; check its status."
                  : isArabic
                    ? "نتيجة الطلب غير محسومة. احتفظنا بالمدخلات؛ تحقّق قبل بدء طلب آخر."
                    : "The request outcome is uncertain. Inputs are retained; check before starting another request."}
              </p>
              <Button
                size="sm"
                onClick={checkRequest}
                disabled={statusChecking}
              >
                {isArabic ? "تحقّق من حالة الطلب" : "Check request status"}
              </Button>
              {requestState === "unknown" && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Link href="/support">
                    {isArabic ? "اطلب مراجعة الدعم" : "Ask support to review"}
                  </Link>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={statusChecking}
                    onClick={() => {
                      rememberRequest(null);
                      setRequestState("idle");
                    }}
                  >
                    {isArabic
                      ? "ابدأ طلبًا جديدًا بدل الطلب غير المحسوم"
                      : "Start a new request instead"}
                  </Button>
                </div>
              )}
            </div>
          )}
          {/* Bottom input area - only show when a flow is selected */}
          {guidedFlow !== "menu" && (
            <div className="border-t bg-white shrink-0">
              <div
                className="p-3 space-y-3 max-h-[min(40dvh,320px)] overflow-y-auto"
                dir={isArabic ? "rtl" : "ltr"}
              >
                {guidedFlow === "specialized_m15" && (
                  <div className="text-xs text-muted-foreground text-right">
                    {copy.uploadM15First}
                  </div>
                )}
                {guidedFlow === "specialized_h4" && (
                  <div className="text-xs text-muted-foreground text-right">
                    {copy.uploadH4Second}
                  </div>
                )}

                {guidedFlow === "single" && (
                  <div className="flex items-center gap-2 justify-end">
                    <Input
                      maxLength={12}
                      disabled={isBusy || requestState !== "idle"}
                      value={timeframe}
                      onChange={e => setTimeframe(e.target.value)}
                      className="max-w-[100px] h-8 text-sm"
                      placeholder="M15"
                    />
                    <span className="text-xs text-muted-foreground">
                      {copy.timeframe}
                    </span>
                  </div>
                )}

                {(guidedFlow === "specialized_m15" ||
                  guidedFlow === "single" ||
                  guidedFlow === "feedback_image") && (
                  <fieldset
                    disabled={isBusy || requestState !== "idle"}
                    className={
                      isBusy || requestState !== "idle"
                        ? "pointer-events-none opacity-70"
                        : undefined
                    }
                  >
                    <FileUpload
                      key={guidedFlow + ":" + sessionKey}
                      accept="image/jpeg,image/png,image/webp"
                      maxSize={5}
                      label={copy.uploadChartImage}
                      preview="image"
                      currentUrl={imageUrl}
                      onUrlChange={setImageUrl}
                      onUpload={handleUpload}
                    />
                  </fieldset>
                )}

                {guidedFlow === "specialized_h4" && (
                  <fieldset
                    disabled={isBusy || requestState !== "idle"}
                    className={
                      isBusy || requestState !== "idle"
                        ? "pointer-events-none opacity-70"
                        : undefined
                    }
                  >
                    <FileUpload
                      key={guidedFlow + ":" + sessionKey}
                      accept="image/jpeg,image/png,image/webp"
                      maxSize={5}
                      label={copy.uploadH4Label}
                      preview="image"
                      currentUrl={h4ImageUrl}
                      onUrlChange={setH4ImageUrl}
                      onUpload={handleUpload}
                    />
                  </fieldset>
                )}

                {guidedFlow === "feedback_image" && (
                  <div className="space-y-1">
                    <label className="text-xs font-medium block text-right">
                      {copy.yourAnalysis}
                    </label>
                    <Textarea
                      maxLength={5000}
                      disabled={isBusy || requestState !== "idle"}
                      value={userAnalysis}
                      onChange={e => setUserAnalysis(e.target.value)}
                      rows={3}
                      placeholder={copy.analysisPlaceholder}
                      className="text-right text-sm"
                      dir="rtl"
                    />
                  </div>
                )}
              </div>

              {/* Action buttons - always visible at bottom */}
              <div className="p-3 pt-0 flex items-center justify-between gap-2 border-t bg-slate-50/80">
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3" />
                  <span className="hidden md:inline">{copy.cappedNotice}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isBusy || requestState !== "idle"}
                    onClick={() => {
                      resetInputs();
                      setParentRequestKey(null);
                      setSessionKey(crypto.randomUUID());
                      setGuidedFlow("menu");
                    }}
                  >
                    {copy.cancelFlow}
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleAnalyze}
                    disabled={isBusy || requestState !== "idle"}
                  >
                    {isBusy
                      ? copy.analyzing
                      : guidedFlow === "specialized_m15"
                        ? copy.runM15
                        : guidedFlow === "specialized_h4"
                          ? copy.runH4
                          : copy.runAnalysis}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Minimal footer when in menu state */}
          {guidedFlow === "menu" && (
            <div className="border-t bg-slate-50/80 p-3 flex items-center justify-between">
              <div className="text-xs text-muted-foreground flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" />
                <span className="hidden md:inline">{copy.cappedNotice}</span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowDeleteDialog(true)}
                disabled={clearHistory.isPending || !!messagesLoading}
              >
                <Trash2 className="h-4 w-4" />
                <span className="hidden md:inline ml-1">
                  {copy.deleteHistory}
                </span>
              </Button>
            </div>
          )}

          <AlertDialog
            open={showDeleteDialog}
            onOpenChange={setShowDeleteDialog}
          >
            <AlertDialogContent dir="rtl">
              <AlertDialogHeader>
                <AlertDialogTitle className="text-right">
                  {copy.deleteHistoryConfirmTitle}
                </AlertDialogTitle>
                <AlertDialogDescription className="text-right">
                  {copy.deleteHistoryConfirmDesc}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{copy.cancelDelete}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleClearHistory}
                  disabled={clearHistory.isPending}
                >
                  {copy.confirmDelete}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </Card>
      </div>
    </ClientLayout>
  );
}
