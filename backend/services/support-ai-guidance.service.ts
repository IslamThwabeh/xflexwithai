import { ACADEMY_TIME_LABEL_AR } from "../../shared/academyLocale";
import { isSupportWorkingHours } from "../../shared/studentWelcome";
import {
  isAcademyAccountRecoveryRequest,
  mentionsVtMarkets,
} from "./support-ai-policy.service";

export function normalizeSupportText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

export function supportHandoffAcknowledgement(
  arabic: boolean,
  call = false,
  now = new Date()
): string {
  const hours = arabic
    ? `دوام فريق المتابعة من الأحد للخميس، من ٣ إلى ٧ مساءً ${ACADEMY_TIME_LABEL_AR}.`
    : "The follow-up team works Sunday–Thursday, 3–7 pm Palestine local time.";
  const timing = isSupportWorkingHours(now)
    ? arabic
      ? "سيتابع الفريق معك هنا خلال ساعات العمل."
      : "The team will follow up here during working hours."
    : arabic
      ? "نحن خارج ساعات العمل الآن؛ سيتابع الفريق معك خلال الدوام القادم."
      : "We are outside working hours now; the team will follow up during the next working hours.";
  const request = call
    ? arabic
      ? "اكتب اليوم والوقت المناسبين لك لمكالمة التعارف على Zoom. الفريق سيؤكد الموعد هنا؛ الوقت المقترح ليس حجزًا مؤكدًا."
      : "Please suggest a day and time for an introductory Zoom call. The team will confirm it here; a proposed time is not a confirmed booking."
    : "";
  return [
    arabic
      ? "طلبك يحتاج متابعة فريق الدعم."
      : "Your request needs follow-up from the support team.",
    request,
    hours,
    timing,
  ]
    .filter(Boolean)
    .join("\n\n");
}

type Guidance = {
  intent: "human_request" | "technical_issue" | "broker_onboarding" | "recommendations"
    | "notifications" | "package_information" | "live_package" | "financial_advice";
  answer: string;
  needsHuman: boolean;
  escalationReason: "explicit_request" | "repeated_failed_step" | "account_data_required" | "none";
  validationIssue: string;
};

/** Only student statements establish service context. Messages are newest first. */
export function getSupportGuidance(
  messages: Array<{ senderType: string; content: string }>,
  latest: string,
  now = new Date()
): Guidance | null {
  const text = normalizeSupportText(latest);
  const arabic = /[\u0600-\u06ff]/.test(latest);
  if (!text || isAcademyAccountRecoveryRequest(latest)) return null;
  const clients = messages.filter(m => m.senderType === "client").slice(0, 8);
  const context = clients.map(m => normalizeSupportText(m.content)).join("\n");
  // Keep sensitive requests on the existing account/billing/security review path.
  if (
    /(?:استرداد|دفع|فاتور|حساب بنكي|رقم البنك|سحب|تحويل اموال|اختراق|كلمه (?:ال)?(?:سر|مرور)|رمز الدخول|\b(?:withdraw\w*|refund|payment|billing|bank|password|hacked)\b)/i.test(
      text
    )
  )
    return null;
  // An explicit learning topic is not an onboarding call request.
  const learning =
    /(?:درس|دروس|حلقه|محاضر|فيديو|\blessons?\b|\bvideos?\b|course progress)/i.test(
      text
    );
  const newcomer =
    /(?:مشترك[ه]? جديد[ه]?|مشترك[ه]? جديدا|\bnew (?:subscriber|member|student)\b)/i.test(
      text
    );
  const followup =
    /(?:بدي|اريد|ممكن|طلب|احتاج|\bwant\b|\bneed\b|\brequest\b).{0,30}(?:متابع|تواصل|\bfollow[ -]?up\b)/i.test(
      text
    );
  const call =
    /(?:\bzoom\b|زوم|مكالم|\b(?:call|appointment)\b)/i.test(text) ||
    (/(?:بدي|اريد|ممكن|موعد|طلب|احتاج).{0,20}اتصال/i.test(text) &&
      !/(?:انترنت|النت|شبكه|\b(?:internet|network|connection)\b)/i.test(text));
  const callContext = /(?:\bzoom\b|زوم|مكالمه|\bcall\b)/i.test(context);
  const scheduling =
    /(?:موعد|الساعه|اليوم|بكرا|غدا|الوقت|\b(?:when|today|tomorrow|time|schedule)\b)/i.test(
      text
    );
  const declinedCall =
    /(?:لا اريد|ما بدي|لا احتاج|don.t (?:want|need)).{0,30}(?:مكالم|اتصال|زوم|call|zoom)/i.test(
      text
    );
  // A class and a personal call have different entry points. A failed join
  // needs the existing appointment checked, not a new appointment proposal.
  const trouble = /(?:معلق|ما (?:بفتح|فتح|بيفتح|وصل)|مش (?:راضي|شغال)|بستن|تاخر|ما في رابط|مش لاقي|waiting|stuck|won.t open|can.t join|no link|missing link)/i.test(text);
  const asksLink = /(?:رابط|لينك|وين|كيف ادخل|\blink\b|how (?:can i |do i )?join)/i.test(text);
  const personal = /(?:تعارف|موعد|مكالم|appointment|orientation|one.on.one)/i.test(text);
  if (!declinedCall && trouble && (call || /(?:موعد|appointment)/i.test(text)) && !learning) {
    return {
      intent: "technical_issue", needsHuman: true, escalationReason: "repeated_failed_step",
      validationIssue: "scheduled_call_join_problem",
      answer: arabic
        ? "إذا حان موعد المكالمة، افتح آخر رابط أرسله الفريق في هذه المحادثة من المتصفح مباشرة. إذا تعذّر الدخول، ما رسالة الخطأ التي تظهر؟ إذا لم يصلك الرابط، اكتب موعدك بتوقيت فلسطين ليراجعه الفريق هنا."
        : "If your call is due, open the latest link from this chat in your browser. If it fails, what error appears? If the link never arrived, share the appointment time in Palestine time for the team to check here.",
    };
  }
  if (/(?:محاضر|lecture|class link)/i.test(text) && asksLink && !personal && !declinedCall) {
    const cohort = /(?:بكج لايف|باقه (?:ال)?لايف|\blive package\b)/i.test(text);
    return {
      intent: "live_package", needsHuman: trouble,
      escalationReason: trouble ? "repeated_failed_step" : "none",
      validationIssue: "class_link_or_call",
      answer: cohort
        ? arabic
          ? "افتح /live-package من حسابك واختر الجلسة من الجدول. إذا لم يظهر زر الانضمام وقت المحاضرة، أرسل اسم الجلسة ووقت المحاولة بتوقيت فلسطين."
          : "Open /live-package and select the session in your schedule. If the join button is missing at class time, share the session name and attempt time in Palestine time."
        : arabic
          ? "ما اسم البرنامج الذي تتبعه المحاضرة؟ إذا كانت ضمن بكج لايف، افتح /live-package من حسابك واختر الجلسة من الجدول."
          : "Which program is the lecture part of? For Live Package, open /live-package in your account and select the scheduled session.",
    };
  }
  if (
    !declinedCall &&
    (call ||
      (!learning && ((newcomer && followup) || (callContext && scheduling && !/(?:توصي|ناسخ|ليكس|recommendation|copier|lexai)/i.test(text)))))
  )
    return {
      intent: "human_request",
      answer: supportHandoffAcknowledgement(arabic, true, now),
      needsHuman: true,
      escalationReason: "explicit_request",
      validationIssue: "deterministic_onboarding_followup",
    };
  const lexai = /(?:ليكس|لكساي|\blex[ ._-]*ai\b)/i;
  const analysisIssue =
    /(?:بطل (?:يعطي|يطلع)|ما عاد يعطي|stopped (?:giving|showing)|لا.?دخول|لادخول|ماب[يع]*عط|ما.?بيعط|ارقام.{0,15}(?:غلط|خاط)|قيم.{0,15}(?:غلط|خاط)|لا.?وقف|نفس النتيجه|\bno entry\b|wrong (?:price|number|level)|image.{0,20}(?:error|fail))/i;
  if (
    (lexai.test(text) ||
      clients
        .slice(0, 3)
        .some(m => lexai.test(normalizeSupportText(m.content)))) &&
    analysisIssue.test(text)
  ) {
    const repeated =
      /(?:اكم مره|كم مره|اكثر من مره|دائما|دايما|كل مره|بضل|نفس|فتره|مرات|دائما|\balways\b|\bagain\b|repeated)/i.test(
        text
      ) ||
      clients.filter(m => analysisIssue.test(normalizeSupportText(m.content)))
        .length > 1;
    return {
      intent: "technical_issue",
      needsHuman: repeated,
      escalationReason: repeated ? "repeated_failed_step" : "none",
      validationIssue: "deterministic_lexai_analysis_review",
      answer: arabic
        ? "انتظار تأكيد في LexAI ليس أمرًا معلّقًا عند الوسيط. وقد تعني النتيجة عدم وجود إعداد مناسب أو أن الصورة تحتاج توضيحًا. أرسل معرّف التحليل إن ظهر، أو لقطة الرد ووقت المحاولة بتوقيت فلسطين، واكتب اسم الأداة والفريم. لا تكرر رفع الشارت بحثًا عن إشارة؛ " +
          (repeated
            ? "الفريق يحتاج مراجعة الرد والحسابات والصورة معًا."
            : "سنميّز أولًا سبب النتيجة عن خطأ تحميل الصورة أو الحساب.")
        : "Waiting for confirmation in LexAI is not a pending broker order. The result may mean no suitable setup or insufficient image detail. Share the analysis identifier if shown, or a screenshot and attempt time in Palestine time, plus the symbol and timeframe. Do not repeatedly upload charts to force a signal. " +
          (repeated
            ? "The team needs to review the response, calculations and image together."
            : "We will distinguish the outcome reason from an image-loading or calculation error."),
    };
  }
  // Do not promise private account state, prices or performance from chat history.
  const delay = /(?:بتتاخر|تاخر|متاخر|ما ?(?:بوصل|وصل|بيوصل)|م[او]صلت|تصل متاخر|delay|late\b|not (?:arriv|receiv)|didn.t (?:get|receive)|missing)/i;
  const rec = /(?:توصي|\brecommendations?\b)/i;
  const mail = /(?:ايميل|بريد|اشعار|تنبيه|\be-?mail\b|notification)/i;
  if (rec.test(text) && delay.test(text) && !/(?:مفتاح|كود|تفعيل|رمز|key|activation|otp)/i.test(text)) {
    const repeated = clients.slice(1, 4).some(m => {
      const prev = normalizeSupportText(m.content);
      return delay.test(prev) && (rec.test(prev) || mail.test(prev));
    }) || /(?:لسا|لسه|جربت|ما زال|كل مره|\bstill\b|again|already checked)/i.test(text);
    return {
      intent: "notifications", needsHuman: repeated,
      escalationReason: repeated ? "repeated_failed_step" : "none",
      validationIssue: "recommendation_delivery_timing",
      answer: repeated
        ? arabic
          ? "نحتاج لمقارنة وقت النشر بوقت وصول البريد. ما وقت آخر حالة بتوقيت فلسطين، وهل ظهرت التوصية على الموقع قبل البريد؟ سيُراجع الفريق سجل التسليم."
          : "The team needs to compare publication and delivery times. When did this last happen in Palestine time, and did the recommendation appear on the site before the email?"
        : arabic
          ? "افتح /recommendations من حسابك. هل تأخرت التوصية على الصفحة نفسها أم تأخر البريد فقط؟ اذكر وقت آخر حالة بتوقيت فلسطين، وفرّق بين تنبيه الاستعداد والتوصية نفسها."
          : "Open /recommendations. Was the post late on the page too, or only in email? Share the latest example in Palestine time and distinguish the preparation alert from the recommendation itself.",
    };
  }
  if (rec.test(text) && /(?:كيف (?:بدي )?اشترك|بدي اشترك|how (?:do|can) i (?:join|subscribe))/i.test(text)
      && !/(?:تجديد|مفتاح|منتهي|سعر|خصم|عرض|renew|price|key|offer)/i.test(text)) {
    return {
      intent: "recommendations", needsHuman: false, escalationReason: "none",
      validationIssue: "recommendation_first_steps",
      answer: arabic
        ? "التوصيات ضمن الباقتين الأساسية والشاملة لمدة محددة. إذا كانت الخدمة مفعّلة، افتح /recommendations من حسابك. للمرة الأولى، راجع شرح تطبيق التوصيات في الدورة. هل لديك إحدى الباقتين أم تسأل عن أول اشتراك؟"
        : "Basic and Comprehensive include time-limited Recommendations. If active, open /recommendations. If you are new, start with the course walkthrough. Do you already have either package or is this your first subscription?",
    };
  }
  const copier = /(?:ناسخ|نسخ (?:ال)?صفقات|\bcopier\b|copy trading)/i;
  if (copier.test(text) && !/(?:ارباحي|خسارتي|حسابي|تعويض|شكوي|my account|my loss|dispute)/i.test(text)) {
    if (/(?:نتائج|نسبه الربح|كم بربح|performance|results|profit rate)/i.test(text)) {
      return {
        intent: "financial_advice", needsHuman: false, escalationReason: "none",
        validationIssue: "copier_performance_scope",
        answer: arabic
          ? "هل تقصد تقرير أداء الناسخ عمومًا أم نتيجة حسابك المرتبط؟ لا يمكن ضمان عائد أو استنتاج نتيجتك من تقرير عام. لمراجعة فرق في حسابك، يكفي ذكر فترة التقرير دون بيانات دخول."
          : "Do you mean a general copier report or your linked account? A general report cannot establish your result or guarantee a return. For a discrepancy, give the report period without login details.",
      };
    }
    if (/(?:سعر|اشتراك|اشترك|انضم|ننضم|بكم|كم حق|how (?:do|can) i (?:join|subscribe)|price|cost|subscribe)/i.test(text)
        && !/(?:ايداع|عمول|نسبه|الغاء|الغي|ربح|خسار|deposit|commission|cancel|profit|loss)/i.test(text)) {
      const standalone = /(?:لوحد|لحال|منفصل|بدون باقه|standalone|separately|on its own)/i.test(text);
      return {
        intent: "package_information", needsHuman: standalone,
        escalationReason: standalone ? "account_data_required" : "none",
        validationIssue: "copier_access_path",
        answer: standalone
          ? arabic
            ? "سعر الناسخ المنفصل يحتاج تأكيدًا من الفريق هنا قبل أي دفع. ربط الحساب يتم عبر مزوّد خارجي بمساعدة الدعم بعد اعتماد الطلب. لا ترسل كلمة المرور أو رمز التحقق."
            : "The team needs to confirm the standalone copier price here before any payment. Support helps with external linking after order approval. Never share passwords or verification codes."
          : arabic
            ? "يتم ربط الناسخ عبر مزوّد خارجي بمساعدة الدعم بعد اعتماد الطلب. هل لديك باقة شاملة مؤهلة أم تسأل عن اشتراك منفصل؟ لا ترسل بيانات دخول."
            : "Support helps link the copier through an external provider after order approval. Do you have an eligible Comprehensive package or are you asking about standalone access? Do not send login details.",
      };
    }
  }
  const installation =
    /(?:تثبيت|تنزيل|سطح المكتب|كمبيوتر|حاسوب|ديسكتوب|لابتوب|اختصار|تطبيق|رمز|كود|\b(?:install|desktop|laptop|app|shortcut|otp|code)\b)/i;
  if (learning && !copier.test(text)) return null;
  if (
    (copier.test(text) && installation.test(text)) ||
    (copier.test(context) && installation.test(text))
  )
    return {
      intent: "technical_issue",
      needsHuman: false,
      escalationReason: "none",
      validationIssue: "deterministic_copier_clarification",
      answer: arabic
        ? "هل تقصد خدمة ناسخ التداول أم فتح موقع الأكاديمية من سطح المكتب؟ اكتب نوع جهازك والمتصفح، أو اسم منصة الناسخ التي تستخدمها دون بيانات دخول. ربط الناسخ يتم بإعداد خارجي يتابعه الدعم بعد تأكيد الدفع؛ دليل إضافة موقع الأكاديمية لشاشة الجوال لا يثبت الناسخ. لا ترسل كلمة المرور أو رموز الدخول، ولا يمكنني إلغاء التحقق الأمني."
        : "Do you mean the trade copier service or opening the academy website from your desktop? Tell us your device and browser, or the copier platform name, without login details. Copier linking uses an external setup handled by support after payment approval; the academy phone home-screen guide does not install the copier. Do not share passwords or login codes. I cannot disable security verification.",
    };
  const confused =
    /(?:مش فاهم|ما فهم|مافهم|مفهم|لم افهم|توضيح|وضح|\b(?:confused|simpler|clarify)\b|don.t understand)/i.test(
      text
    );
  const transfer =
    /(?:نقل|انقل|تحويل|وكاله|\b(?:transfer|agency|existing account)\b)/i.test(
      context
    );
  if (confused && transfer && clients.some(m => mentionsVtMarkets(m.content)))
    return {
      intent: "broker_onboarding",
      needsHuman: false,
      escalationReason: "none",
      validationIssue: "deterministic_broker_simple_step",
      answer: arabic
        ? "الخطوة الآن: أرسل لدعم VT Markets هذه الرسالة:\n\n«لدي حساب حالي وأريد نقله تحت وكالة الكوتش روان، رقم الوكالة 7447512. هل يمكنكم تنفيذ النقل وتأكيده؟»\n\nإذا طلبوا كود الإحالة: dOwr0sLk. لا تحتاج لفتح حساب جديد؛ دعم VT Markets يؤكد نتيجة النقل."
        : "Your next step: send VT Markets support this message:\n\n“I have an existing account and would like to transfer it under Coach Rawan’s agency, number 7447512. Can you complete and confirm the transfer?”\n\nIf they request a referral code: dOwr0sLk. You do not need to open another account; VT Markets support confirms the outcome.",
    };
  return null;
}
