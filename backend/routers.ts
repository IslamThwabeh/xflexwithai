import { booking, currentPackage, finalTransfer,recordBooking } from './services/comprehensive.service';
import {commercialQuote,offerStart,transferInstant} from '../shared/comprehensiveOffer';
import {ORDER_GIFT_ISSUANCE_PENDING_MESSAGE} from '../shared/orderApprovalErrors';
import { getBrokerProofPrompt } from './services/broker-proof-prompt.service';
import { ACADEMY_AI_MODEL } from './_core/openaiModels';
import { CLIENT_PAYMENT_SUMMARY_ROLES, CLIENT_REPORT_ROLES } from '../shared/clientPaymentSummary';
import { customerCountryCode, isValidCustomerCity } from '../shared/customerLocation';
import { CUSTOMER_REPORT_SORTS } from '../shared/customerReport';
import { CustomerReportError } from './services/customer-report.service';
import { isSupportedPerformanceMonth } from '../shared/recommendationPerformance';
import { recommendationPerformanceCache } from './services/recommendation-performance.service';
import { liveExpertRouter } from './live-expert.router';
import {
  ALL_STAFF_ROLES,
  BUG_REPORT_RISK_LEVELS,
  BUG_REPORT_STATUSES,
  COOKIE_NAME,
  LEXAI_SUPPORT_CASE_PRIORITIES,
  LEXAI_SUPPORT_CASE_STATUSES,
  type StaffNotificationEventType,
} from "../shared/const";
import {
  FREE_LIBRARY_DOCUMENTS,
  FREE_LIBRARY_VIDEOS,
  buildFreeLibraryDocumentPath,
  buildFreeLibraryVideoStreamPath,
} from "../shared/freeLibrary";
import {
  CURATED_ARTICLES,
  estimateReadingTimeMinutes,
  getCuratedArticleBySlug,
  isArticleAvailableInLanguage,
  type PublicArticleTheme,
} from "../shared/curatedArticles";
import {
  SEO_OWNER_INTAKE_QUESTION_IDS,
  SEO_OWNER_INTAKE_REQUIRED_IDS,
} from "../shared/seoOwnerIntake";
import {
  LIVE_PACKAGE_OWNER_REVIEW_QUESTION_IDS,
  LIVE_PACKAGE_OWNER_REVIEW_REQUIRED_IDS,
} from "../shared/livePackageOwnerReview";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { authenticatedProcedure, publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { CURRENT_TERMS_VERSION, isAcceptedCheckoutTermsVersion } from "../shared/legal";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { FINANCIAL_PAYMENT_PURPOSES } from "../shared/financialTransactionPurpose";
import { getInterfaceAnnouncementStatus, recordInterfaceAnnouncementAction } from "./services/interface-announcement.service";
import { logger } from "./_core/logger";
import { getDatabaseErrorDiagnostic, getDatabaseFailureCategory } from './_core/databaseErrors';
import { ORDER_KEY_ISSUANCE_PENDING_MESSAGE } from '../shared/orderApprovalErrors';
import { HistoricalReviewError } from './services/historical-review.service';
import { RECONCILIATION_CONFIDENCE, RECONCILIATION_SOURCES } from '../shared/financialReconciliation';
import * as db from "./db";
import { filterRecipientsByMutedThreads } from "./services/recommendation-thread.service";
import { protectRecommendationAuthors } from "./services/recommendation-privacy.service";
import { parseDraftWithDiagnostics, recordParserSubmission, listParserDiagnostics } from "./services/recommendation-parser-diagnostics.service";
import { retireReplacedLiveOrder, getRenewalCreditBalances, findRetiredOrder } from "./services/live-order-retirement.service";
import { cancelReviewedUnpaidOrder, readOrderCancellationReview, readOrderStatusHistory, OrderCancellationError } from './services/order-cancellation.service';
import {validateSettlement,type SettlementDecision} from '../shared/orderSettlement';
import { OrderReviewError, readOrderApprovalReview, approvalReviewGuard, type ReviewStatement } from './services/order-approval-review.service';
import { readPaidCancellation, applyPaidCancellation, requestPaidCancellation } from './services/paid-order-cancellation.service';
import { CheckoutIntentError } from './services/checkout-intent.service';
import { hashCheckoutRequest, defaultCheckoutIntentKey, isCheckoutIntentKey, type CheckoutFlow, type CheckoutIntentPayload } from '../shared/checkoutIntent';
import { getCheckoutInvoiceAmounts } from '../shared/checkoutPricing';
import { FinancialCorrectionReviewError } from './services/financial-control-review.service';
import { describeOrderKeyFulfillment } from './services/order-key-fulfillment.service';
import {
  PACKAGE_KEY_ISSUANCE_PURPOSES,
  PACKAGE_KEY_KINDS,
  getPackageKeyIssuancePolicy,
} from "./services/package-key-access.service";
import {
  drainRecommendationDeliveryQueue,
  RECOMMENDATION_DELIVERY_BATCH_SIZE,
} from "./services/recommendation-delivery.service";
import {
  drainDueEmailOutbox,
  drainGenericEmailOutbox,
  SUPPORT_REPLY_IMMEDIATE_DRAIN_LIMIT,
} from "./services/email-outbox.service";
import { storagePutR2, storageArchiveR2, storageDeleteR2 } from "./storage-r2";
import { runLexaiAnalysis, type LexaiAnalysisInput } from './services/lexai-analysis.service';
import { readLexaiRequest, replayLexaiRequest, recentLexaiAttempts, LexaiRequestError } from './services/lexai-request.service';
import { decodeLexaiUpload, LexaiImageError, LEXAI_MAX_BASE64_LENGTH } from './services/lexai-image.service';
import type { LexaiFlow } from '../shared/lexai';
import { invokeOpenAiChatCompletion } from "./_core/openai";
import { SUPPORT_AI_ACADEMY_KNOWLEDGE } from "./_core/supportAiKnowledge";
import { getSensitiveSupportReview, isAcademyAccountRecoveryRequest, mentionsVtMarkets } from "./services/support-ai-policy.service";
import { getSupportGuidance, normalizeSupportText, supportHandoffAcknowledgement } from './services/support-ai-guidance.service';
import { hashPassword, verifyPassword, generateToken, isValidEmail, isValidPassword, normalizeEmailAddress } from "./_core/auth";
import { generateFreeVideoPlaybackToken } from "./_core/freeLibraryPlayback";
import { generateLiveRecordingPlaybackToken } from "./_core/livePackagePlayback";
import {
  preflightAdminNotificationEmail,
  sendAdminNotificationEmail,
  sendEmail,
  sendLoginCodeEmail,
} from "./_core/email";
import { buildRecommendationAlertEmail, buildRecommendationMessageEmail } from "./_core/recommendationEmails";
import { validateRecommendationLevels } from '../shared/recommendationIntegrity';
import { publishRecommendationManagement, RecommendationManagementError } from './services/recommendation-integrity.service';
import { buildSupportReplyEmail } from "./_core/supportEmails";
import { isSupportWorkingHours } from '../shared/studentWelcome';
import { ACADEMY_TIME_LABEL_EN, formatAcademyDateTime } from '../shared/academyLocale';
import {
  buildStudentCommunityClientEmail,
  buildStudentCommunityPostAnnouncementEmail,
  type StudentCommunityClientEmailKind,
} from "./_core/communityEmails";
import { buildAnnouncementEmail, sendOrderConfirmationEmail, sendAdminNewOrderNotification, sendStaffWelcomeEmail, sendJobInterviewInviteEmail } from "./_core/orderEmails";
import { getOrderKeyDeliveryDetails, queueOrderKeyDelivery } from './services/order-key-delivery.service';
import { dispatchOrderKey } from './services/order-key-dispatch.service';
import { redactActivationKeys } from '../shared/orderKeySupport';
import { ENV } from "./_core/env";
import {
  LIVE_PACKAGE_COHORT_STATUSES,
  LIVE_PACKAGE_LIFECYCLES,
  LIVE_PACKAGE_SETTING_KEYS,
  LIVE_PACKAGE_SLUG,
  getLivePackageAvailability,
  isPublicStandardPackage,
  parseLivePackageConfig,
} from "./services/live-package.service";
import {
  FINANCIAL_EXPENSE_CATEGORIES,
  FINANCIAL_EXPENSE_PAYMENT_METHODS,
  FINANCIAL_EXPENSE_STATUSES,
  type FinanceActor,
} from "./services/financial-expense.service";
import {
  LEGACY_MIGRATION_STATUSES,
  type LegacyMigrationPreparer,
} from "./services/legacy-customer-migration.service";
import { FINANCIAL_RECONCILIATION_TREATMENTS } from "./services/financial-reconciliation.service";
import { generateNumericCode, generateSaltBase64, normalizeEmail, sha256Base64 } from "./_core/otp";
import { verifyUnsubscribeToken } from "./_core/emailPreferences";
import { getCourseQuizLevelForEpisodeOrder, isCourseQuizLevelEnd } from "./courseQuizLevels";
import { getOrderDisplayAmountsIls, getOrderDisplayTotalIls, getOrderInvoiceContextIls } from "../shared/orderPricing";
import {
  ADMIN_FEATURE_FLAG_KEYS,
  getAdminFeatureFlagUpdates,
} from "../shared/featureFlags";
import { ADMIN_FEATURE_IDS } from "../shared/adminFeatureCatalog";
import {
  MAX_STUDENT_SURVEY_CHOICE_OPTIONS,
  isStudentSurveyChoiceQuestionType,
  validateStudentSurveyChoiceOptions,
} from "../shared/studentSurveyQuestionOptions";
import {
  EMAIL_DELIVERY_EVENT_CATEGORIES,
  getAdminFeatureNotificationEventType,
} from "../shared/emailDeliveryCategories";
import {
  STAFF_PERFORMANCE_FEATURE_FLAG,
  STAFF_PERFORMANCE_STATUSES,
  canTransitionStaffPerformanceStatus,
  isEditableStaffPerformanceStatus,
  isStaffPerformanceEnabled,
  isUniqueConstraintError,
  isValidIanaTimezone,
  isValidIsoCalendarDate,
  isValidPerformanceMonth,
  isValidPerformanceWeek,
  type StaffPerformanceActor,
  type StaffPerformanceStatus,
} from "./services/staff-performance.service";
import {
  MAX_STUDENT_SURVEY_ASSIGNMENTS_PER_SURVEY,
  MAX_STUDENT_SURVEY_BULK_RECIPIENTS,
  STUDENT_SURVEY_AUDIENCE_MODES,
  STUDENT_SURVEY_ASSIGNMENT_STATUSES,
  STUDENT_SURVEY_QUESTION_TYPES,
  STUDENT_SURVEYS_BLOCKING_FEATURE_FLAG,
  STUDENT_SURVEYS_FEATURE_FLAG,
  areStudentSurveyRecipientIdsSubset,
  canPostponeStudentSurvey,
  getStudentSurveyBlockingAccessState,
  haveSameStudentSurveyAnswers,
  haveSameStudentSurveyRecipientIds,
  isStudentSurveyBlockingEnabled,
  isStudentSurveysEnabled,
  isUniqueSurveyConstraintError,
  isValidSurveyDateTime,
  resolveStudentSurveyAudience,
  type StudentSurveyAudienceMode,
  type StudentSurveyAssignmentStatus,
} from "./services/student-surveys.service";
import {
  LOYALTY_REWARD_REDEMPTION_STATUSES,
  LOYALTY_REWARDS_FEATURE_FLAG,
  isLoyaltyRewardsEnabled,
} from "./services/loyalty-rewards.service";
import {
  STUDENT_COMMUNITY_CONTENT_STATUSES,
  STUDENT_COMMUNITY_FEATURE_FLAG,
  STUDENT_COMMUNITY_REPORT_STATUSES,
  isStudentCommunityEnabled,
} from "./services/student-community.service";
import {
  STUDENT_COMMUNITY_MODERATION_MODEL,
  hashStudentCommunityContent,
  isHighRiskCommunityModerationDecision,
  moderateStudentCommunitySubmission,
  normalizeCommunityPolicyText,
  type StudentCommunityModerationDecision,
} from "./services/student-community-moderation.service";
import {
  STUDENT_JOB_ELIGIBILITY_FEATURE_FLAG,
  STUDENT_JOB_ELIGIBILITY_REVIEW_STATUSES,
  StudentJobEligibilityError,
  isStudentJobEligibilityEnabled,
} from "./services/student-job-eligibility.service";
// FlexAI routes are registered in server/_core/index.ts

const SUPPORT_VIDEO_MAX_SECONDS = 60;
const SUPPORT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const SUPPORT_FILE_MAX_BYTES = 5 * 1024 * 1024;
const SUPPORT_VOICE_MAX_BYTES = 5 * 1024 * 1024;
const SUPPORT_VIDEO_MAX_BYTES = 100 * 1024 * 1024;
const PAYMENT_PROOF_HOST = 'videos.xflexacademy.com';
const supportAttachmentTypeSchema = z.enum(['file', 'voice', 'video']);
const onboardingStepSchema = z.enum(['select_broker', 'open_account', 'deposit']);
const onboardingStatusSchema = z.enum(['not_started', 'pending_review', 'approved', 'rejected']);
const brokerReportSortSchema = z.enum(['brokerName', 'openedAccounts', 'deposits', 'conversionRate', 'pendingProofs', 'rejectedProofs']);
const ASSIGNABLE_STAFF_ROLES = [
  'analyst',
  'analyst_duplicate_guard',
  'support',
  'lexai_support',
  'key_manager',
  'plan_manager',
  'view_progress',
  'view_recommendations',
  'view_subscriptions',
  'view_quizzes',
  'client_lookup',
  'manage_client_notifications',
  'staff_performance_employee',
  'staff_performance_manager',
  'student_surveys_manager',
  'loyalty_rewards_manager',
  'student_community_moderator',
  'student_job_eligibility_manager',
  'email_logs_viewer',
  'finance_manager',
  'finance_clerk',
  'finance_viewer',
  'live_recording_uploader',
  'live_recording_publisher',
  'live_expert',
] as const;
const staffPerformanceStatusSchema = z.enum(STAFF_PERFORMANCE_STATUSES);
const performanceMonthSchema = z.string().refine(isValidPerformanceMonth, "Month must use YYYY-MM");
const performanceDateSchema = z.string().refine(isValidIsoCalendarDate, "Date must be a valid YYYY-MM-DD date");
const performanceTimezoneSchema = z.string().min(1).max(100)
  .refine(isValidIanaTimezone, "Timezone must be a valid IANA timezone");
const shortPerformanceText = z.string().trim().min(1).max(300);
const longPerformanceText = z.string().trim().max(5000);
const studentSurveyAssignmentStatusSchema = z.enum(STUDENT_SURVEY_ASSIGNMENT_STATUSES);
const studentSurveyQuestionTypeSchema = z.enum(STUDENT_SURVEY_QUESTION_TYPES);
const studentSurveyAudienceSchema = z
  .object({
    mode: z.enum(STUDENT_SURVEY_AUDIENCE_MODES),
    userIds: z
      .array(z.number().int().positive())
      .max(MAX_STUDENT_SURVEY_BULK_RECIPIENTS)
      .default([]),
  })
  .superRefine((value, ctx) => {
    const uniqueCount = new Set(value.userIds).size;
    if (value.mode === "single" && uniqueCount !== 1) {
      ctx.addIssue({
        code: "custom",
        path: ["userIds"],
        message: "Choose exactly one student",
      });
    }
    if (value.mode === "selected" && uniqueCount < 1) {
      ctx.addIssue({
        code: "custom",
        path: ["userIds"],
        message: "Choose at least one student",
      });
    }
    if (!["single", "selected"].includes(value.mode) && uniqueCount > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["userIds"],
        message: "Filtered audiences do not accept individual student ids",
      });
    }
  });
const surveyDateTimeSchema = z.string().refine(isValidSurveyDateTime, "Date-time must be a valid ISO timestamp");
const shortSurveyText = z.string().trim().min(1).max(300);
const longSurveyText = z.string().trim().max(5000);
const loyaltyRewardStatusSchema = z.enum(LOYALTY_REWARD_REDEMPTION_STATUSES);
const shortRewardText = z.string().trim().min(1).max(300);
const longRewardText = z.string().trim().max(5000);
const communityContentStatusSchema = z.enum(STUDENT_COMMUNITY_CONTENT_STATUSES);
const communityReportStatusSchema = z.enum(STUDENT_COMMUNITY_REPORT_STATUSES);
const communityTargetTypeSchema = z.enum(["post", "comment"]);
const shortCommunityText = z.string().trim().min(1).max(300);
const longCommunityText = z.string().trim().min(1).max(5000);
const communityAccessStatusSchema = z.enum(["all", "allowed", "banned"]);
const communityBanReasonSchema = z.string().trim().min(3).max(500);
const communityBanExpirySchema = z.string().datetime({ offset: true }).refine(
  value => Date.parse(value) > Date.now(),
  "Community ban expiry must be in the future",
);
const communityModerationOutcomeSchema = z.enum([
  "all",
  "allowed",
  "blocked_policy",
  "blocked_openai",
  "error",
]);
const studentJobReviewStatusSchema = z.enum(STUDENT_JOB_ELIGIBILITY_REVIEW_STATUSES);
const studentJobDecisionStatusSchema = z.enum(["returned", "eligible", "ineligible"]);
const shortStudentJobText = z.string().trim().max(300);
const longStudentJobText = z.string().trim().max(5000);

function isTrustedPaymentProofUrl(value?: string | null) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && url.hostname === PAYMENT_PROOF_HOST
      && url.pathname.startsWith('/payment-proofs/');
  } catch {
    return false;
  }
}

async function requireLoyaltyRewardsEnabled() {
  const flag = await db.getAdminSetting(LOYALTY_REWARDS_FEATURE_FLAG);
  if (!isLoyaltyRewardsEnabled(flag)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Loyalty rewards are disabled" });
  }
}

async function requireStudentCommunityEnabled() {
  const flag = await db.getAdminSetting(STUDENT_COMMUNITY_FEATURE_FLAG);
  if (!isStudentCommunityEnabled(flag)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Student community is disabled" });
  }
}

async function requireStudentCommunityMemberAccess(userId: number) {
  await requireStudentCommunityEnabled();
  const access = await db.getStudentCommunityAccess(userId);
  if (access.access === "not_eligible") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "This account is not eligible for the student community",
    });
  }
  if (access.access === "banned") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Student community access is suspended",
    });
  }
}

function requireCommunityMutationRequest(req: {
  headers: Headers | Record<string, string | string[] | undefined>;
}) {
  const value = req.headers instanceof Headers
    ? req.headers.get("x-xflex-request")
    : req.headers["x-xflex-request"];
  const normalized = Array.isArray(value) ? value[0] : value;
  if (normalized !== "web") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Trusted community request header is required",
    });
  }
}

const COMMUNITY_REPEAT_VIOLATION_THRESHOLD = 3;
const COMMUNITY_REPEAT_VIOLATION_WINDOW_MS = 24 * 60 * 60 * 1000;

async function notifyCommunityStaff(
  eventType: StaffNotificationEventType,
  data: {
    titleEn: string;
    titleAr: string;
    contentEn?: string;
    contentAr?: string;
    actionUrl?: string;
    metadata?: Record<string, unknown>;
  },
) {
  try {
    await db.notifyStaffByEvent(eventType, data);
  } catch (error) {
    logger.error("[COMMUNITY] Failed to dispatch staff notification", {
      eventType,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

async function notifyCommunityClient(input: {
  dedupeKey: string;
  eventType: string;
  recipient: {
    userId: number;
    email: string;
    name?: string | null;
  };
  kind: StudentCommunityClientEmailKind;
  contentType?: "post" | "comment";
  postId?: number | null;
  reason?: string | null;
  expiresAt?: string | null;
  notificationType?: "info" | "success" | "warning" | "action";
  metadata?: Record<string, unknown>;
}) {
  const email = buildStudentCommunityClientEmail({
    kind: input.kind,
    clientName: input.recipient.name,
    contentType: input.contentType,
    postId: input.postId,
    reason: input.reason,
    expiresAt: input.expiresAt,
  });

  try {
    await db.createNotification({
      userId: input.recipient.userId,
      type: input.notificationType ?? "info",
      titleAr: email.headingAr,
      titleEn: email.headingEn,
      contentAr: email.bodyAr,
      contentEn: email.bodyEn,
      actionUrl: email.actionUrl,
    });
  } catch (error) {
    logger.error("[COMMUNITY] Failed to create client in-app notification", {
      eventType: input.eventType,
      userId: input.recipient.userId,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  try {
    await db.enqueueEmailOutbox({
      dedupeKey: input.dedupeKey,
      recipientUserId: input.recipient.userId,
      recipientEmail: input.recipient.email,
      eventType: input.eventType,
      templateId: input.eventType,
      emailCategory: "transactional",
      subject: email.subject,
      bodyText: email.text,
      bodyHtml: email.html,
      metadata: input.metadata,
    });
  } catch (error) {
    logger.error("[COMMUNITY] Failed to queue client email", {
      eventType: input.eventType,
      userId: input.recipient.userId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

async function getRecentCommunityViolationCount(userId: number) {
  try {
    return await db.countRecentStudentCommunityBlockedDecisions({
      userId,
      sinceIso: new Date(
        Date.now() - COMMUNITY_REPEAT_VIOLATION_WINDOW_MS,
      ).toISOString(),
    });
  } catch (error) {
    logger.error("[COMMUNITY] Failed to count recent moderation violations", {
      userId,
      error: error instanceof Error ? error.message : String(error),
    });
    return 0;
  }
}

async function notifyRejectedCommunitySubmission(input: {
  userId: number;
  contentType: "post" | "comment";
  decisionId: number;
  decision: StudentCommunityModerationDecision;
}) {
  const actionUrl = `/admin/community?tab=safety&userId=${input.userId}`;

  if (input.decision.outcome === "error") {
    await notifyCommunityStaff("community_moderation_failure", {
      titleEn: "Community safety check unavailable",
      titleAr: "تعذر فحص سلامة محتوى المجتمع",
      contentEn: `A ${input.contentType} was not published because the safety service was unavailable. No submitted text is included in this email.`,
      contentAr: `لم يتم نشر ${input.contentType === "post" ? "منشور" : "تعليق"} بسبب تعذر خدمة فحص السلامة. لا يتضمن هذا البريد النص المرسل.`,
      actionUrl: "/admin/community?tab=safety",
      metadata: {
        userId: input.userId,
        contentType: input.contentType,
        decisionId: input.decisionId,
        reasonCode: input.decision.reasonCode,
      },
    });
    return;
  }

  if (
    input.decision.outcome !== "blocked_policy" &&
    input.decision.outcome !== "blocked_openai"
  ) {
    return;
  }

  const recentViolationCount = await getRecentCommunityViolationCount(
    input.userId,
  );
  const highRisk =
    input.decision.outcome === "blocked_openai" &&
    isHighRiskCommunityModerationDecision(input.decision);
  const repeated =
    recentViolationCount >= COMMUNITY_REPEAT_VIOLATION_THRESHOLD;
  const eventType: StaffNotificationEventType = highRisk
    ? "community_high_risk_violation"
    : repeated
      ? "community_repeat_violation"
      : "community_content_blocked";
  const categorySummary = input.decision.flaggedCategories.length > 0
    ? input.decision.flaggedCategories.join(", ")
    : input.decision.reasonCode;

  await notifyCommunityStaff(eventType, {
    titleEn: highRisk
      ? `High-risk community submission blocked for Student #${input.userId}`
      : repeated
        ? `Repeated community violations by Student #${input.userId}`
        : `Community submission blocked for Student #${input.userId}`,
    titleAr: highRisk
      ? `تم منع محتوى عالي الخطورة للطالب #${input.userId}`
      : repeated
        ? `مخالفات مجتمعية متكررة للطالب #${input.userId}`
        : `تم منع محتوى مجتمعي للطالب #${input.userId}`,
    contentEn: `A ${input.contentType} was blocked before publication. Classification: ${categorySummary}. Recent blocked attempts: ${recentViolationCount}. The submitted text is not included in this email.`,
    contentAr: `تم منع ${input.contentType === "post" ? "منشور" : "تعليق"} قبل النشر. التصنيف: ${categorySummary}. عدد المحاولات الممنوعة حديثاً: ${recentViolationCount}. لا يتضمن هذا البريد النص المرسل.`,
    actionUrl,
    metadata: {
      userId: input.userId,
      contentType: input.contentType,
      decisionId: input.decisionId,
      outcome: input.decision.outcome,
      reasonCode: input.decision.reasonCode,
      flaggedCategories: input.decision.flaggedCategories,
      recentViolationCount,
      highRisk,
    },
  });
}

async function requireStudentCommunityContentApproval(input: {
  userId: number;
  contentType: "post" | "comment";
  content: string;
}) {
  const policyTerms = await db.listStudentCommunityPolicyTerms({
    activeOnly: true,
  });
  const moderationPolicyTerms = policyTerms.map(term => ({
    id: term.id,
    term: term.term,
    normalizedTerm: term.normalizedTerm,
    category: term.category === "prohibited_language"
      ? "prohibited_language" as const
      : "competitor" as const,
  }));
  const [decision, contentHash] = await Promise.all([
    moderateStudentCommunitySubmission({
      userId: input.userId,
      contentType: input.contentType,
      content: input.content,
      policyTerms: moderationPolicyTerms,
    }),
    hashStudentCommunityContent(input.content),
  ]);
  const decisionRecord = await db.recordStudentCommunityModerationDecision({
    userId: input.userId,
    contentType: input.contentType,
    contentHash,
    decision,
  });
  if (decision.outcome !== "allowed") {
    await notifyRejectedCommunitySubmission({
      userId: input.userId,
      contentType: input.contentType,
      decisionId: decisionRecord.id,
      decision,
    });
  }

  if (decision.outcome === "blocked_policy") {
    const isProhibitedLanguage =
      decision.reasonCode === "prohibited_language";
    throw new TRPCError({
      code: "UNPROCESSABLE_CONTENT",
      message: isProhibitedLanguage
        ? "يتضمن المحتوى لفظاً أو عبارة غير مسموحة. / This content includes prohibited language."
        : "لا يمكن نشر محتوى يذكر جهة منافسة. / Competitor references are not allowed.",
    });
  }
  if (decision.outcome === "blocked_openai") {
    throw new TRPCError({
      code: "UNPROCESSABLE_CONTENT",
      message: "تم رفض المحتوى حفاظاً على سلامة المجتمع. / This content was blocked by the community safety check.",
    });
  }
  if (decision.outcome === "error") {
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "تعذر فحص المحتوى حالياً؛ لم يتم النشر. حاول مجدداً. / Safety check unavailable; nothing was published. Please retry.",
    });
  }

  return decisionRecord.id;
}

function toPublicCommunityAuthor<T extends {
  authorEmail?: string | null;
  authorName?: string | null;
  userId: number;
}>(value: T) {
  const { authorEmail: _privateEmail, ...publicValue } = value;
  return {
    ...publicValue,
    authorName: value.authorName?.trim() || `Student #${value.userId}`,
  };
}

async function requireStudentJobEligibilityEnabled() {
  const flag = await db.getAdminSetting(STUDENT_JOB_ELIGIBILITY_FEATURE_FLAG);
  if (!isStudentJobEligibilityEnabled(flag)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Student job eligibility is disabled" });
  }
}

function throwStudentJobEligibilityRouteError(error: unknown): never {
  if (!(error instanceof StudentJobEligibilityError)) throw error;
  const mapped = {
    job_not_available: { code: "NOT_FOUND", message: "Job not found or not available" },
    rule_not_available: { code: "PRECONDITION_FAILED", message: "Create and enable the eligibility rule before publishing or requesting review" },
    review_not_found: { code: "NOT_FOUND", message: "Eligibility review not found" },
    review_already_pending: { code: "CONFLICT", message: "An eligibility review is already awaiting a manager decision" },
    review_already_decided: { code: "CONFLICT", message: "This eligibility review already has a final decision" },
    invalid_review_transition: { code: "CONFLICT", message: "Only submitted or resubmitted reviews can receive a decision" },
  } as const;
  const result = mapped[error.reason];
  throw new TRPCError(result);
}

function deferRecommendationEmailDrain(
  ctx: { defer?: (task: Promise<unknown>) => void },
  eventKey: string,
) {
  if (!ctx.defer) return;
  ctx.defer(
    drainRecommendationDeliveryQueue({
      limit: RECOMMENDATION_DELIVERY_BATCH_SIZE,
      eventKey,
      source: "publish",
    }).catch((error) => {
      logger.error("[RECOMMENDATION DELIVERY] Immediate post-publish drain failed", {
        error: error instanceof Error ? error.message : String(error),
      });
    }),
  );
}

function deferSupportReplyEmailDrain(ctx: { defer?: (task: Promise<unknown>) => void }, outboxId?: number) {
  if (!ctx.defer) return;
  ctx.defer((async () => {
    await drainGenericEmailOutbox({
      limit: SUPPORT_REPLY_IMMEDIATE_DRAIN_LIMIT,
      ...(outboxId ? { ids: [outboxId] } : {}),
      eventTypes: ["support_client_reply"],
    });
  })().catch((error) => {
    logger.error("[SUPPORT EMAIL] Immediate support reply drain failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  }));
}

const getReqHeader = (req: any, name: string) => {
  const headers = req?.headers;
  if (!headers) return "";
  if (typeof headers.get === "function") {
    return headers.get(name) ?? "";
  }
  const key = String(name || "").toLowerCase();
  const value = headers[key] ?? headers[name];
  if (Array.isArray(value)) return value.join(",");
  if (typeof value === "string") return value;
  return "";
};

const getRequestIp = (req: any) => {
  return getReqHeader(req, "cf-connecting-ip") ||
    (getReqHeader(req, "x-forwarded-for") || "").split(",")[0].trim() ||
    "";
};

const getRequestUserAgent = (req: any) => getReqHeader(req, "user-agent") || "";

async function measureSupportEndpoint<T>(
  purpose: string,
  operation: () => Promise<T>,
  getRowCount: (result: T) => number,
) {
  const startedAt = Date.now();
  try {
    const result = await operation();
    const durationMs = Date.now() - startedAt;
    const rowCount = getRowCount(result);
    const responseBytes = Buffer.byteLength(JSON.stringify(result), "utf8");
    const context = { purpose, durationMs, rowCount, responseBytes };
    if (durationMs > 500) {
      logger.warn("[SUPPORT PERFORMANCE] Slow request", context);
    } else {
      logger.info("[SUPPORT PERFORMANCE] Request", context);
    }
    return result;
  } catch (error) {
    logger.error("[SUPPORT PERFORMANCE] Request failed", {
      purpose,
      durationMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : "Unknown error",
    });
    throw error;
  }
}

const STAFF_ACTIVITY_QUERY_ALLOWLIST = new Set([
  "supportDashboard.searchClients",
  "supportDashboard.clientProgress",
  "supportDashboard.clientSubscriptions",
  "supportDashboard.clientQuizProgress",
  "supportDashboard.recommendationFeed",
  "supportChat.getMessages",
  "lexaiSupport.getCase",
  "plan.listAll",
]);

const STAFF_ACTIVITY_MUTATION_IGNORELIST = new Set([
  "auth.interaction",
  "staffNotifications.markRead",
  "staffNotifications.markReadByRoute",
  "staffNotifications.markAllRead",
]);

const STAFF_ACTIVITY_RESOURCE_ID_KEYS = [
  "conversationId",
  "caseId",
  "messageId",
  "userId",
  "subscriptionId",
  "orderId",
  "packageId",
  "keyId",
  "courseId",
  "eventId",
  "articleId",
  "testimonialId",
  "id",
];

const isSensitiveStaffActivityKey = (key: string) => {
  const normalized = key.toLowerCase();
  if (
    normalized.includes("password") ||
    normalized.includes("token") ||
    normalized.includes("code") ||
    normalized.includes("hash") ||
    normalized.includes("filedata")
  ) {
    return true;
  }

  return ["content", "note", "details", "metadata", "proofurl"].includes(normalized);
};

const summarizeStaffActivityInput = (value: unknown, depth = 0): unknown => {
  if (value == null) return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") {
    return value.length > 120 ? `${value.slice(0, 117)}...` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (Array.isArray(value)) {
    if (depth >= 1) {
      return `[${value.length} items]`;
    }
    return value.slice(0, 5).map((entry) => summarizeStaffActivityInput(entry, depth + 1));
  }
  if (typeof value === "object") {
    if (depth >= 2) {
      return "[object]";
    }

    const summary: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      summary[key] = isSensitiveStaffActivityKey(key)
        ? "[redacted]"
        : summarizeStaffActivityInput(entry, depth + 1);
    }
    return summary;
  }

  return String(value);
};

const getStaffActivityResourceId = (input: unknown) => {
  if (!input || typeof input !== "object") return null;
  const source = input as Record<string, unknown>;

  for (const key of STAFF_ACTIVITY_RESOURCE_ID_KEYS) {
    const value = source[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }
  }

  return null;
};

const getStaffActivityResourceType = (path: string) => {
  const [scope] = path.split(".");
  switch (scope) {
    case "supportDashboard":
      return "student_profile";
    case "supportChat":
      return "support_conversation";
    case "lexaiSupport":
      return "lexai_case";
    case "roles":
      return "staff_role";
    case "recommendations":
      return "recommendation_channel";
    case "plan":
      return "plan_progress";
    default:
      return scope || "staff_action";
  }
};

const writeStaffActivityLog = async ({
  ctx,
  path,
  type,
  input,
  actionType,
  resourceType,
  resourceId,
  details,
}: {
  ctx: any;
  path: string;
  type: "query" | "mutation";
  input: unknown;
  actionType?: string;
  resourceType?: string | null;
  resourceId?: number | null;
  details?: Record<string, unknown>;
}) => {
  const user = ctx?.user;
  const isStaffUser = !!user && user.id > 0 && !!user.isStaff;
  const isAdmin = !!ctx?.admin;
  if (!isStaffUser || isAdmin) return;

  const summarizedInput = summarizeStaffActivityInput(input);
  await db.logStaffAction({
    staffUserId: user.id,
    actionType: actionType ?? path,
    resourceType: resourceType ?? getStaffActivityResourceType(path),
    resourceId: resourceId ?? getStaffActivityResourceId(input),
    details: {
      operationType: type,
      path,
      input: summarizedInput,
      ...details,
    },
    ipAddress: getRequestIp(ctx.req),
  });
};

const staffActivityTrackingMiddleware = async ({ ctx, path, type, input, next }: any) => {
  const result = await next();

  const shouldTrackMutation = type === "mutation" && !STAFF_ACTIVITY_MUTATION_IGNORELIST.has(path);
  const shouldTrackQuery = type === "query" && STAFF_ACTIVITY_QUERY_ALLOWLIST.has(path);
  if (!shouldTrackMutation && !shouldTrackQuery) {
    return result;
  }

  try {
    await writeStaffActivityLog({
      ctx,
      path,
      type,
      input,
      details: { outcome: result.ok ? "success" : "failed" },
    });
  } catch (error) {
    logger.warn("[STAFF MONITORING] Failed to log staff activity", {
      path,
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }

  return result;
};

// Admin-only procedure - checks if user is in admins table
const adminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  if (!ctx.user || !ctx.user.email) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Admin access required' });
  }
  
  const admin = await db.getAdminByEmail(ctx.user.email);
  if (!admin) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Admin access required' });
  }
  return next({ ctx: { ...ctx, admin } });
});

const getLivePackageContext = async (now = new Date()) => {
  const [settings, pkg] = await Promise.all([
    db.getAllAdminSettings(),
    db.getPackageBySlug(LIVE_PACKAGE_SLUG),
  ]);
  const courses = pkg ? await db.getPackageCourses(pkg.id) : [];
  const config = parseLivePackageConfig(settings);
  const availability = getLivePackageAvailability({
    config,
    packageRecord: pkg,
    assignedCourseCount: courses.length,
    now,
  });
  return { settings, pkg, courses, config, availability };
};

const livePackageConfigInput = z.object({
  adminVisible: z.boolean(),
  lifecycle: z.enum(LIVE_PACKAGE_LIFECYCLES),
  cohortKey: z.string().trim().min(1).max(80),
  sessionStartsAt: z.string().datetime().or(z.literal("")),
  sessionEndsAt: z.string().datetime().or(z.literal("")),
  recordingPolicy: z.literal("permanent"),
  recordingAccessEndsAt: z.null(),
  targetSubscriberCount: z.number().int().positive().nullable().optional(),
  cohortStatus: z.enum(LIVE_PACKAGE_COHORT_STATUSES).optional(),
});

const livePackageConfigUpdates = (input: z.infer<typeof livePackageConfigInput>): Array<[string, string]> => [
  [LIVE_PACKAGE_SETTING_KEYS.adminVisible, String(input.adminVisible)],
  [LIVE_PACKAGE_SETTING_KEYS.lifecycle, input.lifecycle],
  [LIVE_PACKAGE_SETTING_KEYS.cohortKey, input.cohortKey],
  [LIVE_PACKAGE_SETTING_KEYS.sessionStartsAt, input.sessionStartsAt],
  [LIVE_PACKAGE_SETTING_KEYS.sessionEndsAt, input.sessionEndsAt],
  [LIVE_PACKAGE_SETTING_KEYS.recordingPolicy, input.recordingPolicy],
  [LIVE_PACKAGE_SETTING_KEYS.recordingAccessEndsAt, input.recordingAccessEndsAt ?? ""],
  ...(input.targetSubscriberCount !== undefined
    ? [[LIVE_PACKAGE_SETTING_KEYS.targetSubscriberCount, input.targetSubscriberCount?.toString() ?? ""] as [string, string]]
    : []),
  ...(input.cohortStatus !== undefined
    ? [[LIVE_PACKAGE_SETTING_KEYS.cohortStatus, input.cohortStatus] as [string, string]]
    : []),
];

const isTrustedZoomJoinUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (url.hostname === 'zoom.us' || url.hostname.endsWith('.zoom.us'));
  } catch {
    return false;
  }
};

const getWorkerEnv = () => (globalThis as { ENV?: { VIDEOS_BUCKET?: any } }).ENV;

const PUBLIC_ARTICLE_THEMES: PublicArticleTheme[] = ["emerald", "teal", "amber"];

const getDefaultPublicArticleTheme = (seed: string) => {
  let hash = 0;
  for (const char of seed) {
    hash = (hash + char.charCodeAt(0)) % PUBLIC_ARTICLE_THEMES.length;
  }

  return PUBLIC_ARTICLE_THEMES[hash];
};

const toPublicArticle = (article: Awaited<ReturnType<typeof db.getAllArticles>>[number]) => ({
  ...article,
  isCurated: false as const,
  subjectEn: "Market Insight",
  subjectAr: "رؤية سوقية",
  readingTimeMinutes: estimateReadingTimeMinutes(article.contentEn || article.contentAr),
  theme: getDefaultPublicArticleTheme(article.slug),
});

const mergePublicArticles = (articles: Awaited<ReturnType<typeof db.getAllArticles>>) => {
  const curatedSlugs = new Set(CURATED_ARTICLES.map((article) => article.slug));
  const merged = [
    ...CURATED_ARTICLES,
    ...articles.filter((article) => !curatedSlugs.has(article.slug)).map(toPublicArticle),
  ];

  return merged.sort((left, right) => {
    const leftDate = left.publishedAt ? new Date(left.publishedAt).getTime() : 0;
    const rightDate = right.publishedAt ? new Date(right.publishedAt).getTime() : 0;
    return rightDate - leftDate;
  });
};

async function requestSeoRebuild() {
  const webhookUrl = process.env.SEO_REBUILD_WEBHOOK_URL?.trim();
  if (!webhookUrl) return;
  try {
    const headers: Record<string, string> = { "content-type": "application/json" };
    const secret = process.env.SEO_REBUILD_WEBHOOK_SECRET?.trim();
    if (secret) headers.authorization = `Bearer ${secret}`;
    await fetch(webhookUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ reason: "article-content-changed", requestedAt: new Date().toISOString() }),
      signal: AbortSignal.timeout(3000),
    });
  } catch (error) {
    logger.warn("[SEO] Rebuild webhook request failed", { error: String(error) });
  }
}

const userOnlyProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  if (!ctx.user?.email) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not authenticated' });
  }

  const admin = await db.getAdminByEmail(ctx.user.email);
  if (admin) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Please sign in with a user account to use this feature.' });
  }

  return next();
});

// Staff procedure – checks if user has any staff role (support, analyst, permissions), or is admin
const supportStaffProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  if (!ctx.user?.email) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not authenticated' });
  }
  const admin = await db.getAdminByEmail(ctx.user.email);
  if (admin) return next({ ctx: { ...ctx, admin, staffRole: 'admin' as const } });
  const isStaff = await db.hasAnyRole(ctx.user.id, [
    'support', 'analyst', 'analyst_duplicate_guard', 'key_manager', 'plan_manager',
    'client_lookup', 'view_progress', 'view_recommendations', 'view_subscriptions', 'view_quizzes',
    'staff_performance_employee', 'staff_performance_manager',
    'student_surveys_manager', 'loyalty_rewards_manager',
    'student_community_moderator', 'student_job_eligibility_manager',
  ]);
  if (!isStaff) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Staff access required' });
  }
  return next({ ctx: { ...ctx, admin: null, staffRole: 'support' as const } });
}).use(staffActivityTrackingMiddleware);

const lexaiSupportProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  if (!ctx.user?.email) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not authenticated' });
  }
  const admin = await db.getAdminByEmail(ctx.user.email);
  if (admin) return next({ ctx: { ...ctx, admin } });
  const hasLexaiAccess = await db.hasAnyRole(ctx.user.id, ['lexai_support']);
  if (!hasLexaiAccess) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'LexAI support access required' });
  }
  return next({ ctx: { ...ctx, admin: null } });
}).use(staffActivityTrackingMiddleware);

// Admin-or-role procedure factory
const adminOrRoleProcedure = (roles: string[]) => protectedProcedure.use(async ({ ctx, next }) => {
  if (!ctx.user?.email) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not authenticated' });
  }
  const admin = await db.getAdminByEmail(ctx.user.email);
  if (admin) return next({ ctx: { ...ctx, admin } });
  const has = await db.hasAnyRole(ctx.user.id, roles);
  if (!has) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Access denied' });
  }
  return next({ ctx: { ...ctx, admin: null } });
}).use(staffActivityTrackingMiddleware);
const supportModeratorProcedure = adminOrRoleProcedure(["support"]);
// Personal notification inboxes are available to every granular staff role.
// This does not grant access to general support conversations.
const notificationStaffProcedure = adminOrRoleProcedure([...ALL_STAFF_ROLES, 'analyst_duplicate_guard']);

const requireFinanceOwnerAdmin = async (adminId: number) => {
  if (!await db.isFinanceOwnerAdmin(adminId)) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Explicit finance-owner access is required.',
    });
  }
};

const financeExpenseProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const admin = await db.getAdminByEmail(ctx.user.email);
  const financeActor = await db.resolveFinanceActor({
    adminId: admin?.id ?? null,
    userId: ctx.user.id,
  });
  if (!financeActor || financeActor.access === 'viewer') {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Expense workflow access is required.',
    });
  }
  return next({ ctx: { ...ctx, financeActor: financeActor as FinanceActor } });
});

const financeReportProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const admin = await db.getAdminByEmail(ctx.user.email);
  const financeActor = await db.resolveFinanceActor({
    adminId: admin?.id ?? null,
    userId: ctx.user.id,
  });
  if (!financeActor || financeActor.access === 'clerk') {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Financial report access is required.' });
  }
  return next({ ctx: { ...ctx, financeActor: financeActor as FinanceActor } });
});

const financeControlProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const admin = await db.getAdminByEmail(ctx.user.email);
  const financeActor = await db.resolveFinanceActor({
    adminId: admin?.id ?? null,
    userId: ctx.user.id,
  });
  if (!financeActor || (financeActor.access !== 'owner' && financeActor.access !== 'manager')) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Financial control access is required.' });
  }
  return next({ ctx: { ...ctx, financeActor: financeActor as FinanceActor } });
});

const financeViewerScope = z.object({
  viewerId: z.number().int(),
  access: z.enum(['owner', 'manager', 'clerk', 'viewer']),
}).strict();

function assertFinanceViewerScope(ctx: { user: { id: number }; financeActor: FinanceActor }, input?: { viewerId?: number; access?: string }) {
  if (input && (input.viewerId !== undefined || input.access !== undefined)
    && (input.viewerId !== ctx.user.id || input.access !== ctx.financeActor.access)) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Financial access changed. Recheck your access.' });
  }
}

const orderCancellationVersion = z.object({
  status: z.enum(['pending', 'awaiting_confirmation']),
  updatedAt: z.string().min(1).max(100),
  paymentProofUrl: z.string().max(2048).nullable(),
}).strict();

async function orderCancellationContext(ctx: { user: { id: number }; admin: { id: number } | null }) {
  const [connection, financeActor, operational] = await Promise.all([
    db.getDb(), db.resolveFinanceActor({ adminId: ctx.admin?.id ?? null, userId: ctx.user.id }),
    ctx.admin ? Promise.resolve(true) : db.hasAnyRole(ctx.user.id, ['key_manager']),
  ]);
  if (!connection?.$client) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Order review is temporarily unavailable.' });
  return { client: connection.$client, authority: { operational, financeReview: financeActor?.access === 'owner' || financeActor?.access === 'manager' } };
}

const checkoutIntentKeyInput = z
  .string()
  .refine(isCheckoutIntentKey, "Invalid checkout request key.")
  .optional();
async function checkoutIntentForUser(
  userId: number,
  flow: CheckoutFlow,
  input: CheckoutIntentPayload & { checkoutIntentKey?: string }
) {
  if (userId <= 0)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Use a customer account to create a purchase request.",
    });
  const requestHash = await hashCheckoutRequest(userId, flow, input);
  const key = input.checkoutIntentKey ?? defaultCheckoutIntentKey(requestHash);
  if (
    key.startsWith("checkout:v1:") &&
    key !== defaultCheckoutIntentKey(requestHash)
  )
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "The purchase details changed. Review the current form before submitting.",
    });
  return { userId, flow, key, requestHash };
}
async function financialReviewOperation<T>(operation: () => Promise<T>): Promise<T> {
  try { return await operation(); }
  catch (error) {
    if (error instanceof FinancialCorrectionReviewError || error instanceof HistoricalReviewError) throw new TRPCError({code:error.code,message:error.message});
    throw error;
  }
}
async function orderReviewOperation<T>(operation: () => Promise<T>): Promise<T> {
  try { return await operation(); }
  catch (error) {
    if (error instanceof OrderReviewError || error instanceof OrderCancellationError) throw new TRPCError({code:error.code,message:error.message});
    logger.warn('[ORDER_REVIEW] Operation unavailable', {code:'review_unavailable'});
    throw new TRPCError({code:'CONFLICT',message:'Order review could not be completed. Refresh and retry.'});
  }
}
const paidCancellationFields = z.object({orderId:z.number().int().positive(),linkedOrderId:z.number().int().positive(),
  mode:z.enum(['duplicate','transfer']),actualPaidMinor:z.number().int().min(0).max(1_000_000_000),
  effectiveDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),paidAt:z.string().datetime().optional(),comment:z.string().trim().min(5).max(1000)}).strict();

async function checkoutOperation<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof CheckoutIntentError)
      throw new TRPCError({ code: error.code, message: error.message });
    throw error;
  }
}

const legacyMigrationProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const admin = await db.getAdminByEmail(ctx.user.email);
  const financeActor = await db.resolveFinanceActor({ adminId: admin?.id ?? null, userId: ctx.user.id });
  const roles = admin ? [] : (await db.getUserRoles(ctx.user.id)).map(row => row.role);
  const allowed = Boolean(admin)
    || Boolean(financeActor && financeActor.access !== 'viewer')
    || roles.some(role => role === 'key_manager' || role === 'support');
  if (!allowed) throw new TRPCError({ code: 'FORBIDDEN', message: 'Legacy customer migration access is required.' });
  const legacyActor: LegacyMigrationPreparer = {
    actorType: admin ? 'admin' : 'staff',
    actorId: admin?.id ?? ctx.user.id,
    canReviewAll: financeActor?.access === 'owner' || financeActor?.access === 'manager',
  };
  return next({ ctx: { ...ctx, admin, financeActor: financeActor as FinanceActor | null, legacyActor } });
});

const liveSessionManagerProcedure = adminOrRoleProcedure(['live_sessions_manager']);
const liveNotificationManagerProcedure = adminOrRoleProcedure(['live_notifications_manager']);
const liveRecordingUploadProcedure = adminOrRoleProcedure(['live_recording_uploader']);
const liveRecordingPublishProcedure = adminOrRoleProcedure(['live_recording_publisher']);

const staffPerformanceProcedure = protectedProcedure
  .use(async ({ ctx, next }) => {
    if (!ctx.user?.email) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Not authenticated" });
    }

    const flag = await db.getAdminSetting(STAFF_PERFORMANCE_FEATURE_FLAG);
    const performanceEnabled = isStaffPerformanceEnabled(flag);
    const admin = await db.getAdminByEmail(ctx.user.email);
    let performanceAccess: "employee" | "manager" | null = admin ? "manager" : null;
    if (!admin) {
      const roles = await db.getUserRoles(ctx.user.id);
      const roleNames = new Set(roles.map((row) => row.role));
      performanceAccess = roleNames.has("staff_performance_manager")
        ? "manager"
        : roleNames.has("staff_performance_employee")
          ? "employee"
          : null;
    }

    if (!performanceAccess) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Staff performance access required",
      });
    }

    if (!performanceEnabled && performanceAccess !== "manager") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Staff performance management is disabled",
      });
    }

    return next({
      ctx: { ...ctx, admin: null, performanceAccess, performanceEnabled },
    });
  })
  .use(staffActivityTrackingMiddleware);

const studentSurveyProcedure = protectedProcedure
  .use(async ({ ctx, next }) => {
    if (!ctx.user?.email) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: "Not authenticated" });
    }

    const flag = await db.getAdminSetting(STUDENT_SURVEYS_FEATURE_FLAG);
    const surveyEnabled = isStudentSurveysEnabled(flag);
    const admin = await db.getAdminByEmail(ctx.user.email);
    const hasSurveyManagerRole = admin
      ? false
      : await db.hasAnyRole(ctx.user.id, ["student_surveys_manager"]);
    const surveyAccess = admin || hasSurveyManagerRole
      ? ("admin" as const)
      : ("student" as const);

    // Authorized managers can prepare the real workspace before launch, while
    // ordinary students remain unable to read or mutate survey data.
    if (!surveyEnabled && surveyAccess !== "admin") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Student surveys are disabled",
      });
    }

    return next({
      ctx: {
        ...ctx,
        admin,
        surveyAccess,
        surveyEnabled,
      },
    });
  })
  .use(staffActivityTrackingMiddleware);

function requireStudentSurveyAdmin(access: "student" | "admin") {
  if (access !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Student survey admin access required" });
  }
}

function requirePerformanceManager(access: "employee" | "manager") {
  if (access !== "manager") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Staff performance manager access required" });
  }
}

function requirePerformanceOwnerOrManager(
  access: "employee" | "manager",
  currentUserId: number,
  staffUserId: number,
) {
  if (access !== "manager" && currentUserId !== staffUserId) {
    throw new TRPCError({ code: "FORBIDDEN", message: "You may only access your own performance records" });
  }
}

function requireEditablePerformanceRecord(status: string) {
  if (!isEditableStaffPerformanceStatus(status as StaffPerformanceStatus)) {
    throw new TRPCError({ code: "CONFLICT", message: "This record is not editable in its current status" });
  }
}

function requirePerformanceTransition(
  actor: StaffPerformanceActor,
  from: StaffPerformanceStatus,
  to: StaffPerformanceStatus,
) {
  if (!canTransitionStaffPerformanceStatus(actor, from, to)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Invalid staff performance transition: ${from} -> ${to}`,
    });
  }
}

function requireManagerFeedbackForReturn(
  actor: StaffPerformanceActor,
  toStatus: StaffPerformanceStatus,
  managerFeedback: string | null | undefined,
  recordLabel: "daily log" | "weekly report"
) {
  if (
    actor === "manager" &&
    toStatus === "returned" &&
    !managerFeedback?.trim()
  ) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Manager feedback is required when returning a ${recordLabel}`,
    });
  }
}

function throwStaffPerformancePersistenceError(error: unknown): never {
  if (isUniqueConstraintError(error)) {
    throw new TRPCError({ code: "CONFLICT", message: "A performance record already exists for this period" });
  }
  if (error instanceof Error && error.message === "STAFF_PERFORMANCE_VERSION_CONFLICT") {
    throw new TRPCError({
      code: "CONFLICT",
      message: "This record changed since it was loaded. Refresh and try again.",
    });
  }
  throw error;
}

function throwStudentSurveyPersistenceError(error: unknown): never {
  if (isUniqueSurveyConstraintError(error)) {
    throw new TRPCError({ code: "CONFLICT", message: "A survey record already exists for this scope" });
  }
  throw error;
}

async function getStudentSurveyAudienceSnapshot(input: {
  surveyId: number;
  mode: StudentSurveyAudienceMode;
  userIds: number[];
}) {
  const [survey, students, assignedUserIds] = await Promise.all([
    db.getStudentSurvey(input.surveyId),
    db.getStudentsForNotification(),
    db.listStudentSurveyAssignedUserIds(input.surveyId),
  ]);
  if (!survey)
    throw new TRPCError({ code: "NOT_FOUND", message: "Survey not found" });

  const audience = resolveStudentSurveyAudience({
    students,
    mode: input.mode,
    userIds: input.userIds,
    assignedUserIds,
  });
  return { survey, audience };
}

function parseSurveyOptions(options: string | null | undefined): string[] {
  if (!options) return [];
  try {
    const parsed = JSON.parse(options);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function validateStudentSurveyAnswers(input: {
  questions: Array<{ id: number; isRequired: boolean; questionType: string; optionsJson?: string | null }>;
  answers: Array<{ questionId: number; answerText?: string | null; answerJson?: string | null }>;
}) {
  const questionById = new Map(input.questions.map((question) => [question.id, question]));
  const seen = new Set<number>();
  const normalized: Array<{
    questionId: number;
    answerText: string | null;
    answerJson: string | null;
  }> = [];

  const invalid = (message: string): never => {
    throw new TRPCError({ code: "BAD_REQUEST", message });
  };

  for (const answer of input.answers) {
    const question = questionById.get(answer.questionId);
    if (!question) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Answer references a question outside this survey" });
    }
    if (seen.has(answer.questionId)) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Duplicate answers for one question are not allowed" });
    }
    seen.add(answer.questionId);

    const answerText = answer.answerText?.trim() || null;
    const answerJson = answer.answerJson?.trim() || null;
    const options = parseSurveyOptions(question.optionsJson);
    let normalizedText: string | null = null;
    let normalizedJson: string | null = null;

    if (question.questionType === "short_text" || question.questionType === "long_text") {
      if (answerJson) invalid("Text questions require a text answer");
      normalizedText = answerText;
    } else if (question.questionType === "single_choice") {
      if (answerJson) invalid("Single-choice questions require exactly one option");
      if (answerText && !options.includes(answerText)) {
        invalid("Survey answer is not one of the allowed options");
      }
      normalizedText = answerText;
    } else if (question.questionType === "multiple_choice") {
      if (answerText) invalid("Multiple-choice questions require an option list");
      let selected: unknown = [];
      if (answerJson) {
        try {
          selected = JSON.parse(answerJson);
        } catch {
          invalid("Multiple-choice answers must be a valid option list");
        }
      }
      if (!Array.isArray(selected) || selected.some((value) => typeof value !== "string")) {
        invalid("Multiple-choice answers must be a valid option list");
      }
      const selectedOptions = selected as string[];
      if (new Set(selectedOptions).size !== selectedOptions.length) {
        invalid("Multiple-choice answers cannot contain duplicate options");
      }
      if (selectedOptions.some((value) => !options.includes(value))) {
        invalid("Survey answer contains an option that is not allowed");
      }
      normalizedJson = selectedOptions.length ? JSON.stringify(selectedOptions) : null;
    } else if (question.questionType === "rating") {
      if (answerJson) invalid("Rating questions require one numeric rating");
      const rating = answerText === null ? null : Number(answerText);
      if (rating !== null && (!Number.isInteger(rating) || rating < 1 || rating > 5)) {
        invalid("Rating answers must be between 1 and 5");
      }
      normalizedText = rating === null ? null : String(rating);
    } else {
      invalid("This survey contains an unsupported question type");
    }

    if (!normalizedText && !normalizedJson) {
      if (question.isRequired) invalid("Required survey answers cannot be empty");
      continue;
    }
    normalized.push({
      questionId: answer.questionId,
      answerText: normalizedText,
      answerJson: normalizedJson,
    });
  }

  const missingRequired = input.questions.some((question) => question.isRequired && !seen.has(question.id));
  if (missingRequired) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "All required survey questions must be answered" });
  }
  return normalized.sort((left, right) => left.questionId - right.questionId);
}

const hasTimedServiceExpired = (endDate?: string | null) => {
  if (!endDate) return false;

  const parsedEndDate = new Date(endDate);
  return !Number.isNaN(parsedEndDate.getTime()) && parsedEndDate.getTime() < Date.now();
};

const ensureLexaiAccess = async (ctx: { user: { id: number; email?: string | null } | null }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Not authenticated" });
  }

  const subscription = await db.getActiveLexaiSubscription(ctx.user.id);

  if (!subscription) {
    throw new TRPCError({ code: "FORBIDDEN", message: "No active LexAI subscription" });
  }

  // Accept both "key" (legacy key activation) and "completed" (package activation / order)
  const validStatuses = ["key", "completed"];
  if (!validStatuses.includes(String(subscription.paymentStatus ?? "").toLowerCase())) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "LexAI requires an active subscription",
    });
  }

  if (hasTimedServiceExpired(subscription.endDate)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "LexAI subscription expired" });
  }

  return { subscription };
};

const lexaiRequestInput = z.object({
  requestKey: z.string().uuid().optional(),
  sessionKey: z.string().uuid().optional(),
  language: z.enum(["ar", "en"]).default("ar"),
});
async function executeLexaiRoute(
  ctx: { user: { id: number; email?: string | null } },
  flow: LexaiFlow,
  input: LexaiAnalysisInput,
) {
  const { subscription } = await ensureLexaiAccess(ctx);
  const connection = await db.getDb();
  if (!connection)
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message:
        input.language === "ar"
          ? "تعذر الوصول إلى سجل التحليل."
          : "Analysis storage is unavailable.",
    });
  try {
    return await runLexaiAnalysis(
      {
        database: connection.$client,
        bucket: getWorkerEnv()?.VIDEOS_BUCKET,
        userId: ctx.user.id,
        subscriptionId: subscription.id,
      },
      flow,
      input,
    );
  } catch (error) {
    if (!(error instanceof LexaiRequestError)) throw error;
    const ar = input.language === "ar";
    const messages = {
      parent: ar
        ? "ابدأ تحليل M15 جديدًا ثم أرسل H4 للأداة نفسها ومن الجلسة نفسها."
        : "Start a new M15 analysis, then upload H4 for the same instrument and session.",
      conflict: ar
        ? "معرّف الطلب مرتبط بمدخلات مختلفة. ابدأ طلبًا جديدًا."
        : "This request identifier belongs to different inputs. Start a new request.",
      pending: ar
        ? "الطلب ما زال قيد المعالجة. تحقق من حالته قبل إعادة الإرسال."
        : "The request is still processing. Check its status before resubmitting.",
      unknown: ar
        ? "لم يتأكد اكتمال الطلب. تحقق من حالته أو اطلب مراجعة الدعم قبل بدء طلب آخر."
        : "Completion is uncertain. Check the request status or ask support before starting another request.",
      cleared: ar
        ? "حُذف السجل المرتبط بهذا الطلب. ابدأ جلسة جديدة."
        : "This request history was deleted. Start a new session.",
      unavailable: ar
        ? "تعذر استرجاع نتيجة التحليل. اطلب مراجعة الدعم."
        : "The analysis result is unavailable. Ask support to review it.",
      access: ar
        ? "تغيّرت صلاحية الخدمة أثناء المعالجة؛ حدّث الصفحة وتحقق من حالة الاشتراك."
        : "Service access changed during processing. Refresh and check subscription status.",
      failed:
        error.detail === "image_unavailable"
          ? ar
            ? "تعذرت قراءة الصورة. أعد رفع صورة JPEG أو PNG أو WebP واضحة."
            : "The image could not be read. Upload a clear JPEG, PNG or WebP image again."
          : ar
            ? "تعذر الحصول على تحليل مكتمل ومتسق. لم يُحتسب تحليل ناجح لهذا الطلب."
            : "A complete, consistent analysis could not be obtained. This request was not counted as a successful analysis.",
    };
    throw new TRPCError({
      code: ["unknown", "pending", "conflict", "cleared"].includes(error.code)
        ? "CONFLICT"
        : error.code === "access"
          ? "FORBIDDEN"
          : error.code === "unavailable"
            ? "INTERNAL_SERVER_ERROR"
            : "BAD_REQUEST",
      message: messages[error.code],
    });
  }
}

const requireActivePackage = async (userId: number) => {
  const sub = await db.getUserActivePackage(userId);
  if (!sub) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "يجب تفعيل مفتاح الباقة أولاً للوصول إلى الاختبارات",
    });
  }
};

const getEpisodeRequiredWatchSeconds = (episode: {
  duration?: number | null;
}) =>
  episode.duration && episode.duration > 0
    ? Math.min(120, Math.floor(episode.duration * 0.9))
    : 120;
const RECOMMENDATION_REACTIONS = ["like", "love", "sad", "fire", "rocket"] as const;
const RECOMMENDATION_ALERT_UNLOCK_SECONDS = 60;
const RECOMMENDATION_ALERT_EXPIRY_MINUTES = 15;
const ADMIN_USD_TO_ILS_RATE = 3.5;
const buildRecommendationThreadUnfollowUrl = (threadRootMessageId: number) =>
  `https://xflexacademy.com/recommendations?threadAction=unfollow&threadId=${threadRootMessageId}`;

const formatAdminIlsFromUsd = (amountUsd: number, language: "ar" | "en") =>
  new Intl.NumberFormat(language === "ar" ? "ar-EG" : "en-US", {
    style: "currency",
    currency: "ILS",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amountUsd * ADMIN_USD_TO_ILS_RATE);

const buildRecommendationPlainText = (payload: {
  type: "alert" | "recommendation" | "update" | "result";
  content: string;
  symbol?: string;
  side?: string;
  entryPrice?: string;
  stopLoss?: string;
  takeProfit1?: string;
  takeProfit2?: string;
  takeProfit3?: string;
  riskPercent?: string;
}) => {
  const lines: string[] = [];
  const title = payload.type === "alert"
    ? "تنبيه توصية"
    : payload.type === "result"
      ? "نتيجة توصية"
      : "توصية جديدة";

  lines.push(`XFlex - ${title}`);
  lines.push("------------------------------");
  if (payload.symbol) lines.push(`الزوج/الأصل: ${payload.symbol}`);
  if (payload.side) lines.push(`الاتجاه: ${payload.side}`);
  if (payload.entryPrice) lines.push(`الدخول: ${payload.entryPrice}`);
  if (payload.stopLoss) lines.push(`وقف الخسارة: ${payload.stopLoss}`);
  if (payload.takeProfit1) lines.push(`هدف 1: ${payload.takeProfit1}`);
  if (payload.takeProfit2) lines.push(`هدف 2: ${payload.takeProfit2}`);
  if (payload.takeProfit3) lines.push(`هدف 3: ${payload.takeProfit3}`);
  if (payload.riskPercent) lines.push(`نسبة المخاطرة: ${payload.riskPercent}`);
  lines.push("");
  lines.push(payload.content);
  lines.push("");
  lines.push("تابع القروب الآن للتنفيذ السريع.");

  return lines.join("\n");
};

type UserNotificationPrefs = {
  support_replies?: boolean;
  recommendations?: boolean;
  course_updates?: boolean;
  admin_announcements?: boolean;
  language?: "ar" | "en";
};

const parseNotificationPrefs = (notificationPrefs: string | null | undefined, context?: { userId?: number; source?: string }): UserNotificationPrefs => {
  if (!notificationPrefs) return {};
  try {
    const parsed = JSON.parse(notificationPrefs) as UserNotificationPrefs;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    logger.warn('[NOTIFICATIONS] Malformed notification_prefs ignored', context ?? {});
    return {};
  }
};

const recommendationNotificationsEnabled = (notificationPrefs: string | null | undefined) => {
  const prefs = parseNotificationPrefs(notificationPrefs);
  return prefs.recommendations !== false;
};

const getPreferredNotificationLanguage = (notificationPrefs: string | null | undefined): "ar" | "en" => {
  const prefs = parseNotificationPrefs(notificationPrefs);
  return prefs.language === "en" ? "en" : "ar";
};

const buildRecommendationAlertNotificationCopy = () => ({
  titleEn: 'Recommendations channel alert',
  titleAr: 'تنبيه قناة التوصيات',
  contentEn: `Be ready and open your trading app. The analyst is about to post a new recommendation in about ${RECOMMENDATION_ALERT_UNLOCK_SECONDS} seconds.`,
  contentAr: `كن مستعداً وافتح تطبيق التداول. المحلل على وشك نشر توصية جديدة خلال حوالي ${RECOMMENDATION_ALERT_UNLOCK_SECONDS} ثانية.`,
});

const buildRecommendationMessageNotificationCopy = (payload: {
  type: "recommendation" | "update" | "result";
  symbol?: string | null;
  content: string;
}) => {
  const symbolTag = payload.symbol ? ` — ${payload.symbol}` : '';
  const preview = payload.content.length > 100 ? `${payload.content.slice(0, 100)}…` : payload.content;

  if (payload.type === "result") {
    return {
      titleEn: `Trade Result${symbolTag}`,
      titleAr: `نتيجة الصفقة${symbolTag}`,
      contentEn: preview,
      contentAr: preview,
    };
  }

  if (payload.type === "update") {
    return {
      titleEn: `Trade Update${symbolTag}`,
      titleAr: `تحديث على الصفقة${symbolTag}`,
      contentEn: preview,
      contentAr: preview,
    };
  }

  return {
    titleEn: `New Recommendation${symbolTag}`,
    titleAr: `توصية جديدة${symbolTag}`,
    contentEn: preview,
    contentAr: preview,
  };
};

const ensureRecommendationReadAccess = async (ctx: { user: { id: number; email?: string | null } | null }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Not authenticated" });
  }

  const access = await db.getUserRecommendationsAccess(ctx.user.id);
  const isAdmin = !!(ctx.user.email && await db.getAdminByEmail(ctx.user.email));

  if (!access.hasSubscription && !access.canPublish && !isAdmin) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Recommendation group requires an active key.",
    });
  }

  return { ...access, isAdmin };
};

const ensureRecommendationPublishAccess = async (ctx: { user: { id: number; email?: string | null } | null }) => {
  const access = await ensureRecommendationReadAccess(ctx);
  if (!access.canPublish && !access.isAdmin) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only analysts can publish recommendations.",
    });
  }
  return access;
};

const getAttemptableQuizForLevel = async (level: number) => {
  const quiz = await db.getQuizForLevelWithQuestions(level);
  if (!quiz?.questions?.length) {
    return null;
  }

  const hasUnanswerableQuestion = quiz.questions.some((question) => !question.options?.length);
  return hasUnanswerableQuestion ? null : quiz;
};

const getEpisodeCompletionRequirementStatus = async (
  userId: number,
  episode: { id: number; order: number; duration?: number | null; titleAr?: string | null; titleEn?: string | null },
) => {
  const progress = await db.getUserEpisodeProgress(userId, episode.id);
  const requiredWatchSeconds = getEpisodeRequiredWatchSeconds(episode);
  const watchedDuration = Number(progress?.watchedDuration || 0);
  const watchSatisfied = watchedDuration >= requiredWatchSeconds;

  let quizRequired = false;
  let quizPassed = true;
  let quizBypassed = false;
  let quiz: Awaited<ReturnType<typeof getAttemptableQuizForLevel>> = null;
  const courseQuizLevel = getCourseQuizLevelForEpisodeOrder(episode.order);
  const quizLevel = courseQuizLevel && isCourseQuizLevelEnd(episode.order)
    ? courseQuizLevel.level
    : null;

  if (quizLevel !== null) {
    quiz = await getAttemptableQuizForLevel(quizLevel);
    if (quiz) {
      quizRequired = true;
      quizPassed = await db.hasUserPassedQuizLevel(userId, quizLevel);
      quizBypassed = await db.hasUserBypassedQuizLevel(userId, quizLevel);
    }
  }

  const isCompleted = !!progress?.isCompleted;
  const quizCleared = quizPassed || quizBypassed;
  const satisfied = isCompleted || (watchSatisfied && (!quizRequired || quizCleared));

  return {
    satisfied,
    isCompleted,
    watchedDuration,
    requiredWatchSeconds,
    watchSatisfied,
    quizRequired,
    quizPassed,
    quizBypassed,
    quizCleared,
    quizLevel,
    quizTitle: quiz?.title ?? null,
    quizPassingScore: quiz?.passingScore ?? null,
  };
};

const getEpisodeAccessBlock = async (
  userId: number,
  courseId: number,
  episode: { id: number; order: number; duration?: number | null },
  sortedEpisodes: Array<{ id: number; order: number; duration?: number | null; titleAr?: string | null; titleEn?: string | null }>,
) => {
  if (episode.order <= 1) return null;

  const previousEpisode = sortedEpisodes.find((ep) => ep.order === episode.order - 1);
  if (!previousEpisode) return null;

  const courseProgress = await db.getUserCourseProgress(userId, courseId);
  const previousCompleted = courseProgress.some((progress) => (
    progress.episodeId === previousEpisode.id && progress.isCompleted
  ));
  if (previousCompleted) return null;

  const status = await getEpisodeCompletionRequirementStatus(userId, previousEpisode);
  if (status.satisfied) return null;

  return {
    code: status.watchSatisfied ? "previous_quiz_required" : "previous_watch_required",
    previousEpisode: {
      id: previousEpisode.id,
      order: previousEpisode.order,
      titleAr: previousEpisode.titleAr ?? null,
      titleEn: previousEpisode.titleEn ?? null,
    },
    requirement: status,
  };
};

const ensureEpisodeUnlockedForUser = async (userId: number, courseId: number, episodeId: number) => {
  const episodes = await db.getEpisodesByCourseId(courseId);
  const sortedEpisodes = [...episodes].sort((a, b) => a.order - b.order);
  const episode = sortedEpisodes.find((ep) => ep.id === episodeId);

  if (!episode) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Episode not found in this course' });
  }

  const block = await getEpisodeAccessBlock(userId, courseId, episode, sortedEpisodes);
  if (block) {
    const previousLabel = block.previousEpisode.titleEn || block.previousEpisode.titleAr || `episode ${block.previousEpisode.order}`;
    const action = block.requirement.watchSatisfied && block.requirement.quizRequired
      ? `pass the previous episode quiz${block.requirement.quizTitle ? ` (${block.requirement.quizTitle})` : ""}`
      : `watch more of the previous episode (${Math.ceil(block.requirement.requiredWatchSeconds / 60)} min required)`;

    throw new TRPCError({
      code: 'FORBIDDEN',
      message: `Complete ${previousLabel} first: ${action}.`,
    });
  }

  return { episode, episodes: sortedEpisodes };
};

const hasEpisodeCompletionRequirementsSatisfied = async (
  userId: number,
  episode: { id: number; order: number; duration?: number | null },
) => {
  const status = await getEpisodeCompletionRequirementStatus(userId, episode);
  return status.satisfied;
};

// ============================================================================
// AI Proof Verification for Broker Onboarding
// ============================================================================
async function verifyOnboardingProofWithAI(stepId: number, step: string, proofUrl: string, brokerId?: number) {
  const broker = brokerId ? await db.getBrokerById(brokerId) : null;
  const brokerName = broker?.nameEn?.trim() || 'the selected broker';
  const minimumDeposit = Number(broker?.minDeposit ?? 0) > 0 ? Number(broker?.minDeposit) : 10;
  const depositCurrency = (broker?.minDepositCurrency || 'USD').toUpperCase();
  const amountLabel = `${minimumDeposit} ${depositCurrency}`;

  const prompt = getBrokerProofPrompt(step, brokerName, amountLabel);
  if (!prompt) return; // No AI check for select_broker

  let data: any;
  try {
    data = await invokeOpenAiChatCompletion({
      usage: {
        endpoint: "onboarding.verifyProofWithAI",
        featureName: "broker_onboarding",
        flowType: "onboarding",
        flowId: `onboarding-step-${stepId}`,
        actionType: `verify_${step}`,
        requestMode: "vision",
        imageDetail: "low",
        metadata: JSON.stringify({ stepId, step }),
      },
      body: {
      model: ACADEMY_AI_MODEL,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            { type: "image_url", image_url: { url: proofUrl, detail: "low" } },
          ],
        },
      ],
      max_tokens: 200,
      temperature: 0,
      },
    });
  } catch (error) {
    logger.error('[Onboarding AI] OpenAI request failed', {
      stepId,
      step,
      error: error instanceof Error ? error.message : String(error),
    });
    return;
  }

  const text = data?.choices?.[0]?.message?.content?.trim() ?? "";

  // Parse JSON from response
  let confidence = 0;
  let reason = "AI analysis failed";
  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      confidence = Math.max(0, Math.min(1, Number(parsed.confidence) || 0));
      reason = String(parsed.reason || "No reason provided").substring(0, 500);
    }
  } catch {
    logger.error('[Onboarding AI] Failed to parse response', { text });
    return;
  }

  logger.info('[Onboarding AI] Verification result', { stepId, step, confidence, reason });

  // Save result (auto-approves if confidence >= 0.9 via saveOnboardingAiResult)
  await db.saveOnboardingAiResult(stepId, confidence, reason);
}

// ============================================================================
// Support Chat — Working Hours & AI Auto-Reply
// ============================================================================

export const SUPPORT_AI_SYSTEM_PROMPT = `You are the XFlex Trading Academy support assistant. You help students with courses, packages, subscriptions, and platform usage.

${SUPPORT_AI_ACADEMY_KNOWLEDGE}

Common topics you can help with:
- How to activate a package key (go to Dashboard, enter the key)
- How to access courses and watch episodes
- Quiz system and eight level-checkpoint quizzes
- Locked lessons or missing lesson quizzes: ask the student to complete the previous lesson. If no checkpoint quiz is configured there, explain that no quiz is required. Ask for the course name and lesson number if it still does not unlock.
- Recommendations not visible: ask them to check that their package/subscription is active, then open the Recommendations page. If they ask for a renewal key, missing key, expired subscription, or account-specific activation, say support must check their account.
- For late alerts distinguish the readiness notice, actual recommendation, website, email, and phone notification. Ask when it happened in Palestine time. Do not assume a device, network, or provider fault. A repeated failure after checks needs a human review of delivery records.
- A lecture link may refer to a different class or a personal appointment. Clarify which before giving a route. Never invent a link or treat a proposed time as confirmed.
- For Trade Copier, distinguish standalone access, bundle eligibility, subscription fee, profit share and broker deposit. Do not quote unverified amounts, promise recovery, or recommend adding funds. If the student already told you the service or device, move to the next step. If a personal statement differs from a report, ask for the period and request human review.
- Arabic phrases such as "حجز الأرباح" or "تثبيت الأرباح" are ambiguous. Ask whether the student means withdrawing broker funds, closing/protecting profit on a trade, or an academy feature. Do not assume there is a profit-booking option in the academy dashboard.
- Broker/deposit issues: suggest checking account verification, card/account name match, available balance, broker payment restrictions, and contacting broker support. For VT Markets, distinguish a new registration from transferring an existing account under Rawan; follow the exact VT Markets facts above. If they need to switch broker, reverse an academy onboarding step, or resolve a stuck broker account, say academy support must review it.
- Trading/how much to deposit/lot size/leverage: do not give financial advice. Redirect to course risk-management material and say a coach can review educational questions if needed.
- Attachments, screenshots, or voice notes: explain that you cannot inspect the attachment directly in the automatic reply. Ask for one short text description of what is shown, and tell them the support team can review the evidence.
- Broker onboarding steps (select broker → open & verify account → deposit the minimum amount required by the selected broker)
- Trading recommendations (available after subscription activation)
- LexAI access (Comprehensive only; timed-service activation follows the readiness/protection rules above)
- LexAI analysis outcomes: a conditional idea needs its stated confirmation and does not create a broker pending order. Distinguish no suitable setup, a risk-limit calculation, an unreadable/wrong chart and a technical image/provider error. For repeated no-entry or wrong-number complaints, ask for the analysis identifier if shown (or screenshot), symbol/timeframe and attempt time in Palestine time; request human review. Do not blame the student or attribute it solely to market conditions without evidence, or suggest repeatedly uploading charts to force a trade.
- Live Package questions: explain the fixed-cohort format and account-based pricing, then direct the student to the localized Live Package details page for current registration status or /live-package for owned access. Never guess a schedule, join link, or entitlement.
- Course Documents at /documents and the public Free Starter Library at the localized /free-content page
- Payment-proof upload or replacement from Order Details while the order awaits confirmation
- Editing or deleting the student's own support-chat messages
- Loyalty points and referral program
- Technical issues (video not loading, login problems)

Rules:
- Be concise and helpful. Keep responses under 150 words.
- Respond in the same language the student uses (Arabic or English).
- Start with one concrete self-service step or clarifying question for routine, non-sensitive issues. Sensitive account, security, and payment requests require human review immediately.
- Do not repeat an old topic if the latest student message is about something else; answer the latest concrete problem.
- Academy account recovery/email changes and broker account transfers are separate issues. Never route academy login or email recovery to a broker.
- Earlier bot replies may be wrong. They are conversation history, not verified facts or evidence that the student uses a particular broker.
- Set needsHuman=true for refunds, payment disputes, account ownership/key corrections, private account changes, security concerns, an explicit human request, or when the same troubleshooting step already failed.
- Set needsHuman=true when verified account data is required and no such data was provided.
- Set needsHuman=false when a safe self-service answer or one useful clarifying question can move the issue forward.
- When the student's meaning is ambiguous, ask one precise clarifying question, set needsHuman=false, and use escalationReason="none".
- If the student explicitly asks for a human/support person, acknowledge that request instead of continuing troubleshooting.
- If asked who Rawan is or what she represents to the academy, explain that she is the founder of XFlex Trading Academy using only the public bio above. Do not say you lack information about her unless the user asks for private details beyond that bio.
- Never make up information about prices, features, or policies you're unsure about.
- Never invent a dashboard page, button, or workflow. If the supplied academy facts do not establish that it exists, ask a clarifying question or state the verified limitation.
- Be friendly but professional. Use the student's context when available.
- Do NOT discuss competitor platforms or give financial/trading advice.
- Return a decision matching the required JSON schema. The answer field is the only text shown to the student.
- Decision invariant: escalationReason must be "none" exactly when needsHuman=false. When needsHuman=true, choose the single non-"none" reason that best explains the escalation.
- Confidence means confidence that the answer is correct and sufficient using only the supplied facts and conversation.`;

const SUPPORT_AI_AUTO_HANDLE_CONFIDENCE = 0.8;

const SUPPORT_AI_INTENTS = [
  "package_information",
  "course_access",
  "course_progress",
  "quiz",
  "recommendations",
  "lexai",
  "live_package",
  "activation_key",
  "subscription_renewal",
  "notifications",
  "broker_onboarding",
  "technical_issue",
  "billing_or_refund",
  "account_change",
  "security",
  "financial_advice",
  "human_request",
  "other",
] as const;

const SUPPORT_AI_ESCALATION_REASONS = [
  "none",
  "explicit_request",
  "billing_or_refund",
  "account_ownership",
  "account_change",
  "security",
  "account_data_required",
  "repeated_failed_step",
  "unsupported_attachment",
  "low_confidence",
] as const;

type SupportAIIntent = typeof SUPPORT_AI_INTENTS[number];
type SupportAIEscalationReason = typeof SUPPORT_AI_ESCALATION_REASONS[number];

export const SUPPORT_AI_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    intent: {
      type: "string",
      enum: SUPPORT_AI_INTENTS,
      description: "The single best category for the student's latest message.",
    },
    answer: {
      type: "string",
      description: "A concise answer in the student's language using only verified academy facts; ask one question when meaning is ambiguous.",
    },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    needsHuman: {
      type: "boolean",
      description: "True only when a human must review the case; false when self-service or one clarifying question can safely continue.",
    },
    escalationReason: {
      type: "string",
      enum: SUPPORT_AI_ESCALATION_REASONS,
      description: "Must be none when needsHuman is false, and must be a non-none reason when needsHuman is true.",
    },
  },
  required: ["intent", "answer", "confidence", "needsHuman", "escalationReason"],
  additionalProperties: false,
} as const;

type SupportAIReplyCore = {
  intent: SupportAIIntent;
  answer: string;
  confidence: number;
  needsHuman: boolean;
  escalationReason: SupportAIEscalationReason;
};

type SupportAIReply = SupportAIReplyCore & {
  decisionSource: "openai" | "local_attachment" | "local_rule";
  providerRequestId: string | null;
  model: string | null;
  validationOutcome: "valid" | "normalized";
  validationIssue: string | null;
  latencyMs: number | null;
};

type ParsedSupportAIReply = {
  reply: SupportAIReplyCore;
  validationOutcome: "valid" | "normalized";
  validationIssue: string | null;
};

function studentSupportConversation<T extends { aiChangedById?: number | null; aiChangedByType?: string | null; aiChangedAt?: string | null }>(conversation: T) {
  const { aiChangedById, aiChangedByType, aiChangedAt, ...publicState } = conversation;
  return publicState;
}

function isExplicitHumanSupportRequest(content: string) {
  const normalized = normalizeSupportText(content);
  if (!normalized) return false;
  if (/(?:لا اريد|ما بدي|لا احتاج|don.t (?:want|need)).{0,30}(?:موظف|دعم بشري|وكيل بشري|human|agent)/i.test(normalized)) return false;

  const explicitArabicPhrases = [
    "مساعد بشري",
    "وكيل بشري",
    "شخص حقيقي",
    "موظف حقيقي",
    "دعم بشري",
    "بدي احكي مع موظف",
    "بدي أحكي مع موظف",
    "اريد التحدث مع موظف",
    "أريد التحدث مع موظف",
    "اريد التواصل مع الدعم",
    "أريد التواصل مع الدعم",
    "احكي مع فريق الدعم",
    "أحكي مع فريق الدعم",
  ];
  if (explicitArabicPhrases.some((phrase) => normalized.includes(normalizeSupportText(phrase)))) {
    return true;
  }

  if (/(?:بدي|اريد|ممكن|طلب|احتاج).{0,25}(?:موظف|وكيل بشري|دعم بشري)/.test(normalized)) return true;

  return [
    /\b(?:real\s+person|human\s+(?:agent|support|representative)|live\s+agent|support\s+(?:person|agent|representative))\b/i,
    /\b(?:speak|talk|chat|connect|transfer)\s+(?:me\s+)?(?:to|with)\s+(?:a\s+)?(?:human|agent|representative|support(?:\s+team)?)\b/i,
    /^(?:human|agent|representative)\s*(?:please|now)?[.!?]*$/i,
  ].some((pattern) => pattern.test(normalized));
}

function getSupportAttachmentAutoReply(content: string, isArabicPreferred: boolean): SupportAIReply | null {
  const trimmed = content.trim();
  const looksAttachmentOnly = /^\[[^\]]+\]$/.test(trimmed) || trimmed.includes("رسالة صوتية") || /voice message/i.test(trimmed);
  if (!looksAttachmentOnly) return null;

  return {
    intent: "other",
    answer: isArabicPreferred
      ? "وصلتني المرفقات. لا أستطيع قراءة الصورة أو الرسالة الصوتية تلقائياً هنا، فاكتبي لي بجملة قصيرة ما الذي يظهر فيها أو ما المشكلة، وإذا كانت تحتاج مراجعة حسابك سيكمل فريق الدعم معك."
      : "I received the attachment. I cannot inspect images or voice notes automatically here, so please write one short sentence describing what it shows.\n\nوصلتني المرفقات. لا أستطيع قراءة الصورة أو الرسالة الصوتية تلقائياً هنا، فاكتب/ي بجملة قصيرة ما المشكلة.",
    confidence: 0.5,
    needsHuman: false,
    escalationReason: "none",
    decisionSource: "local_attachment",
    providerRequestId: null,
    model: null,
    validationOutcome: "valid",
    validationIssue: null,
    latencyMs: 0,
  };
}

function getRepeatedNotificationFailureAutoReply(
  conversationMessages: Array<{ senderType: string; content: string }>,
  latestContent: string,
  isArabicPreferred: boolean,
): SupportAIReply | null {
  const latest = latestContent.trim();
  if (!latest) return null;

  const notificationTopic = /(?:\b(?:e-?mail|notification|spam|junk|inbox)\b|(?:إشعار|اشعار|إيميل|ايميل|بريد|سبام|الرسائل))/i;
  const failedAfterTrying = /(?:\b(?:still|already|tried|checked|never|nothing|not|no|doesn['’]?t|didn['’]?t|can['’]?t)\b|(?:لسا|لسه|ما\s*زال|مازال|مش|مو|لم|ولا|جرب|شيك|فتش|تأكد))/i;
  if (!notificationTopic.test(latest) || !failedAfterTrying.test(latest)) return null;

  let skippedLatest = false;
  const earlierMessages = conversationMessages.filter((message) => {
    if (!skippedLatest && message.senderType === "client" && message.content.trim() === latest) {
      skippedLatest = true;
      return false;
    }
    return true;
  });
  const hasPreviousNotificationComplaint = earlierMessages.some((message) => (
    message.senderType === "client" && notificationTopic.test(message.content)
  ));
  const troubleshootingStep = /(?:\b(?:check|enable|settings|preferences|profile|verify|try|look|spam|junk|inbox)\b|(?:راجع|تحقق|تأكد|جرب|شيك|فتش|الإعدادات|الاعدادات|الملف|سبام|البريد))/i;
  const hasPreviousTroubleshooting = earlierMessages.some((message) => (
    message.senderType !== "client"
    && notificationTopic.test(message.content)
    && troubleshootingStep.test(message.content)
  ));
  if (!hasPreviousNotificationComplaint || !hasPreviousTroubleshooting) return null;

  return {
    intent: "notifications",
    answer: isArabicPreferred
      ? "واضح أنك جرّبت الخطوات المقترحة وما زالت إشعارات البريد لا تصلك. حوّلت المحادثة الآن لفريق الدعم ليتحقق من حسابك وحالة تسليم البريد."
      : "You already tried the suggested steps and email notifications still are not arriving. I have escalated this conversation so the support team can check your account and email-delivery status.",
    confidence: 1,
    needsHuman: true,
    escalationReason: "repeated_failed_step",
    decisionSource: "local_rule",
    providerRequestId: null,
    model: null,
    validationOutcome: "valid",
    validationIssue: "deterministic_repeated_notification_failure",
    latencyMs: 0,
  };
}

function getGuidanceAutoReply(messages: Array<{ senderType: string; content: string }>, latest: string): SupportAIReply | null {
  const guidance = getSupportGuidance(messages, latest);
  return guidance ? { ...guidance, confidence: 1, decisionSource: 'local_rule', providerRequestId: null,
    model: null, validationOutcome: 'valid', latencyMs: 0 } : null;
}

function getVtMarketsMigrationAutoReply(
  conversationMessages: Array<{ senderType: string; content: string }>,
  latestContent: string,
  isArabicPreferred: boolean,
): SupportAIReply | null {
  const latest = latestContent.trim();
  if (!latest) return null;

  if (isAcademyAccountRecoveryRequest(latest)) return null;
  if (/(?:academy|course|اكاديمي|أكاديمي|الدورة|الدوره|الموقع)/i.test(latest) && !mentionsVtMarkets(latest)) return null;
  // Only the student's statements can establish broker context; a previous bot mistake cannot.
  const context = conversationMessages.filter((message) => message.senderType === "client")
    .slice(0, 8).map((message) => message.content).join("\n");
  const hasVtContext = mentionsVtMarkets(context);
  const hasMigrationContext = /(?:\b(?:transfer|move|migrate|existing account|agency)\b|انقل|نقل|تحويل|وكالة|تحت\s+(?:وكالة|حساب|بروفايل)|حساب(?:ي|ك)?\s+(?:الحالي|الموجود))/i.test(context);
  const asksWhereOrWhatToDo = /(?:\b(?:where|how|what (?:do|should)|referral|code)\b|وين|اين|أين|كيف|شو\s*اعمل|الكود|كود|رقم\s*(?:الاحالة|الإحالة|الوكالة))/i.test(latest);
  if (!hasVtContext || !hasMigrationContext || !asksWhereOrWhatToDo) return null;

  return {
    intent: "broker_onboarding",
    answer: isArabicPreferred
      ? "بما أن حسابك موجود مسبقاً لدى VT Markets وتريد نقله تحت وكالة الكوتش روان، لا تضع الكود في خانة تسجيل ولا تفتح حساباً جديداً. تواصل مع الدعم الفني لـ VT Markets واطلب نقل حسابك الحالي تحت رقم الوكالة 7447512. وإذا طلبوا كود الإحالة، أعطهم dOwr0sLk. عملية النقل وتأكيدها تتم من طرف دعم VT Markets."
      : "Because you already have a VT Markets account and want it moved under Coach Rawan, do not enter the code in a new-registration field or open another account. Contact VT Markets support and ask them to transfer your existing account under agency number 7447512. If they request the referral code, provide dOwr0sLk. VT Markets support must complete and confirm the transfer.",
    confidence: 1,
    needsHuman: false,
    escalationReason: "none",
    decisionSource: "local_rule",
    providerRequestId: null,
    model: null,
    validationOutcome: "valid",
    validationIssue: "deterministic_vt_markets_account_migration",
    latencyMs: 0,
  };
}

function parseSupportAIReply(value: unknown): ParsedSupportAIReply | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  if (
    typeof candidate.intent !== "string"
    || !SUPPORT_AI_INTENTS.includes(candidate.intent as SupportAIIntent)
    || typeof candidate.answer !== "string"
    || !candidate.answer.trim()
    || typeof candidate.confidence !== "number"
    || !Number.isFinite(candidate.confidence)
    || candidate.confidence < 0
    || candidate.confidence > 1
    || typeof candidate.needsHuman !== "boolean"
    || typeof candidate.escalationReason !== "string"
    || !SUPPORT_AI_ESCALATION_REASONS.includes(candidate.escalationReason as SupportAIEscalationReason)
  ) {
    return null;
  }

  let needsHuman = candidate.needsHuman;
  let escalationReason = candidate.escalationReason as SupportAIEscalationReason;
  let validationIssue: string | null = null;

  if (needsHuman && escalationReason === "none") {
    escalationReason = "low_confidence";
    validationIssue = "needs_human_with_none_reason";
  } else if (!needsHuman && escalationReason !== "none") {
    // A non-none escalation reason is stronger safety evidence than the
    // contradictory boolean. Preserve the answer but keep the case visible.
    needsHuman = true;
    validationIssue = "non_none_reason_without_needs_human";
  }

  return {
    reply: {
      intent: candidate.intent as SupportAIIntent,
      answer: candidate.answer.trim(),
      confidence: candidate.confidence,
      needsHuman,
      escalationReason,
    },
    validationOutcome: validationIssue ? "normalized" : "valid",
    validationIssue,
  };
}

/** Generate a structured support decision with local guidance and the configured model. */
async function generateSupportAIReply(
  conversationMessages: Array<{ senderType: string; content: string }>,
  usage: {
    userId?: number | null;
    conversationId?: number | null;
    actionType: "support_auto_reply" | "support_suggest_reply";
  },
): Promise<SupportAIReply | null> {
  const startedAt = Date.now();
  const latest = conversationMessages.find(message => message.senderType === 'client')?.content ?? '';
  const guidance = getSupportGuidance(conversationMessages, latest);
  if (guidance) return {
    ...guidance, confidence: 1, decisionSource: 'local_rule', providerRequestId: null,
    model: null, validationOutcome: 'valid', latencyMs: 0,
  };
  if (!ENV.openaiApiKey) return null;

  // getSupportMessages returns newest-first. Restore chronological order before
  // taking the latest context, and retain real bot replies so the assistant
  // knows which troubleshooting steps it already suggested.
  const recentMessages = [...conversationMessages]
    .reverse()
    .filter((msg) => (
      msg.content.trim()
      && !msg.content.startsWith("⚠️ Student requested a human agent.")
    ))
    .slice(-16);

  const chatMessages: Array<{ role: string; content: string }> = [
    { role: 'system', content: SUPPORT_AI_SYSTEM_PROMPT },
  ];

  for (const msg of recentMessages) {
    chatMessages.push({
      role: msg.senderType === 'client' ? 'user' : 'assistant',
      content: redactActivationKeys(msg.content),
    });
  }

  try {
    const data: any = await invokeOpenAiChatCompletion({
      usage: {
        userId: usage.userId ?? null,
        endpoint: "support.generateAiReply",
        featureName: "support_chat",
        flowType: "support",
        flowId: usage.conversationId != null ? `support-conversation-${usage.conversationId}` : null,
        actionType: usage.actionType,
        requestMode: "text",
      },
      body: {
        model: ACADEMY_AI_MODEL,
        messages: chatMessages,
        max_tokens: 400,
        temperature: 0.2,
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "support_ai_reply",
            strict: true,
            schema: SUPPORT_AI_RESPONSE_SCHEMA,
          },
        },
      },
    });
    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) return null;
    try {
      const parsed = parseSupportAIReply(JSON.parse(text));
      if (!parsed) {
        logger.warn("[Support AI] Structured reply failed application validation");
        return null;
      }
      const latestStudentText = recentMessages.filter((message) => message.senderType === "client").at(-1)?.content ?? "";
      const sensitiveReview = getSensitiveSupportReview(parsed.reply.intent, /[\u0600-\u06FF]/.test(latestStudentText));
      const unverifiedBrokerMigration = !sensitiveReview
        && mentionsVtMarkets(parsed.reply.answer)
        && /(?:transfer|agency|نقل|وكالة)/i.test(parsed.reply.answer)
        && !recentMessages.some((message) => message.senderType === "client" && mentionsVtMarkets(message.content));
      return {
        ...parsed.reply,
        ...(parsed.reply.needsHuman && parsed.reply.intent === 'human_request'
          ? {answer:supportHandoffAcknowledgement(/[\u0600-\u06FF]/.test(latestStudentText),/(?:zoom|زوم|مكالم|\bcall\b)/i.test(latestStudentText))} : {}),
        ...(sensitiveReview ? { ...sensitiveReview, needsHuman: true } : {}),
        ...(unverifiedBrokerMigration ? {
          intent: "other" as const,
          answer: /[\u0600-\u06FF]/.test(latestStudentText)
            ? "هل تقصد حسابك في الأكاديمية أم حسابك لدى شركة التداول؟"
            : "Do you mean your academy account or your account with a broker?",
        } : {}),
        decisionSource: "openai",
        providerRequestId: typeof data?.id === "string" ? data.id : null,
        model: typeof data?.model === "string" ? data.model : null,
        validationOutcome: sensitiveReview || unverifiedBrokerMigration ? "normalized" : parsed.validationOutcome,
        validationIssue: sensitiveReview ? "sensitive_intent_requires_human" : unverifiedBrokerMigration ? "unverified_broker_migration_context" : parsed.validationIssue,
        latencyMs: Math.max(0, Date.now() - startedAt),
      };
    } catch (error) {
      logger.warn("[Support AI] Invalid structured reply", {
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  } catch (err) {
    logger.error('[Support AI] Failed to generate reply', { error: String(err) });
    return null;
  }
}

function getSupportMessageId(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
  if (!value || typeof value !== "object") return null;
  const id = (value as { id?: unknown }).id;
  return typeof id === "number" && Number.isInteger(id) && id > 0 ? id : null;
}

async function recordSupportAiDecisionSafely(input: {
  conversationId: number;
  userId?: number | null;
  triggerMessageId?: number | null;
  botMessageId?: number | null;
  actionType: "support_auto_reply" | "support_suggest_reply";
  decision: SupportAIReply;
}) {
  try {
    await db.recordSupportAiDecision({
      conversationId: input.conversationId,
      userId: input.userId ?? null,
      triggerMessageId: input.triggerMessageId ?? null,
      botMessageId: input.botMessageId ?? null,
      actionType: input.actionType,
      decisionSource: input.decision.decisionSource,
      providerRequestId: input.decision.providerRequestId,
      model: input.decision.model,
      intent: input.decision.intent,
      confidence: input.decision.confidence,
      needsHuman: input.decision.needsHuman,
      escalationReason: input.decision.escalationReason,
      validationOutcome: input.decision.validationOutcome,
      validationIssue: input.decision.validationIssue,
      latencyMs: input.decision.latencyMs,
    });
  } catch (error) {
    // Decision observability must never prevent the student from receiving a
    // support reply. Deployment order still applies migration 083 first.
    logger.warn("[Support AI] Failed to persist decision audit", {
      conversationId: input.conversationId,
      actionType: input.actionType,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

function buildSupportStaffEmailContent(input: {
  clientName?: string | null;
  clientEmail?: string | null;
  conversationId: number;
  latestMessage: string;
  recentClientMessages: Array<{ content: string; createdAt?: string | null }>;
}) {
  const clientLabel = input.clientName?.trim() || input.clientEmail || `User #${input.conversationId}`;
  const lines = [
    `Client: ${clientLabel}`,
    input.clientEmail ? `Email: ${input.clientEmail}` : null,
    `Conversation: #${input.conversationId}`,
    "",
    "Latest message:",
    input.latestMessage,
  ].filter((line): line is string => line !== null);

  const recent = input.recentClientMessages
    .filter((message) => message.content?.trim())
    .slice(-5);

  if (recent.length > 1) {
    lines.push("", "Recent client messages:");
    for (const message of recent) {
      const time = message.createdAt ? formatAcademyDateTime(message.createdAt, 'en') + ` ${ACADEMY_TIME_LABEL_EN}` : "";
      lines.push(`- ${time ? `${time}: ` : ""}${message.content.trim()}`);
    }
  }

  return lines.join("\n").slice(0, 1800);
}

function attachOrderDisplayPricing<
  TOrder extends {
    subtotal: number;
    discountAmount?: number | null;
    vatAmount: number;
    totalAmount: number;
    currency?: string | null;
    isUpgrade?: boolean | null;
  },
  TPackageItem extends {
    packageSlug: string | null;
    pricingFormatVersion?: number | null;
    grossSubtotalMinor?: number | null;
    grossDiscountMinor?: number | null;
  },
>(order: TOrder, packageItems: TPackageItem[]) {
  const pricing = getOrderDisplayAmountsIls({
    subtotal: order.subtotal,
    discountAmount: order.discountAmount,
    vatAmount: order.vatAmount,
    totalAmount: order.totalAmount,
    currency: order.currency,
    packageSlug:
      packageItems.length === 1 ? packageItems[0]?.packageSlug : null,
    isUpgrade: !!order.isUpgrade,
  });
  const snapshot = packageItems.find(item => item.pricingFormatVersion != null);
  const context = getOrderInvoiceContextIls(
    {
      totalAmount: order.totalAmount,
      currency: order.currency,
      packageSlug:
        packageItems.length === 1 ? packageItems[0]?.packageSlug : null,
      isUpgrade: !!order.isUpgrade,
    },
    snapshot
      ? {
          formatVersion: snapshot.pricingFormatVersion!,
          grossSubtotalMinor: snapshot.grossSubtotalMinor ?? NaN,
          grossDiscountMinor: snapshot.grossDiscountMinor ?? NaN,
        }
      : undefined
  );
  const publicItems = packageItems.map(
    ({
      pricingFormatVersion,
      grossSubtotalMinor,
      grossDiscountMinor,
      ...item
    }) => item
  );
  return { ...order, ...pricing, ...context, packageItems: publicItems };
}

async function decorateAdminOrderRows(orders: Awaited<ReturnType<typeof db.getAllOrders>>, canReadRequestEvidence:boolean) {
  if(!orders.length)return [];
        const packageItems = await db.getOrderPackageConfigurationSummaries(orders.map((order) => order.id));
        const itemsByOrder = new Map<number, typeof packageItems>();
        const fulfillmentRows = await db.getOrderKeyFulfillmentRows(orders.map(order => order.id));
        const fulfillmentByOrder = new Map<number, typeof fulfillmentRows>();
        for (const row of fulfillmentRows) {
          const rows = fulfillmentByOrder.get(row.orderId) ?? [];
          rows.push(row);
          fulfillmentByOrder.set(row.orderId, rows);
        }
        const renewalCredits = await getRenewalCreditBalances(orders.map(order => order.userId));
        for (const item of packageItems) {
          const existing = itemsByOrder.get(item.orderId) ?? [];
          existing.push(item);
          itemsByOrder.set(item.orderId, existing);
        }
        return orders.map((order) => attachOrderDisplayPricing(
          { ...(canReadRequestEvidence ? order : { ...order, termsAcceptedIpAddress: null, termsAcceptedUserAgent: null }), renewalCreditIlsMinor: renewalCredits.get(order.userId) ?? 0,
            fulfillment: describeOrderKeyFulfillment({ status: order.status, transactionPurpose: order.transactionPurpose,
              packageIds: [...new Set((itemsByOrder.get(order.id) ?? []).map(item => item.packageId))], rows: fulfillmentByOrder.get(order.id) ?? [] }) },
          itemsByOrder.get(order.id) ?? [],
        ));
}

export const appRouter = router({
  liveExpert: liveExpertRouter,
  system: systemRouter,
  emailPreferences: router({
    unsubscribe: publicProcedure
      .input(z.object({ token: z.string().min(10).max(2000) }))
      .mutation(async ({ input }) => {
        const payload = await verifyUnsubscribeToken(input.token);
        if (!payload) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid unsubscribe link.' });
        }

        await db.recordEmailUnsubscribe({
          email: payload.email,
          category: payload.category,
          token: input.token,
          source: 'unsubscribe_page',
        });

        return {
          success: true,
          email: payload.email,
          category: payload.category,
        };
      }),
  }),
  
  interfaceAnnouncements: router({
    // Client identity/login fields separate cache entries; persistence always uses authenticated server values.
    status: protectedProcedure
      .input(z.object({ accountId: z.number().int(), loginAt: z.string().max(100) }))
      .query(({ ctx, input }) => {
        if (input.accountId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
        return getInterfaceAnnouncementStatus(ctx.user.id, String(ctx.user.lastSignedIn ?? "legacy-session"));
      }),
    respond: protectedProcedure
      .input(z.object({ accountId: z.number().int(), action: z.enum(["dismiss", "later"]) }))
      .mutation(({ ctx, input }) => {
        if (input.accountId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
        return recordInterfaceAnnouncementAction(ctx.user.id, String(ctx.user.lastSignedIn ?? "legacy-session"), input.action);
      }),
  }),

  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),

    termsStatus: authenticatedProcedure
      .input(z.object({ accountId: z.number().int(), loginAt: z.string().max(100) }).optional())
      .query(async ({ ctx, input }) => {
      if (input && input.accountId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
      if (ctx.user.id < 0 || ctx.user.isStaff) {
        return {
          gateEnabled: false,
          isClient: false,
          accepted: true,
          requiresAcceptance: false,
          currentVersion: CURRENT_TERMS_VERSION,
          latestAcceptance: null,
        };
      }

      const status = await db.getUserTermsAcceptanceStatus(ctx.user.id, ctx.user.email);
      return { ...status, currentVersion: CURRENT_TERMS_VERSION };
    }),

    acceptTerms: authenticatedProcedure
      .input(z.object({
        accepted: z.literal(true),
        accountId: z.number().int().positive(),
        termsVersion: z.literal(CURRENT_TERMS_VERSION),
      }))
      .mutation(async ({ ctx, input }) => {
        // Another tab may have changed the session cookie since this consent
        // screen rendered. Never record that screen's consent for a new account.
        if (input.accountId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
        if (ctx.user.id < 0 || ctx.user.isStaff) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Customer terms acceptance is not required" });
        }

        const status = await db.getUserTermsAcceptanceStatus(ctx.user.id, ctx.user.email);
        if (!status.isClient) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "No customer entitlement requires acceptance" });
        }

        const acceptance = await db.recordUserTermsAcceptance({
          userId: ctx.user.id,
          termsVersion: input.termsVersion,
          ipAddress: getRequestIp(ctx.req),
          userAgent: getRequestUserAgent(ctx.req),
          source: "login_gate",
        });
        if (!acceptance) {
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to record terms acceptance" });
        }
        return { success: true, acceptance };
      }),
    
    // Check if current user is an admin or staff member
    isAdmin: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) return { isAdmin: false, isStaff: false, staffRoles: [], admin: null };
      const admin = await db.getAdminByEmail(ctx.user.email);
      if (admin) return { isAdmin: true, isStaff: false, staffRoles: [], admin };
      // Check if staff
      const isStaff = !!(ctx.user as any).isStaff;
      if (isStaff) {
        const roles = await db.getUserRoles(ctx.user.id);
        return { isAdmin: false, isStaff: true, staffRoles: roles.map((r: any) => r.role), admin: null };
      }
      return { isAdmin: false, isStaff: false, staffRoles: [], admin: null };
    }),
    
    // User registration
    register: publicProcedure
      .input(z.object({
        email: z.string().min(3),
        password: z.string().min(8),
        name: z.string().min(2),
        phone: z.string().min(5).optional(),
        city: z.string().trim().max(100).refine(isValidCustomerCity, 'Enter a valid city / أدخل اسم مدينة صحيحاً').optional(),
        country: z.string().trim().max(100).refine(value => !!customerCountryCode(value), 'Choose a country / اختر بلداً').transform(value => customerCountryCode(value)!).optional(),
        referralCode: z.string().min(4).max(10).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const normalizedEmail = normalizeEmailAddress(input.email);
        logger.info('[AUTH] Registration attempt', { email: normalizedEmail });
        
        // Validate email format
        if (!isValidEmail(normalizedEmail)) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid email format' });
        }
        
        // Validate password strength
        if (!isValidPassword(input.password)) {
          throw new TRPCError({ 
            code: 'BAD_REQUEST', 
            message: 'Password must be at least 8 characters with 1 uppercase, 1 lowercase, and 1 number' 
          });
        }
        
        // Check if user already exists
        const existingUser = await db.getUserByEmail(normalizedEmail);
        if (existingUser) {
          throw new TRPCError({ code: 'CONFLICT', message: 'Email already registered' });
        }
        
        // Hash password
        const passwordHash = await hashPassword(input.password);
        
        // Create user
        const userId = await db.createUser({
          email: normalizedEmail,
          passwordHash,
          name: input.name,
          phone: input.phone,
          city: input.city,
          country: input.country,
        });

        if (input.referralCode) {
          try {
            const referrer = await db.getUserByReferralCode(input.referralCode);
            if (referrer) {
              await db.createReferral(referrer.id, userId);
            } else {
              logger.warn('[AUTH] Referral code not found during registration', {
                email: normalizedEmail,
                referralCode: input.referralCode,
              });
            }
          } catch (error) {
            logger.warn('[AUTH] Failed registering referral during sign-up', {
              email: normalizedEmail,
              referralCode: input.referralCode,
              error: error instanceof Error ? error.message : 'Unknown error',
            });
          }
        }
        
        // Generate JWT token
        const token = await generateToken({
          userId,
          email: normalizedEmail,
          type: 'user',
        });
        
        // Set cookie
        const cookieOptions = getSessionCookieOptions(ctx.req, 'user');
        ctx.setCookie(COOKIE_NAME, token, cookieOptions);

        // Sync entitlements from any keys already assigned to this email
        try {
          await db.syncUserEntitlementsFromKeys(userId, normalizedEmail);
        } catch (e) {
          logger.warn('[AUTH] Failed syncing entitlements after register', { email: normalizedEmail });
        }
        
        logger.info('[AUTH] User registered successfully', { userId, email: normalizedEmail });
        
        return { success: true, userId };
      }),

    /**
     * Passwordless sign-in: request a one-time code by email.
     * Always returns success to avoid email enumeration.
     */
    requestLoginCode: publicProcedure
      .input(
        z.object({
          email: z.string(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const email = normalizeEmail(input.email || "");
        if (!isValidEmail(email)) {
          return { success: true };
        }

        // Do not allow OTP for admins (admin uses dedicated password login)
        const admin = await db.getAdminByEmail(email);
        if (admin) {
          return { success: true };
        }

        const nowMs = Date.now();
        await db.deleteExpiredEmailOtps(nowMs);

        const ip = getRequestIp(ctx.req);
        const userAgent = getRequestUserAgent(ctx.req);

        const ipHash = ip ? await sha256Base64(`ip:${ip}`) : null;
        const userAgentHash = userAgent ? await sha256Base64(`ua:${userAgent}`) : null;

        // Rate limits (best-effort)
        const per30SecEmail = await db.countEmailOtpsSentSince({
          email,
          sinceMs: nowMs - 30_000,
          purpose: "login",
        });
        if (per30SecEmail > 0) {
          return { success: true };
        }

        const perHourEmail = await db.countEmailOtpsSentSince({
          email,
          sinceMs: nowMs - 60 * 60_000,
          purpose: "login",
        });
        if (perHourEmail >= 5) {
          return { success: true };
        }

        const perHourIp = ipHash
          ? await db.countEmailOtpsSentSince({
              ipHash,
              sinceMs: nowMs - 60 * 60_000,
            })
          : 0;
        if (perHourIp >= 20) {
          return { success: true };
        }

        // Option A: OTP is for login only. First-time users must register with password.
        const existingUser = await db.getUserByEmail(email);
        if (!existingUser) {
          return { success: true };
        }

        // Keep the public response neutral while preventing blocked accounts
        // from receiving a usable login credential.
        if (existingUser.loginBlockedAt) {
          return { success: true };
        }

        // Users can disable OTP login from profile.
        if (existingUser.loginSecurityMode === "password_only" || existingUser.loginSecurityMode === "password_plus_otp") {
          return { success: true };
        }

        const code = generateNumericCode(6);
        const salt = generateSaltBase64(16);
        const codeHash = await sha256Base64(`${salt}:${code}`);
        const expiresMinutes = 10;
        const expiresAtMs = nowMs + expiresMinutes * 60_000;

        await db.createEmailOtp({
          email,
          purpose: "login",
          codeHash,
          salt,
          sentAtMs: nowMs,
          expiresAtMs,
          ipHash,
          userAgentHash,
        });

        try {
          await sendLoginCodeEmail({ to: email, code, expiresMinutes });
        } catch (e) {
          logger.error("[AUTH] Failed sending login code", {
            email,
            error: e instanceof Error ? e.message : "Unknown error",
          });
          // Don't leak delivery failures to the client.
        }

        return { success: true };
      }),

    /**
     * Passwordless sign-in: verify a one-time code and create a user session.
     */
    verifyLoginCode: publicProcedure
      .input(
        z.object({
          email: z.string(),
          code: z.string(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const email = normalizeEmail(input.email || "");
        const code = (input.code || "").trim();

        if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid code" });
        }

        const admin = await db.getAdminByEmail(email);
        if (admin) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Please sign in through the admin login page.",
          });
        }

        const nowMs = Date.now();
        await db.deleteExpiredEmailOtps(nowMs);

        const existingUser = await db.getUserByEmail(email);
        const otpPurpose = existingUser?.loginSecurityMode === "password_plus_otp" ? "login_stepup" : "login";
        const otp = await db.getLatestEmailOtp(email, otpPurpose);

        if (!otp || Number(otp.expiresAtMs) < nowMs) {
          if (existingUser?.loginSecurityMode === "password_plus_otp") {
            throw new TRPCError({ code: "UNAUTHORIZED", message: "Please sign in with your password first." });
          }
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid code" });
        }

        const computedHash = await sha256Base64(`${otp.salt}:${code}`);
        if (computedHash !== otp.codeHash) {
          const attempts = await db.incrementEmailOtpAttempts(otp.id);
          if (attempts >= 10) {
            await db.deleteEmailOtpsForEmail(email, otpPurpose);
          }
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid code" });
        }

        await db.deleteEmailOtpsForEmail(email, otpPurpose);

        const user = await db.getUserByEmail(email);

        if (!user) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "No account found for this email. Please register first.",
          });
        }

        if (user.loginBlockedAt) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Account access is restricted. Please contact support.",
          });
        }

        if (user.loginSecurityMode === "password_only") {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "OTP login is disabled for your account. Please use your password.",
          });
        }

        await db.updateUserLastSignIn(user.id);
        await db.setUserEmailVerified(user.id);

        // Daily login points
        try { await db.autoAwardPoints(user.id, 'daily_login'); } catch {}

        const staffSessionId = user.isStaff ? crypto.randomUUID() : undefined;
        const token = await generateToken({
          userId: user.id,
          email,
          type: "user",
          sessionId: staffSessionId,
        });

        const cookieOptions = getSessionCookieOptions(ctx.req, 'user');
        ctx.setCookie(COOKIE_NAME, token, cookieOptions);
        await db.touchUserActivity(user.id);

        try {
          await db.syncUserEntitlementsFromKeys(user.id, email);
        } catch (e) {
          logger.warn("[AUTH] Failed syncing entitlements after OTP login", { userId: user.id, email });
        }

        // Return staff info for frontend redirect
        let staffRoles: string[] = [];
        if (user.isStaff) {
          const ip = getRequestIp(ctx.req);
          const userAgent = getRequestUserAgent(ctx.req);
          await db.startStaffSession({
            staffUserId: user.id,
            sessionKey: staffSessionId!,
            ipAddress: ip,
            userAgent,
          });
          await db.logStaffAction({
            staffUserId: user.id,
            actionType: 'auth.login',
            resourceType: 'session',
            details: {
              operationType: 'mutation',
              path: 'auth.verifyLoginCode',
              authMethod: otpPurpose === 'login_stepup' ? 'password_plus_otp' : 'otp',
            },
            ipAddress: ip,
          });
          const roles = await db.getUserRoles(user.id);
          staffRoles = roles.map(r => r.role);
        }

        return { success: true, isStaff: !!user.isStaff, staffRoles };
      }),
    
    // User login
    login: publicProcedure
      .input(z.object({
        email: z.string().email(),
        password: z.string(),
      }))
      .mutation(async ({ input, ctx }) => {
        logger.info('[AUTH] Login attempt', { email: input.email });
        
        // Find user
        const user = await db.getUserByEmail(input.email);
        if (!user) {
          throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Invalid email or password' });
        }
        
        // Verify password
        const isValid = await verifyPassword(input.password, user.passwordHash);
        if (!isValid) {
          throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Invalid email or password' });
        }

        if (user.loginBlockedAt) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'Account access is restricted. Please contact support.',
          });
        }
        
        // If user enforces password + OTP, send a step-up OTP and require verification.
        if (user.loginSecurityMode === "password_plus_otp") {
          const nowMs = Date.now();
          await db.deleteExpiredEmailOtps(nowMs);

          const code = generateNumericCode(6);
          const salt = generateSaltBase64(16);
          const codeHash = await sha256Base64(`${salt}:${code}`);
          const expiresMinutes = 10;
          const expiresAtMs = nowMs + expiresMinutes * 60_000;

          await db.createEmailOtp({
            email: user.email,
            purpose: "login_stepup",
            codeHash,
            salt,
            sentAtMs: nowMs,
            expiresAtMs,
          });

          try {
            await sendLoginCodeEmail({ to: user.email, code, expiresMinutes });
          } catch (e) {
            logger.error("[AUTH] Failed sending step-up login code", {
              email: user.email,
              error: e instanceof Error ? e.message : "Unknown error",
            });
          }

          return {
            success: true,
            requiresOtp: true,
            message: "We sent a verification code to your email. Enter it to complete sign in.",
          };
        }

        // Update last signed in
        await db.updateUserLastSignIn(user.id);

        // Daily login points
        try { await db.autoAwardPoints(user.id, 'daily_login'); } catch {}

        // Generate JWT token
        const staffSessionId = user.isStaff ? crypto.randomUUID() : undefined;
        const token = await generateToken({
          userId: user.id,
          email: user.email,
          type: 'user',
          sessionId: staffSessionId,
        });

        // Set cookie
        const cookieOptions = getSessionCookieOptions(ctx.req, 'user');
        ctx.setCookie(COOKIE_NAME, token, cookieOptions);
        await db.touchUserActivity(user.id);

        if (user.isStaff) {
          const ip = getRequestIp(ctx.req);
          const userAgent = getRequestUserAgent(ctx.req);
          await db.startStaffSession({
            staffUserId: user.id,
            sessionKey: staffSessionId!,
            ipAddress: ip,
            userAgent,
          });
          await db.logStaffAction({
            staffUserId: user.id,
            actionType: 'auth.login',
            resourceType: 'session',
            details: {
              operationType: 'mutation',
              path: 'auth.login',
              authMethod: 'password',
            },
            ipAddress: ip,
          });
        }

        // Sync entitlements from any keys already assigned to this email
        try {
          await db.syncUserEntitlementsFromKeys(user.id, input.email);
        } catch (e) {
          logger.warn('[AUTH] Failed syncing entitlements after login', { email: input.email, userId: user.id });
        }
        
        logger.info('[AUTH] User logged in successfully', { userId: user.id, email: user.email });
        
        return { success: true, requiresOtp: false, user: { id: user.id, email: user.email, name: user.name } };
      }),
    
    // Admin login (separate from user login)
    adminLogin: publicProcedure
      .input(z.object({
        email: z.string().email(),
        password: z.string(),
      }))
      .mutation(async ({ input, ctx }) => {
        logger.info('🔐 [ADMIN LOGIN] Login attempt started', { 
          email: input.email,
          timestamp: new Date().toISOString(),
        });
        
        // Find admin
        logger.info('🔍 [ADMIN LOGIN] Looking up admin by email', { email: input.email });
        const admin = await db.getAdminByEmail(input.email);
        
        if (!admin) {
          logger.error('❌ [ADMIN LOGIN] Admin not found', { email: input.email });
          throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Invalid email or password' });
        }
        
        logger.info('✅ [ADMIN LOGIN] Admin found in database', { 
          adminId: admin.id,
          email: admin.email,
          name: admin.name,
        });
        
        // Verify password
        logger.info('🔍 [ADMIN LOGIN] Verifying password');
        const isValid = await verifyPassword(input.password, admin.passwordHash);
        
        if (!isValid) {
          logger.error('❌ [ADMIN LOGIN] Password verification failed', { 
            email: input.email,
            adminId: admin.id,
          });
          throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Invalid email or password' });
        }
        
        logger.info('✅ [ADMIN LOGIN] Password verified successfully');
        
        // Update last signed in
        logger.info('🔍 [ADMIN LOGIN] Updating last sign-in timestamp');
        await db.updateAdminLastSignIn(admin.id);
        logger.info('✅ [ADMIN LOGIN] Last sign-in updated');
        
        // Generate JWT token
        logger.info('🔍 [ADMIN LOGIN] Generating JWT token', {
          userId: admin.id,
          email: admin.email,
          type: 'admin',
        });
        const token = await generateToken({
          userId: admin.id,
          email: admin.email,
          type: 'admin',
          adminPasswordChangedAt: admin.passwordChangedAt ?? null,
        });
        logger.info('✅ [ADMIN LOGIN] JWT token generated', {
          tokenLength: token.length,
          tokenPreview: token.substring(0, 20) + '...',
        });
        
        // Set cookie
        logger.info('🔍 [ADMIN LOGIN] Setting cookie', {
          cookieName: COOKIE_NAME,
        });
        const cookieOptions = getSessionCookieOptions(ctx.req, 'admin');
        logger.info('🔍 [ADMIN LOGIN] Cookie options', {
          ...cookieOptions,
          domain: cookieOptions.domain || 'not set',
        });
        
        ctx.setCookie(COOKIE_NAME, token, cookieOptions);
        logger.info('✅ [ADMIN LOGIN] Cookie set successfully');
        
        logger.info('🎉 [ADMIN LOGIN] Admin logged in successfully', { 
          adminId: admin.id, 
          email: admin.email,
          timestamp: new Date().toISOString(),
        });
        
        return { success: true, admin: { id: admin.id, email: admin.email, name: admin.name } };
      }),

    changeAdminPassword: adminProcedure
      .input(z.object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(8),
      }))
      .mutation(async ({ ctx, input }) => {
        const admin = ctx.admin;
        const currentIsValid = await verifyPassword(input.currentPassword, admin.passwordHash);
        if (!currentIsValid) {
          throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Current password is incorrect' });
        }

        if (!isValidPassword(input.newPassword)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Password must be at least 8 characters with 1 uppercase, 1 lowercase, and 1 number',
          });
        }

        const passwordHash = await hashPassword(input.newPassword);
        const result = await db.updateAdminPassword(admin.id, passwordHash);
        await db.logAdminAction(admin.id, admin.id, 'change_admin_password', {
          passwordChangedAt: result.passwordChangedAt,
          sessionsInvalidated: true,
        });

        const cookieOptions = getSessionCookieOptions(ctx.req, 'admin');
        ctx.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });

        logger.info('[AUTH] Admin password changed and sessions invalidated', {
          adminId: admin.id,
          email: admin.email,
        });

        return { success: true, passwordChangedAt: result.passwordChangedAt };
      }),

    // Change password (authenticated users only)
    changePassword: protectedProcedure
      .input(z.object({
        currentPassword: z.string(),
        newPassword: z.string().min(8),
      }))
      .mutation(async ({ input, ctx }) => {
        logger.info('[AUTH] Change password attempt', { userId: ctx.user?.id });
        
        if (!ctx.user) {
          throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not authenticated' });
        }

        // Get user
        const user = await db.getUserById(ctx.user.id);
        if (!user) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
        }

        // Verify current password
        const isValid = await verifyPassword(input.currentPassword, user.passwordHash);
        if (!isValid) {
          throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Current password is incorrect' });
        }

        // Hash new password
        const hashedPassword = await hashPassword(input.newPassword);

        // Update user password
        await db.updateUserPassword(ctx.user.id, hashedPassword);
        
        logger.info('[AUTH] Password changed successfully', { userId: ctx.user.id });
        
        return { success: true };
      }),

    // Recovery must be reachable before sign-in as well as from the profile.
    requestPasswordResetCode: publicProcedure
      .input(z.object({ email: z.string() }))
      .mutation(async ({ input, ctx }) => {
        const email = normalizeEmail(input.email || "");
        if (!isValidEmail(email) || await db.getAdminByEmail(email)) return { success: true };
        const user = await db.getUserByEmail(email);
        if (!user || user.loginBlockedAt || (ctx.user && user.id !== ctx.user.id)) {
          return { success: true };
        }

        const nowMs = Date.now();
        await db.deleteExpiredEmailOtps(nowMs);

        const ip = getRequestIp(ctx.req);
        const ipHash = ip ? await sha256Base64(`ip:${ip}`) : null;
        const userAgent = getReqHeader(ctx.req, "user-agent") || "";
        const userAgentHash = userAgent ? await sha256Base64(`ua:${userAgent}`) : null;

        // Rate limits
        const per30Sec = await db.countEmailOtpsSentSince({ email, sinceMs: nowMs - 30_000, purpose: "password_reset" });
        if (per30Sec > 0) return { success: true };
        const perHour = await db.countEmailOtpsSentSince({ email, sinceMs: nowMs - 60 * 60_000, purpose: "password_reset" });
        if (perHour >= 5) return { success: true };
        if (ipHash && await db.countEmailOtpsSentSince({ ipHash, sinceMs: nowMs - 60 * 60_000 }) >= 20) return { success: true };

        const code = generateNumericCode(6);
        const salt = generateSaltBase64(16);
        const codeHash = await sha256Base64(`${salt}:${code}`);
        const expiresMinutes = 10;

        await db.createEmailOtp({
          email,
          purpose: "password_reset",
          codeHash,
          salt,
          sentAtMs: nowMs,
          expiresAtMs: nowMs + expiresMinutes * 60_000,
          ipHash,
          userAgentHash,
        });

        try {
          await sendLoginCodeEmail({ to: email, code, expiresMinutes });
        } catch (e) {
          logger.error("[AUTH] Failed sending password reset code", { email, error: e instanceof Error ? e.message : "Unknown" });
        }

        return { success: true };
      }),

    resetPasswordWithOtp: publicProcedure
      .input(z.object({
        email: z.string(),
        code: z.string().regex(/^\d{6}$/),
        newPassword: z.string().min(8),
      }))
      .mutation(async ({ input, ctx }) => {
        const email = normalizeEmail(input.email);
        const code = input.code.trim();

        const user = await db.getUserByEmail(email);
        if (!user || user.loginBlockedAt || (ctx.user && user.id !== ctx.user.id) || await db.getAdminByEmail(email)) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid request' });
        }

        const otp = await db.getLatestEmailOtp(email, "password_reset");
        if (!otp || otp.expiresAtMs <= Date.now() || otp.attempts >= 10) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Code expired. Please request a new one.' });
        }

        const computedHash = await sha256Base64(`${otp.salt}:${code}`);
        if (computedHash !== otp.codeHash) {
          const attempts = await db.incrementEmailOtpAttempts(otp.id);
          if (attempts >= 10) {
            await db.deleteEmailOtpsForEmail(email, "password_reset");
          }
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid code' });
        }

        // Valid OTP — update password
        if (!isValidPassword(input.newPassword)) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Password must be at least 8 characters with uppercase, lowercase, and a number' });
        }
        const hashed = await hashPassword(input.newPassword);
        const completed = await db.completePasswordRecovery({ userId: user.id, email, purpose: "password_reset", codeHash: computedHash, passwordHash: hashed });
        if (!completed) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Code expired or already used. Please request a new one.' });

        logger.info('[AUTH] Password reset via OTP', { userId: user.id });
        return { success: true };
      }),

    createSupportPasswordReset: adminProcedure
      .input(z.object({ userId: z.number().int().positive(), identityVerified: z.literal(true) }))
      .mutation(async ({ input, ctx }) => {
        const user = await db.getUserById(input.userId);
        if (!user || user.isStaff || user.loginBlockedAt || await db.getAdminByEmail(user.email)) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Recovery links are available only for active customer accounts.' });
        }
        const token = generateSaltBase64(32).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        const expiresAtMs = Date.now() + 30 * 60_000;
        await db.logAdminAction(ctx.admin.id, user.id, 'issue_password_recovery', { identityVerified: true, expiresAtMs });
        await db.deleteEmailOtpsForEmail(user.email, "support_reset");
        await db.createEmailOtp({ email: user.email, purpose: "support_reset", codeHash: await sha256Base64(token), salt: "", sentAtMs: Date.now(), expiresAtMs });
        return { email: user.email, token, expiresAtMs };
      }),

    resetPasswordWithSupportToken: publicProcedure
      .input(z.object({ email: z.string().email(), token: z.string().regex(/^[A-Za-z0-9_-]{43}$/), newPassword: z.string().min(8).max(128) }))
      .mutation(async ({ input }) => {
        const email = normalizeEmail(input.email);
        const user = await db.getUserByEmail(email);
        const invalid = () => new TRPCError({ code: 'BAD_REQUEST', message: 'This recovery link is invalid, expired, or already used. Please contact support.' });
        if (!user || user.isStaff || user.loginBlockedAt || await db.getAdminByEmail(email)) throw invalid();
        if (!isValidPassword(input.newPassword)) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Password must be at least 8 characters with uppercase, lowercase, and a number' });
        const codeHash = await sha256Base64(input.token);
        const credential = await db.getLatestEmailOtp(email, "support_reset");
        if (!credential || credential.codeHash !== codeHash || credential.expiresAtMs <= Date.now()) throw invalid();
        const completed = await db.completePasswordRecovery({ userId: user.id, email, purpose: "support_reset", codeHash, passwordHash: await hashPassword(input.newPassword) });
        if (!completed) throw invalid();
        logger.info('[AUTH] Password reset via support recovery', { userId: user.id });
        return { success: true };
      }),
    
    logout: publicProcedure.mutation(async ({ ctx }) => {
      if (ctx.user && ctx.user.id > 0 && ctx.user.isStaff) {
        const logoutAt = new Date();
        const ip = getRequestIp(ctx.req);
        try {
          await db.endActiveStaffSessions(ctx.user.id, logoutAt, "logout", ctx.sessionId);
          await db.logStaffAction({
            staffUserId: ctx.user.id,
            actionType: 'auth.logout',
            resourceType: 'session',
            details: {
              operationType: 'mutation',
              path: 'auth.logout',
            },
            ipAddress: ip,
            createdAt: logoutAt,
          });
        } catch (error) {
          logger.warn('[STAFF MONITORING] Failed to close staff session on logout', {
            userId: ctx.user.id,
            error: error instanceof Error ? error.message : 'Unknown error',
          });
        }
      }

      if (ctx.user && ctx.user.id > 0) {
        try {
          await db.clearUserInteraction(ctx.user.id);
        } catch (error) {
          logger.warn('[AUTH] Failed to clear user interaction on logout', {
            userId: ctx.user.id,
            error: error instanceof Error ? error.message : 'Unknown error',
          });
        }
      }

      // Clear with both role maxAge values – the important thing is maxAge: -1 which deletes the cookie
      const cookieOptions = getSessionCookieOptions(ctx.req, 'user');
      ctx.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),

    interaction: protectedProcedure.mutation(async ({ ctx }) => {
      if (!ctx.user.isStaff) {
        await db.touchUserInteraction(ctx.user.id);
        return { active: true as const };
      }
      if (!ctx.sessionId) {
        logger.warn("[STAFF SESSION] Heartbeat rejected", {
          staffUserId: ctx.user.id,
          reason: "missing_session_key",
        });
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Staff session is missing." });
      }
      const result = await db.touchStaffSessionInteraction(ctx.user.id, ctx.sessionId);
      if (!result.active) {
        logger.warn("[STAFF SESSION] Heartbeat rejected", {
          staffUserId: ctx.user.id,
          reason: "inactive_session",
        });
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Staff session expired." });
      }
      logger.info("[STAFF SESSION] Heartbeat accepted", {
        staffUserId: ctx.user.id,
        lastInteractionAt: result.lastInteractionAt.toISOString(),
        idleExpiresAt: result.idleExpiresAt.toISOString(),
        idleTimeoutMinutes: result.idleTimeoutMs / 60_000,
      });
      return result;
    }),
  }),

  // Dashboard statistics (admin only)
  dashboard: router({
    stats: adminProcedure.query(async () => {
      return await db.getDashboardStats();
    }),
    
    recentEnrollments: adminProcedure.query(async () => {
      return await db.getAllEnrollmentsWithDetails(5);
    }),
  }),

  // User management
  users: router({
    // Admin: List all users
    list: adminProcedure.query(async () => {
      return await db.getAllUsers();
    }),

    // Admin: Get user by ID
    getById: adminProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        const user = await db.getUserById(input.id);
        if (!user) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
        }
        return user;
      }),

    // User: Update own profile
    updateProfile: protectedProcedure
      .input(z.object({
        name: z.string().min(2).optional(),
        phone: z.string().optional(),
        city: z.string().trim().max(100).refine(isValidCustomerCity, 'Enter a valid city / أدخل اسم مدينة صحيحاً').optional(),
        country: z.string().trim().max(100).refine(value => !!customerCountryCode(value), 'Choose a country / اختر بلداً').transform(value => customerCountryCode(value)!).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        if (!ctx.user) {
          throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not authenticated' });
        }

        logger.info('[USER] Updating profile', { userId: ctx.user.id });

        await db.updateUser(ctx.user.id, {
          name: input.name,
          phone: input.phone,
          ...(input.city !== undefined ? { city: input.city } : {}),
          ...(input.country !== undefined ? { country: input.country } : {}),
        });

        logger.info('[USER] Profile updated successfully', { userId: ctx.user.id });
        
        return { success: true };
      }),

    // User: Update notification preferences
    updateNotificationPrefs: protectedProcedure
      .input(z.object({
        live_expert_replies: z.boolean().optional(),
        support_replies: z.boolean().optional(),
        recommendations: z.boolean().optional(),
        course_updates: z.boolean().optional(),
        admin_announcements: z.boolean().optional(),
        language: z.enum(["ar", "en"]).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        if (!ctx.user) {
          throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not authenticated' });
        }
        const current = JSON.parse((ctx.user as any).notificationPrefs || '{}');
        const updated = { ...current, ...input };
        await db.updateUser(ctx.user.id, { notificationPrefs: JSON.stringify(updated) });
        return { success: true, prefs: updated };
      }),

    touchInteraction: protectedProcedure.mutation(async ({ ctx }) => {
      if (!ctx.user) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not authenticated' });
      }
      await db.touchUserInteraction(ctx.user.id);
      return { success: true };
    }),

    // User: Update login security mode
    updateLoginSecurity: protectedProcedure
      .input(z.object({
        loginSecurityMode: z.enum(["password_or_otp", "password_only", "password_plus_otp"]),
      }))
      .mutation(async ({ input, ctx }) => {
        if (!ctx.user) {
          throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not authenticated' });
        }

        await db.updateUser(ctx.user.id, {
          loginSecurityMode: input.loginSecurityMode,
        });

        logger.info('[USER] Login security mode updated', {
          userId: ctx.user.id,
          loginSecurityMode: input.loginSecurityMode,
        });

        return { success: true };
      }),

    // User: Get own enrollments
    getUserEnrollments: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not authenticated' });
      }

      logger.info('[USER] Getting enrollments', { userId: ctx.user.id });
      
      const enrollments = await db.getEnrollmentsByUserId(ctx.user.id);
      
      return enrollments.map((enrollment: any) => ({
        id: enrollment.id,
        userId: enrollment.userId,
        courseId: enrollment.courseId,
        courseName: enrollment.courseName || 'Unknown Course',
        progressPercentage: enrollment.progressPercentage,
        completedEpisodes: enrollment.completedEpisodes,
        totalEpisodes: enrollment.totalEpisodes || 0,
        enrolledAt: enrollment.enrolledAt,
        completedAt: enrollment.completedAt,
      }));
    }),

    // User: Get own statistics
    getUserStats: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) {
        throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not authenticated' });
      }

      logger.info('[USER] Getting statistics', { userId: ctx.user.id });
      
      const stats = await db.getUserStatistics(ctx.user.id);
      
      return stats;
    }),

    // User: Sync entitlements from any assigned keys (courses + LexAI)
    syncEntitlements: protectedProcedure.mutation(async ({ ctx }) => {
      if (!ctx.user?.email) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'User email is required' });
      }

      // Disabled as an automatic dashboard command.
      // Login/register already perform entitlement sync, and mount-driven re-entry here caused repeated expiry mutations.
      return { success: true, skipped: true };
    }),
  }),

  // Course management
  courses: router({
    // Public: Get all published courses
    list: publicProcedure.query(async () => {
      return await db.getPublishedCourses();
    }),

    // Public: Get free courses (price = 0)
    free: publicProcedure.query(async () => {
      return await db.getFreeCourses();
    }),

    // Admin: Get all courses (including unpublished)
    listAll: adminProcedure.query(async () => {
      return await db.getAllCourses();
    }),

    // Alias for getAllCourses (used by AdminKeys page)
    getAllCourses: adminProcedure.query(async () => {
      return await db.getAllCourses();
    }),

    // Public: Get course by ID
    getById: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        const course = await db.getCourseById(input.id);
        if (!course) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Course not found' });
        }
        return course;
      }),

    // Admin: Create course
    create: adminProcedure
      .input(z.object({
        titleEn: z.string().min(1),
        titleAr: z.string().min(1),
        descriptionEn: z.string().min(1),
        descriptionAr: z.string().min(1),
        thumbnailUrl: z.string().optional(),
        price: z.number().default(0),
        currency: z.string().default("USD"),
        isPublished: z.boolean().default(false),
        level: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
        duration: z.number().optional(),
        stageNumber: z.number().default(0),
        introVideoUrl: z.string().optional(),
        hasPdf: z.boolean().default(false),
        hasIntroVideo: z.boolean().default(false),
        pdfUrl: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        logger.procedure('courses.create', { title: input.titleEn }, ctx.admin?.id);
        const courseId = await db.createCourse(input);
        logger.info('Course created successfully', { courseId });
        return { id: courseId };
      }),

    // Admin: Update course
    update: adminProcedure
      .input(z.object({
        id: z.number(),
        titleEn: z.string().min(1).optional(),
        titleAr: z.string().min(1).optional(),
        descriptionEn: z.string().min(1).optional(),
        descriptionAr: z.string().min(1).optional(),
        thumbnailUrl: z.string().optional(),
        price: z.number().optional(),
        currency: z.string().optional(),
        isPublished: z.boolean().optional(),
        level: z.enum(["beginner", "intermediate", "advanced"]).optional(),
        duration: z.number().optional(),
        stageNumber: z.number().optional(),
        introVideoUrl: z.string().optional(),
        hasPdf: z.boolean().optional(),
        hasIntroVideo: z.boolean().optional(),
        pdfUrl: z.string().optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        logger.procedure('courses.update', { id: input.id }, ctx.admin?.id);
        const { id, ...updates } = input;
        await db.updateCourse(id, updates);
        logger.info('Course updated successfully', { id });
        return { success: true };
      }),

    // Admin: Delete course
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        logger.procedure('courses.delete', input, ctx.admin?.id);
        await db.deleteCourse(input.id);
        logger.info('Course deleted successfully', input);
        return { success: true };
      }),
  }),

  // Episode management
  episodes: router({
    // Public: Get episodes for a course
    listByCourse: publicProcedure
      .input(z.object({ courseId: z.number() }))
      .query(async ({ input }) => {
        return await db.getEpisodesByCourseId(input.courseId);
      }),

    // Admin: Get episode by ID
    getById: adminProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        const episode = await db.getEpisodeById(input.id);
        if (!episode) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Episode not found' });
        }
        return episode;
      }),

    // Admin: Create episode
    create: adminProcedure
      .input(z.object({
        courseId: z.number(),
        titleEn: z.string().min(1),
        titleAr: z.string().min(1),
        descriptionEn: z.string().optional(),
        descriptionAr: z.string().optional(),
        videoUrl: z.string().optional(),
        duration: z.number().optional(),
        order: z.number(),
        isFree: z.boolean().default(false),
      }))
      .mutation(async ({ input }) => {
        const episodeId = await db.createEpisode(input);
        return { id: episodeId };
      }),

    // Admin: Update episode
    update: adminProcedure
      .input(z.object({
        id: z.number(),
        titleEn: z.string().min(1).optional(),
        titleAr: z.string().min(1).optional(),
        descriptionEn: z.string().optional(),
        descriptionAr: z.string().optional(),
        videoUrl: z.string().optional(),
        duration: z.number().optional(),
        order: z.number().optional(),
        isFree: z.boolean().optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...updates } = input;
        await db.updateEpisode(id, updates);
        return { success: true };
      }),

    // Admin: Delete episode
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        // Archive the video in R2 before deleting the DB record
        const episode = await db.getEpisodeById(input.id);
        if (episode?.videoUrl) {
          try {
            const env = getWorkerEnv();
            if (env?.VIDEOS_BUCKET) {
              const url = new URL(episode.videoUrl);
              const r2Key = decodeURIComponent(url.pathname.replace(/^\//, ''));
              await storageArchiveR2(env.VIDEOS_BUCKET, r2Key);
            }
          } catch {
            // Log but don't block deletion if archive fails
            console.error(`Failed to archive video for episode ${input.id}`);
          }
        }
        await db.deleteEpisode(input.id);
        return { success: true };
      }),
  }),

  // Enrollment management
  enrollments: router({
    // Admin: Get all enrollments
    listAll: adminProcedure.query(async () => {
      return await db.getAllEnrollmentsWithDetails();
    }),

    // User: Get my enrollments
    myEnrollments: protectedProcedure.query(async ({ ctx }) => {
      logger.procedure('enrollments.myEnrollments', undefined, ctx.user.id);
      return await db.getEnrollmentsByUserId(ctx.user.id);
    }),

    // User: Enroll in a course
    enroll: protectedProcedure
      .input(z.object({
        courseId: z.number(),
        paymentAmount: z.number().optional(),
        paymentCurrency: z.string().default("USD"),
      }))
      .mutation(async ({ ctx, input }) => {
        logger.procedure('enrollments.enroll', input, ctx.user.id);
        const course = await db.getCourseById(input.courseId);
        if (!course) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Course not found' });
        }

        const isPublicFreeCourse = course.isPublished && course.price === 0;
        const hasPaidEntitlement = isPublicFreeCourse
          ? false
          : await db.hasActivePackageCourseEntitlement(ctx.user.id, input.courseId);
        if (!isPublicFreeCourse && !hasPaidEntitlement) {
          logger.warn('Blocked paid course self-enrollment without entitlement', {
            userId: ctx.user.id,
            courseId: input.courseId,
          });
          throw new TRPCError({ code: 'FORBIDDEN', message: 'A valid course entitlement is required' });
        }

        // Check if already enrolled
        const existing = await db.getEnrollmentByCourseAndUser(input.courseId, ctx.user.id);
        if (existing) {
          logger.warn('User already enrolled in course', { userId: ctx.user.id, courseId: input.courseId });
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Already enrolled in this course' });
        }

        const enrollmentId = await db.createEnrollment({
          userId: ctx.user.id,
          courseId: input.courseId,
          paymentAmount: isPublicFreeCourse ? 0 : undefined,
          paymentCurrency: course.currency,
          paymentStatus: 'completed',
          isSubscriptionActive: true,
        });

        logger.info('User enrolled in course successfully', { enrollmentId, userId: ctx.user.id, courseId: input.courseId });
        return { id: enrollmentId };
      }),

    // User: Update enrollment progress
    updateProgress: protectedProcedure
      .input(z.object({
        enrollmentId: z.number(),
        progressPercentage: z.number(),
        completedEpisodes: z.number(),
      }))
      .mutation(async ({ input }) => {
        await db.updateEnrollment(input.enrollmentId, {
          progressPercentage: input.progressPercentage,
          completedEpisodes: input.completedEpisodes,
          lastAccessed: new Date().toISOString(),
        });
        return { success: true };
      }),
    // Get enrollment for a specific course
    getEnrollment: protectedProcedure
      .input(z.object({ courseId: z.number() }))
      .query(async ({ ctx, input }) => {
        const enrollment = await db.getEnrollmentByCourseAndUser(input.courseId, ctx.user.id);
        if (!enrollment) {
          return null;
        }
        return enrollment;
      }),
    // Mark episode as complete
    markEpisodeComplete: protectedProcedure
      .input(z.object({
        courseId: z.number(),
        episodeId: z.number(),
        watchedDuration: z.number().min(0).optional(),
        studentConfirmedWatch: z.boolean().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        logger.procedure('enrollments.markEpisodeComplete', input, ctx.user.id);
        const enrollment = await db.getEnrollmentByCourseAndUser(input.courseId, ctx.user.id);
        if (!enrollment) {
          logger.error('Enrollment not found for episode completion', { userId: ctx.user.id, courseId: input.courseId });
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Enrollment not found' });
        }
        const { episode, episodes } = await ensureEpisodeUnlockedForUser(
          ctx.user.id,
          input.courseId,
          input.episodeId
        );

        const existingEpisodeProgress = await db.getUserEpisodeProgress(ctx.user.id, input.episodeId);
        if (existingEpisodeProgress?.isCompleted) {
          return { success: true, alreadyCompleted: true };
        }

        // Enforce a soft watch duration. Student confirmation may repair missed playback tracking,
        // but quiz requirements below remain strict when an attemptable quiz exists.
        const requiredWatchSeconds = getEpisodeRequiredWatchSeconds(episode);
        const watchedDuration = Math.max(
          Number(existingEpisodeProgress?.watchedDuration || 0),
          Math.floor(Number(input.watchedDuration || 0))
        );
        if (watchedDuration < requiredWatchSeconds && !input.studentConfirmedWatch) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: `Watch more of this episode before marking complete (${Math.ceil(requiredWatchSeconds / 60)} min required).`,
          });
        }

        // Level quizzes are enforced only on the final episode of each course level.
        const courseQuizLevel = getCourseQuizLevelForEpisodeOrder(episode.order);
        if (courseQuizLevel && isCourseQuizLevelEnd(episode.order)) {
          const quizLevel = courseQuizLevel.level;
          const quiz = await getAttemptableQuizForLevel(quizLevel);
          if (quiz) {
            const hasClearedQuiz = await db.hasUserClearedQuizLevel(ctx.user.id, quizLevel);
            if (!hasClearedQuiz) {
              throw new TRPCError({
                code: 'FORBIDDEN',
                message: `Pass or confirm bypass for the level quiz (${quiz.passingScore}% required) before continuing.`,
              });
            }
          }
        }

        await db.createOrUpdateEpisodeProgress({
          userId: ctx.user.id,
          episodeId: input.episodeId,
          courseId: input.courseId,
          watchedDuration: Math.max(watchedDuration, requiredWatchSeconds),
          isCompleted: true,
          lastWatchedAt: new Date().toISOString(),
        });

        // Compute progress from completed per-episode records
        const totalEpisodes = episodes.length;
        const courseProgress = await db.getUserCourseProgress(ctx.user.id, input.courseId);
        const completedEpisodeIds = new Set(
          courseProgress.filter((progress) => progress.isCompleted).map((progress) => progress.episodeId)
        );
        const completedEpisodes = episodes.filter((ep) => completedEpisodeIds.has(ep.id)).length;
        const progressPercentage = Math.round((completedEpisodes / totalEpisodes) * 100);
        
        await db.updateEnrollment(enrollment.id, {
          completedEpisodes,
          progressPercentage,
          lastAccessed: new Date().toISOString(),
          completedAt: completedEpisodes >= totalEpisodes ? new Date().toISOString() : null,
        });

        // When course is 100% complete, immediately activate pending subscriptions
        // At lower percentages, just check if maxActivationDate has passed (14-day deadline)
        let subscriptionActivated = false;
        if (completedEpisodes >= totalEpisodes) {
          // Notify: course completed
          await db.createNotification({
            userId: ctx.user.id,
            type: 'success',
            titleAr: 'مبروك! أكملت الدورة بنجاح 🎉',
            titleEn: 'Congratulations! Course Completed 🎉',
            contentAr: 'أكملت جميع الحلقات. يمكنك الآن البدء بإعداد حساب الوسيط.',
            contentEn: 'You completed all episodes. You can now start your broker account setup.',
            actionUrl: '/broker-onboarding',
          }).catch(() => {});

          // Only activate subscriptions if broker onboarding is also complete
          const brokerDone = await db.isUserBrokerOnboardingComplete(ctx.user.id);
          if (brokerDone) {
            const activation = await db.activateStudentSubscriptions(ctx.user.id, false);
            subscriptionActivated = activation.activated;
          }

          // Notify admin of course completion
          await db.notifyStaffByEvent('course_completion', {
            titleEn: `Course completed: ${ctx.user.name || ctx.user.email}`,
            titleAr: `تم إكمال الكورس: ${ctx.user.name || ctx.user.email}`,
            contentEn: `Student ${ctx.user.email} completed 100% of the course.`,
            contentAr: `الطالب ${ctx.user.email} أكمل 100% من الكورس.`,
            metadata: { userId: ctx.user.id, courseId: input.courseId },
          });
        } else if (progressPercentage >= 50) {
          const activationStatus = await db.getPendingActivationStatus(ctx.user.id);
          subscriptionActivated = activationStatus.hasPending === false && !activationStatus.lexai && !activationStatus.recommendation;
        }

        logger.info('Episode marked as complete', { 
          userId: ctx.user.id, 
          episodeId: input.episodeId, 
          courseId: input.courseId,
          progress: progressPercentage,
          completed: completedEpisodes >= totalEpisodes
        });
        return { success: true, progressPercentage, reachedHalfway: progressPercentage >= 50 };
      }),

    // Admin/Support: Skip course for a user (flag-only, preserves real progress)
    skipCourse: adminOrRoleProcedure(['key_manager', 'support'])
      .input(z.object({
        userId: z.number(),
        courseId: z.number(),
      }))
      .mutation(async ({ ctx, input }) => {
        logger.procedure('enrollments.skipCourse', input, ctx.user.id);
        const result = await db.skipCourseForUser(input.userId, input.courseId);

        // Log admin action for audit trail
        await db.logAdminAction(ctx.user.id, input.userId, 'skip_course', {
          courseId: input.courseId,
          enrollmentId: result.enrollmentId,
          previousProgress: result.previousProgress,
          activated: result.activated,
        });

        logger.info('Course skipped for user by admin (flag-only)', {
          adminId: ctx.user.id,
          userId: input.userId,
          courseId: input.courseId,
          previousProgress: result.previousProgress,
          activated: result.activated,
        });
        return { success: true, ...result };
      }),

    // Admin/Support: Rollback a skip (restores pending state if not genuinely completed)
    rollbackSkip: adminOrRoleProcedure(['key_manager', 'support'])
      .input(z.object({
        userId: z.number(),
        courseId: z.number(),
      }))
      .mutation(async ({ ctx, input }) => {
        logger.procedure('enrollments.rollbackSkip', input, ctx.user.id);
        const result = await db.rollbackSkipCourse(input.userId, input.courseId);

        await db.logAdminAction(ctx.user.id, input.userId, 'rollback_skip', {
          courseId: input.courseId,
          enrollmentId: result.enrollmentId,
          restoredProgress: result.restoredProgress,
        });

        logger.info('Course skip rolled back by admin', {
          adminId: ctx.user.id,
          userId: input.userId,
          courseId: input.courseId,
          restoredProgress: result.restoredProgress,
        });
        return { success: true, ...result };
      }),

    // Admin: Get admin action history for a user
    adminActions: adminOrRoleProcedure(['key_manager', 'support'])
      .input(z.object({
        userId: z.number(),
        limit: z.number().optional().default(50),
      }))
      .query(async ({ ctx, input }) => {
        return db.getAdminActionsForUser(input.userId, input.limit);
      }),

    // Admin: Skip broker onboarding for a user (QC testing)
    skipBrokerOnboarding: adminProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        logger.procedure('enrollments.skipBrokerOnboarding', input, ctx.user.id);
        return db.skipBrokerOnboardingForUser(input.userId, ctx.user.id);
      }),

    // Admin: Rollback broker onboarding skip
    rollbackBrokerSkip: adminProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        logger.procedure('enrollments.rollbackBrokerSkip', input, ctx.user.id);
        return db.rollbackBrokerOnboardingSkip(input.userId, ctx.user.id);
      }),

    // Student timeline for troubleshooting (requires 'view_progress' or admin)
    studentTimeline: supportStaffProcedure
      .input(z.object({ userId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const isAdmin = !!(ctx.user.email && await db.getAdminByEmail(ctx.user.email));
        if (!isAdmin) {
          const canView = await db.hasAnyRole(ctx.user.id, ['view_progress']);
          if (!canView) throw new TRPCError({ code: 'FORBIDDEN', message: 'View progress permission required' });
        }
        return db.getStudentTimeline(input.userId);
      }),
  }),

  episodeQuiz: router({
    getForEpisode: protectedProcedure
      .input(z.object({
        courseId: z.number(),
        episodeId: z.number(),
      }))
      .query(async ({ ctx, input }) => {
        const episodes = await db.getEpisodesByCourseId(input.courseId);
        const sortedEpisodes = [...episodes].sort((a, b) => a.order - b.order);
        const episode = sortedEpisodes.find((ep) => ep.id === input.episodeId);

        if (!episode) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Episode not found in this course' });
        }

        const block = await getEpisodeAccessBlock(ctx.user.id, input.courseId, episode, sortedEpisodes);
        if (block) {
          return {
            required: false,
            passed: false,
            introEpisode: false,
            blocked: true,
            blockReason: block.code,
            previousEpisode: block.previousEpisode,
            previousRequirement: block.requirement,
            quiz: null,
          };
        }

        const courseQuizLevel = getCourseQuizLevelForEpisodeOrder(episode.order);
        const levelInfo = courseQuizLevel
          ? {
              level: courseQuizLevel.level,
              titleAr: courseQuizLevel.titleAr,
              titleEn: courseQuizLevel.titleEn,
              startOrder: courseQuizLevel.startOrder,
              endOrder: courseQuizLevel.endOrder,
              isLevelEnd: courseQuizLevel.endOrder === episode.order,
            }
          : null;

        if (!courseQuizLevel || !isCourseQuizLevelEnd(episode.order)) {
          return {
            required: false,
            passed: true,
            bypassed: false,
            cleared: true,
            introEpisode: episode.order <= 1,
            blocked: false,
            lockedByWatch: false,
            levelInfo,
            quiz: null,
          };
        }

        const quizLevel = courseQuizLevel.level;
        const quiz = await getAttemptableQuizForLevel(quizLevel);

        if (!quiz) {
          return {
            required: false,
            passed: true,
            bypassed: false,
            cleared: true,
            introEpisode: false,
            blocked: false,
            lockedByWatch: false,
            levelInfo,
            quiz: null,
          };
        }

        const requirement = await getEpisodeCompletionRequirementStatus(ctx.user.id, episode);
        const passed = await db.hasUserPassedQuizLevel(ctx.user.id, quizLevel);
        const bypassed = await db.hasUserBypassedQuizLevel(ctx.user.id, quizLevel);
        const cleared = passed || bypassed;

        return {
          required: true,
          passed,
          bypassed,
          cleared,
          introEpisode: false,
          blocked: false,
          lockedByWatch: !requirement.watchSatisfied,
          levelInfo,
          quiz: requirement.watchSatisfied ? quiz : null,
        };
      }),

    submitForEpisode: protectedProcedure
      .input(z.object({
        courseId: z.number(),
        episodeId: z.number(),
        answers: z.array(z.object({
          questionId: z.number(),
          optionId: z.string().min(1),
        })).min(1),
      }))
      .mutation(async ({ ctx, input }) => {
        const { episode } = await ensureEpisodeUnlockedForUser(
          ctx.user.id,
          input.courseId,
          input.episodeId
        );

        const courseQuizLevel = getCourseQuizLevelForEpisodeOrder(episode.order);
        if (!courseQuizLevel || !isCourseQuizLevelEnd(episode.order)) {
          return {
            score: 100,
            passed: true,
            correctCount: 0,
            totalQuestions: 0,
            passingScore: 50,
            detailedResults: [],
            introEpisode: episode.order <= 1,
          };
        }

        const requirement = await getEpisodeCompletionRequirementStatus(ctx.user.id, episode);
        if (!requirement.watchSatisfied) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: `Watch more of this level before taking the quiz (${Math.ceil(requirement.requiredWatchSeconds / 60)} min required).`,
          });
        }

        const quizLevel = courseQuizLevel.level;
        const quiz = await db.getQuizByLevel(quizLevel);
        if (!quiz) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Quiz is not configured for this episode.',
          });
        }

        return await db.submitEpisodeQuizAttempt(ctx.user.id, quizLevel, input.answers);
      }),

    bypassForEpisode: protectedProcedure
      .input(z.object({
        courseId: z.number(),
        episodeId: z.number(),
        confirmed: z.literal(true),
      }))
      .mutation(async ({ ctx, input }) => {
        const { episode } = await ensureEpisodeUnlockedForUser(
          ctx.user.id,
          input.courseId,
          input.episodeId
        );

        const courseQuizLevel = getCourseQuizLevelForEpisodeOrder(episode.order);
        if (!courseQuizLevel || !isCourseQuizLevelEnd(episode.order)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'This episode is not a level quiz checkpoint.',
          });
        }

        const requirement = await getEpisodeCompletionRequirementStatus(ctx.user.id, episode);
        if (!requirement.watchSatisfied) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: `Watch more of this level before bypassing the quiz (${Math.ceil(requirement.requiredWatchSeconds / 60)} min required).`,
          });
        }

        const passed = await db.hasUserPassedQuizLevel(ctx.user.id, courseQuizLevel.level);
        if (passed) {
          return { success: true, alreadyPassed: true, level: courseQuizLevel.level };
        }

        try {
          return await db.bypassQuizLevel(ctx.user.id, courseQuizLevel.level, {
            courseId: input.courseId,
            episodeId: input.episodeId,
            episodeOrder: episode.order,
          });
        } catch (error) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: error instanceof Error ? error.message : 'Could not bypass this quiz.',
          });
        }
      }),
  }),

  // =============================================
  // USER QUIZ (standalone /quiz page)
  // =============================================
  userQuiz: router({
    // Get progress for all levels (used by /quiz page)
    progress: protectedProcedure.query(async ({ ctx }) => {
      await requireActivePackage(ctx.user.id);
      return db.getUserQuizProgress(ctx.user.id);
    }),

    // Get quiz questions for a specific level
    getLevel: protectedProcedure
      .input(z.object({ level: z.number().min(1).max(20) }))
      .query(async ({ ctx, input }) => {
        await requireActivePackage(ctx.user.id);
        const canAccess = await db.canAccessQuizLevel(ctx.user.id, input.level);
        if (!canAccess) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'هذا المستوى مقفل. أكمل المستوى السابق أولاً',
          });
        }
        const quiz = await db.getQuizForLevelWithQuestions(input.level);
        if (!quiz) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Quiz not found for this level.',
          });
        }
        return quiz;
      }),

    // Submit quiz answers
    submit: protectedProcedure
      .input(z.object({
        quizId: z.number(),
        level: z.number().min(1),
        answers: z.array(z.object({
          questionId: z.number(),
          optionId: z.string().min(1),
        })).min(1),
      }))
      .mutation(async ({ ctx, input }) => {
        await requireActivePackage(ctx.user.id);
        const canAccess = await db.canAccessQuizLevel(ctx.user.id, input.level);
        if (!canAccess) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'هذا المستوى مقفل. أكمل المستوى السابق أولاً',
          });
        }
        const quiz = await db.getQuizByLevel(input.level);
        if (!quiz || quiz.id !== input.quizId) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: 'Quiz not found.',
          });
        }
        return db.submitEpisodeQuizAttempt(ctx.user.id, input.level, input.answers);
      }),

    // Get attempt history for a level
    history: protectedProcedure
      .input(z.object({ level: z.number().min(1).max(20) }))
      .query(async ({ ctx, input }) => {
        return db.getQuizHistoryForLevel(ctx.user.id, input.level);
      }),
  }),

  // Episode progress tracking (per user)
  episodeProgress: router({
    updateProgress: protectedProcedure
      .input(
        z.object({
          episodeId: z.number(),
          courseId: z.number(),
          watchedDuration: z.number().min(0),
          isCompleted: z.boolean().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await ensureEpisodeUnlockedForUser(ctx.user.id, input.courseId, input.episodeId);

        await db.createOrUpdateEpisodeProgress({
          userId: ctx.user.id,
          episodeId: input.episodeId,
          courseId: input.courseId,
          watchedDuration: Math.floor(input.watchedDuration),
          isCompleted: input.isCompleted ?? false,
          lastWatchedAt: new Date().toISOString(),
        });

        return { success: true };
      }),

    getCourse: protectedProcedure
      .input(z.object({ courseId: z.number() }))
      .query(async ({ ctx, input }) => {
        return await db.getUserCourseProgress(ctx.user.id, input.courseId);
      }),
  }),

  // File upload helper
  upload: router({
    image: protectedProcedure
      .input(z.object({
        fileName: z.string(),
        fileData: z.string(), // base64 encoded
        contentType: z.string(),
      }))
      .mutation(async ({ input }) => {
        logger.info('[Upload] Uploading image', { fileName: input.fileName });
        
        const env = getWorkerEnv();
        if (!env?.VIDEOS_BUCKET) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'R2 bucket not configured' });
        }

        try {
          // Generate unique file key
          const randomSuffix = Math.random().toString(36).substring(7);
          const fileKey = `courses/images/${Date.now()}-${randomSuffix}-${input.fileName}`;
          
          // Convert base64 to buffer
          const buffer = Buffer.from(input.fileData, 'base64');
          
          // Upload to R2
          const result = await storagePutR2(env.VIDEOS_BUCKET, fileKey, buffer, input.contentType);
          
          logger.info('[Upload] Image uploaded successfully', { url: result.url });
          return { url: result.url, key: result.key };
        } catch (error) {
          logger.error('[Upload] Image upload failed', { error });
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Failed to upload image' });
        }
      }),
    
    video: protectedProcedure
      .input(z.object({
        fileName: z.string(),
        fileData: z.string(), // base64 encoded
        contentType: z.string(),
      }))
      .mutation(async ({ input }) => {
        logger.info('[Upload] Uploading video', { fileName: input.fileName });
        
        const env = getWorkerEnv();
        if (!env?.VIDEOS_BUCKET) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'R2 bucket not configured' });
        }

        try {
          // Generate unique file key
          const randomSuffix = Math.random().toString(36).substring(7);
          const fileKey = `courses/videos/${Date.now()}-${randomSuffix}-${input.fileName}`;
          
          // Convert base64 to buffer
          const buffer = Buffer.from(input.fileData, 'base64');
          
          // Upload to R2
          const result = await storagePutR2(env.VIDEOS_BUCKET, fileKey, buffer, input.contentType);
          
          logger.info('[Upload] Video uploaded successfully', { url: result.url });
          return { url: result.url, key: result.key };
        } catch (error) {
          logger.error('[Upload] Video upload failed', { error });
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Failed to upload video' });
        }
      }),

    paymentProof: protectedProcedure
      .input(z.object({
        fileName: z.string().max(255),
        fileData: z.string().max(14_000_000),
        contentType: z.string().max(100),
      }))
      .mutation(async () => {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Legacy payment-proof uploads are disabled. Upload through the authenticated order page.',
        });
      }),
  }),

  // LexAI - AI Currency Analysis Chat
  lexai: router({
    // Get active subscription for current user
    getSubscription: userOnlyProcedure.query(async ({ ctx }) => {
      logger.info('[LexAI] Getting subscription', { userId: ctx.user.id });
      const subscription = await db.getActiveLexaiSubscription(ctx.user.id);

      if (!subscription) {
        // Check if subscription is frozen
        const frozen = await db.getFrozenLexaiSubscription(ctx.user.id);
        if (frozen) {
          return {
            kind: 'frozen' as const,
            isFrozen: true,
            frozenUntil: frozen.frozenUntil ?? null,
            frozenReason: frozen.pausedReason ?? null,
          };
        }
        return null;
      }

      if (hasTimedServiceExpired(subscription.endDate)) {
        return null;
      }

      return {
        ...subscription,
        kind: 'active' as const,
      };
    }),

    // Create new subscription
    createSubscription: userOnlyProcedure
      .input(z.object({
        paymentAmount: z.number(),
        durationMonths: z.number().default(1),
      }))
      .mutation(async ({ ctx, input }) => {
        logger.warn('[LexAI] Blocked direct subscription creation', {
          userId: ctx.user.id,
          paymentAmount: input.paymentAmount,
          durationMonths: input.durationMonths,
        });

        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Subscription creation is disabled. Please activate a registration key.",
        });
      }),

    // Get chat messages
    getMessages: userOnlyProcedure.query(async ({ ctx }) => {
      logger.info('[LexAI] Getting messages', { userId: ctx.user.id });
      const messages = await db.getLexaiMessagesByUser(ctx.user.id, 100);
      return messages;
    }),

    clearHistory: userOnlyProcedure.mutation(async ({ ctx }) => {
      logger.info('[LexAI] Clearing chat history', { userId: ctx.user.id });
      await db.deleteLexaiMessagesByUser(ctx.user.id);
      return { success: true };
    }),

    uploadImage: userOnlyProcedure
      .input(
        z.object({
          fileName: z.string().max(200),
          fileData: z.string().max(LEXAI_MAX_BASE64_LENGTH),
          contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        await ensureLexaiAccess(ctx);
        const bucket = getWorkerEnv()?.VIDEOS_BUCKET;
        if (!bucket)
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Image storage is unavailable",
          });
        try {
          const file = decodeLexaiUpload(input.fileData);
          if (file.contentType !== input.contentType)
            throw new LexaiImageError("image_type");
          const key =
            "lexai/" +
            ctx.user.id +
            "/" +
            crypto.randomUUID() +
            "." +
            file.extension;
          return await storagePutR2(bucket, key, file.bytes, file.contentType);
        } catch (error) {
          if (error instanceof LexaiImageError)
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "أرسل صورة JPEG أو PNG أو WebP صالحة لا يتجاوز حجمها 5MB. / Upload a valid JPEG, PNG or WebP image up to 5MB.",
            });
          throw error;
        }
      }),

    // Older callers may omit request/session IDs; current clients always send
    // them so reconnects reuse the same durable operation.
    analyzeM15: userOnlyProcedure
      .input(lexaiRequestInput.extend({ imageUrl: z.string().url() }))
      .mutation(({ ctx, input }) => executeLexaiRoute(ctx, "m15", input)),
    analyzeH4: userOnlyProcedure
      .input(
        lexaiRequestInput.extend({
          imageUrl: z.string().url(),
          parentRequestKey: z.string().uuid(),
        }),
      )
      .mutation(({ ctx, input }) => executeLexaiRoute(ctx, "h4", input)),
    analyzeSingle: userOnlyProcedure
      .input(
        lexaiRequestInput.extend({
          imageUrl: z.string().url(),
          timeframe: z.string().trim().max(12).optional(),
        }),
      )
      .mutation(({ ctx, input }) => executeLexaiRoute(ctx, "single", input)),
    analyzeFeedback: userOnlyProcedure
      .input(
        lexaiRequestInput.extend({
          userAnalysis: z.string().trim().min(5).max(5000),
        }),
      )
      .mutation(({ ctx, input }) => executeLexaiRoute(ctx, "feedback", input)),
    analyzeFeedbackWithImage: userOnlyProcedure
      .input(
        lexaiRequestInput.extend({
          imageUrl: z.string().url(),
          userAnalysis: z.string().trim().min(5).max(5000),
        }),
      )
      .mutation(({ ctx, input }) =>
        executeLexaiRoute(ctx, "feedback_with_image", input),
      ),
    getRequest: userOnlyProcedure
      .input(z.object({ requestKey: z.string().uuid() }))
      .query(async ({ ctx, input }) => {
        const connection = await db.getDb();
        if (!connection)
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Analysis storage is unavailable",
          });
        const row = await readLexaiRequest(
          connection.$client,
          ctx.user.id,
          input.requestKey,
        );
        if (!row) return null;
        let response: ReturnType<typeof replayLexaiRequest> | null = null;
        let state: string = row.state;
        try {
          response = replayLexaiRequest(row);
        } catch (error) {
          if (error instanceof LexaiRequestError)
            state = error.code === "pending" ? "provider_pending" : error.code;
          else throw error;
        }
        return {
          requestKey: row.request_key,
          state,
          errorCode: row.error_code,
          response,
        };
      }),

    // Get subscription stats (admin)
    getStats: adminProcedure.query(async () => {
      logger.info('[LexAI] Getting stats');
      const stats = await db.getLexaiStats();
      return stats;
    }),
  }),

  recommendations: router({
    customerPerformance: protectedProcedure
      .input(z.object({ viewerId: z.number().int(), month: z.string().refine(value => isSupportedPerformanceMonth(value),
        'Choose a valid month between January 2000 and the current UTC month.') }).strict())
      .query(async ({ ctx, input }) => {
        // Partitions the browser query cache; never selects another user's data.
        if (input.viewerId !== ctx.user.id) throw new TRPCError({ code: 'FORBIDDEN' });
        // Customer visibility must not bypass analysts' existing own-work scope.
        if (ctx.user.id > 0 && (ctx.user.isStaff || await db.hasAnyRole(ctx.user.id, ['analyst']))) {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Use your staff recommendations workspace.' });
        }
        const scope = new URL(ctx.req.url || '/', 'http://localhost').origin;
        return recommendationPerformanceCache.get(scope, input.month,
          () => db.getRecommendationCustomerPerformance(input.month));
      }),

    me: protectedProcedure.query(async ({ ctx }) => {
      const access = await db.getUserRecommendationsAccess(ctx.user.id);
      return {
        userId: ctx.user.id,
        canPublish: access.canPublish,
        hasSubscription: access.hasSubscription,
        subscription: access.subscription,
        isFrozen: access.isFrozen,
        frozenUntil: access.frozenUntil,
        frozenReason: access.frozenReason,
      };
    }),

    publishState: protectedProcedure.query(async ({ ctx }) => {
      await ensureRecommendationPublishAccess(ctx);
      return db.getRecommendationPublishState(ctx.user.id);
    }),

    activeAlerts: protectedProcedure.query(async ({ ctx }) => {
      const access = await ensureRecommendationReadAccess(ctx);
      if (!access.canPublish && !access.isAdmin) return db.listStudentRecommendationAlerts();
      return db.listActiveRecommendationAlerts(access.isAdmin ? undefined : ctx.user.id);
    }),

    feed: protectedProcedure
      .input(z.object({ limit: z.number().min(20).max(500).optional() }).optional())
      .query(async ({ ctx, input }) => {
        const access = await ensureRecommendationReadAccess(ctx);
        const analystUserId = access.canPublish && !access.isAdmin ? ctx.user.id : undefined;
        const messages = await db.getRecommendationMessagesFeed(ctx.user.id, input?.limit ?? 200, analystUserId);
        return protectRecommendationAuthors(messages, ctx.user.id, access.isAdmin);
      }),

    threadSummary: protectedProcedure.query(async ({ ctx }) => {
      const access = await ensureRecommendationPublishAccess(ctx);
      return await db.getRecommendationThreadSummary(access.isAdmin ? undefined : ctx.user.id);
    }),

    threadMessages: protectedProcedure
      .input(z.object({
        status: z.enum(['all', 'open', 'closed']).optional(),
        limit: z.number().min(1).max(500).optional(),
        offset: z.number().min(0).optional(),
        search: z.string().max(200).optional(),
        month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
      }).optional())
      .query(async ({ ctx, input }) => {
        const access = await ensureRecommendationReadAccess(ctx);
        const analystUserId = access.canPublish && !access.isAdmin ? ctx.user.id : undefined;
        const feed = await db.getRecommendationThreadMessagesFeed(ctx.user.id, { ...input, analystUserId });
        return { ...feed, messages: protectRecommendationAuthors(feed.messages, ctx.user.id, access.isAdmin) };
      }),

    openThreads: protectedProcedure.query(async ({ ctx }) => {
      const access = await ensureRecommendationReadAccess(ctx);
      const analystUserId = access.canPublish && !access.isAdmin ? ctx.user.id : undefined;
      const messages = await db.getOpenRecommendationMessagesFeed(ctx.user.id, analystUserId);
      return protectRecommendationAuthors(messages, ctx.user.id, access.isAdmin);
    }),

    muteThread: protectedProcedure
      .input(z.object({ threadRootMessageId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        await ensureRecommendationReadAccess(ctx);
        return await db.muteRecommendationThread(ctx.user.id, input.threadRootMessageId);
      }),

    unmuteThread: protectedProcedure
      .input(z.object({ threadRootMessageId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        await ensureRecommendationReadAccess(ctx);
        return await db.unmuteRecommendationThread(ctx.user.id, input.threadRootMessageId);
      }),

    notifyClients: protectedProcedure
      .input(z.object({
        note: z.string().max(200).optional(),
      }).optional())
      .mutation(async ({ ctx, input }) => {
        const access = await ensureRecommendationPublishAccess(ctx);

        // Validate the audience BEFORE persisting the alert so failed sends
        // don't leave orphan recommendationAlerts rows. Diagnostics are stored
        // on the alert for post-hoc admin investigation.
        const funnel = await db.getRecommendationDeliveryFunnel();
        const recipients = funnel.eligible;
        if (!recipients.length) {
          logger.warn('[RECOMMENDATIONS] Alert blocked: no eligible recipients', {
            analystUserId: ctx.user.id,
            diagnostics: funnel.diagnostics,
          });
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'No eligible recommendation subscribers found. Verify active subscriptions and notification preferences before sending.',
            cause: funnel.diagnostics as unknown as Error,
          });
        }

        const diagnosticsJson = JSON.stringify(funnel.diagnostics);
        const alert = await db.createRecommendationAlert({
          analystUserId: ctx.user.id,
          note: input?.note,
          deliveryDiagnosticsJson: diagnosticsJson,
        });

        const copy = buildRecommendationAlertNotificationCopy();
        const batchId = `rec_alert_${alert.id}_${Date.now()}`;
        const eventKey = `rec_alert:${alert.id}`;
        const emailRecipients = recipients.map((sub) => {
          const language = getPreferredNotificationLanguage(sub.notificationPrefs);
          const emailCopy = buildRecommendationAlertEmail({
            language,
            unlockSeconds: RECOMMENDATION_ALERT_UNLOCK_SECONDS,
          });
          return { sub, language, emailCopy };
        });

        await db.prepareRecommendationDeliveries({
          eventKey,
          eventKind: 'alert',
          refId: alert.id,
          recipients: emailRecipients.map(({ sub, language, emailCopy }) => ({
            userId: sub.userId,
            recipientEmail: sub.email,
            language,
            subject: emailCopy.subject,
            bodyText: emailCopy.text,
            bodyHtml: emailCopy.html,
            metadata: { batchId, unlockSeconds: RECOMMENDATION_ALERT_UNLOCK_SECONDS },
          })),
        });

        await db.sendBulkNotification({
          userIds: recipients.map((sub) => sub.userId),
          type: 'info',
          titleEn: copy.titleEn,
          titleAr: copy.titleAr,
          contentEn: copy.contentEn,
          contentAr: copy.contentAr,
          actionUrl: '/recommendations',
          batchId,
        });

        deferRecommendationEmailDrain(ctx, eventKey);

        const emailCount = 0;
        const emailsQueued = emailRecipients.length;

        const isAdmin = !!(ctx.user?.email && await db.getAdminByEmail(ctx.user.email));
        if (ctx.user?.isStaff && !isAdmin) {
          await writeStaffActivityLog({
            ctx: { ...ctx, admin: null },
            path: 'recommendations.notifyClients',
            type: 'mutation',
            input: {
              alertId: alert.id,
              recipientCount: recipients.length,
              emailCount,
              emailsQueued,
              diagnostics: funnel.diagnostics,
            },
          });
        }

        return {
          success: true,
          alert,
          recipientCount: recipients.length,
          emailCount,
          emailsQueued,
          diagnostics: funnel.diagnostics,
        };
      }),

    cancelAlert: protectedProcedure
      .input(z.object({ alertId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await ensureRecommendationPublishAccess(ctx);
        const isAdmin = !!(ctx.user?.email && await db.getAdminByEmail(ctx.user.email));
        await db.cancelRecommendationAlert(input.alertId, ctx.user.id, isAdmin);

        if (ctx.user?.isStaff && !isAdmin) {
          await writeStaffActivityLog({
            ctx: { ...ctx, admin: null },
            path: 'recommendations.cancelAlert',
            type: 'mutation',
            input,
          });
        }

        return { success: true };
      }),

    postMessage: protectedProcedure
      .input(
        z.object({
          type: z.enum(["recommendation", "update", "result"]),
          content: z.string().min(3).max(4000),
          symbol: z.string().max(30).optional(),
          side: z.string().max(10).optional(),
          entryPrice: z.string().max(50).optional(),
          stopLoss: z.string().max(50).optional(),
          takeProfit1: z.string().max(50).optional(),
          takeProfit2: z.string().max(50).optional(),
          takeProfit3: z.string().max(50).optional(),
          riskPercent: z.string().max(20).optional(),
          parserDiagnosticId: z.string().uuid().optional(),
          parentId: z.number().optional(),
          entryMode: z.enum(['immediate', 'pending']).default('immediate'),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const access = await ensureRecommendationPublishAccess(ctx);

        const trimmedContent = input.content.trim();
        if (trimmedContent.length < 3) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Please write a clear message first.' });
        }

        const isAdmin = !!(ctx.user?.email && await db.getAdminByEmail(ctx.user.email));
        const publishState = await db.getRecommendationPublishState(ctx.user.id);

        if (input.type === 'recommendation' && !publishState.activeAlert) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'Notify clients first, then wait one minute before sending in the recommendations channel.',
          });
        }
        if (input.type === 'recommendation' && !publishState.canPostMessages) {
          if (publishState.secondsUntilUnlock > 0) {
            throw new TRPCError({
              code: 'FORBIDDEN',
              message: `Wait ${publishState.secondsUntilUnlock} more seconds before sending the next channel message.`,
            });
          }
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'The chat paused after 15 minutes of analyst silence. Notify clients again before sending a new message.',
          });
        }

        let messageId: number;
        let parentMessage: Awaited<ReturnType<typeof db.getRecommendationMessageById>> | null = null;
        let rootMessageForDelivery: {
          entryMode?: string | null;
          content: string;
          symbol?: string | null;
          side?: string | null;
          entryPrice?: string | null;
          stopLoss?: string | null;
          takeProfit1?: string | null;
          takeProfit2?: string | null;
          takeProfit3?: string | null;
          riskPercent?: string | null;
        } | null = null;
        let notificationSymbol: string | null | undefined;
        const shouldNotifyRecipients = input.type === 'recommendation' || publishState.canPostMessages;
        const linkedAlertId = publishState.canPostMessages ? publishState.activeAlert?.id ?? null : null;

        // Compute the recipient funnel only for messages that should fan out.
        // Silent follow-ups on older open recommendations must not require an
        // active alert and must not notify clients.
        const funnel = shouldNotifyRecipients
          ? await db.getRecommendationDeliveryFunnel()
          : { eligible: [], diagnostics: null };
        const funnelEligible = funnel.eligible;

        if (input.type === 'recommendation') {
          if (input.parentId) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Top-level recommendations cannot be posted inside another thread.' });
          }

          const normalizedSymbol = input.symbol?.trim().toUpperCase();
          if (!normalizedSymbol) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Choose the symbol first.' });
          }
          const levelsError = validateRecommendationLevels(input);
          if (levelsError) throw new TRPCError({ code: 'BAD_REQUEST', message: levelsError });

          if (!funnelEligible.length) {
            logger.warn('[RECOMMENDATIONS] Recommendation blocked: no eligible recipients', {
              analystUserId: ctx.user.id,
              diagnostics: funnel.diagnostics,
            });
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'No eligible recommendation subscribers found. Verify active subscriptions and notification preferences before sending.',
            });
          }

          if (access.hasDuplicateGuard) {
            const similar = await db.findSimilarOpenRecommendationForAnalyst({
              analystUserId: ctx.user.id,
              symbol: normalizedSymbol,
              content: trimmedContent,
            });
            if (similar) {
              throw new TRPCError({
                code: 'CONFLICT',
                message: 'A similar recommendation already exists for this client.',
              });
            }
          }

          rootMessageForDelivery = {
            entryMode: input.entryMode,
            content: trimmedContent,
            symbol: normalizedSymbol,
            side: input.side?.trim() || undefined,
            entryPrice: input.entryPrice?.trim() || undefined,
            stopLoss: input.stopLoss?.trim() || undefined,
            takeProfit1: input.takeProfit1?.trim() || undefined,
            takeProfit2: input.takeProfit2?.trim() || undefined,
            takeProfit3: input.takeProfit3?.trim() || undefined,
            riskPercent: input.riskPercent?.trim() || undefined,
          };
          notificationSymbol = normalizedSymbol;

          messageId = await db.createRecommendationMessage({
            userId: ctx.user.id,
            type: input.type,
            content: trimmedContent,
            symbol: normalizedSymbol,
            side: input.side,
            entryPrice: input.entryPrice,
            stopLoss: input.stopLoss,
            takeProfit1: input.takeProfit1,
            takeProfit2: input.takeProfit2,
            takeProfit3: input.takeProfit3,
            riskPercent: input.riskPercent,
            parentId: null,
            threadStatus: 'open',
            entryMode: input.entryMode,
            closedAt: null,
            closedByUserId: null,
            deliveryDiagnosticsJson: JSON.stringify(funnel.diagnostics),
            createdAt: new Date().toISOString(),
          });
        } else {
          if (!input.parentId) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Choose the parent recommendation first.' });
          }

          parentMessage = await db.getRecommendationMessageById(input.parentId);
          if (!parentMessage) {
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Parent recommendation not found.' });
          }
          if (parentMessage.type !== 'recommendation') {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Replies and results can only be added to an existing recommendation.' });
          }
          if (parentMessage.threadStatus === 'closed') {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'This recommendation thread is already closed.' });
          }
          if (!isAdmin && parentMessage.userId !== ctx.user.id) {
            throw new TRPCError({ code: 'FORBIDDEN', message: 'You can only update your own recommendation threads.' });
          }

          const normalizedSymbol = input.symbol?.trim().toUpperCase();
          if (normalizedSymbol && parentMessage.symbol && normalizedSymbol !== parentMessage.symbol) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Same-trade updates must stay on the original recommendation symbol.',
            });
          }

          rootMessageForDelivery = {
            entryMode: parentMessage.entryMode,
            content: parentMessage.content || '',
            symbol: parentMessage.symbol ?? normalizedSymbol ?? undefined,
            side: parentMessage.side ?? undefined,
            entryPrice: parentMessage.entryPrice ?? undefined,
            stopLoss: parentMessage.stopLoss ?? undefined,
            takeProfit1: parentMessage.takeProfit1 ?? undefined,
            takeProfit2: parentMessage.takeProfit2 ?? undefined,
            takeProfit3: parentMessage.takeProfit3 ?? undefined,
            riskPercent: parentMessage.riskPercent ?? undefined,
          };
          notificationSymbol = parentMessage.symbol ?? normalizedSymbol ?? undefined;

          messageId = await db.createRecommendationMessage({
            userId: ctx.user.id,
            type: input.type,
            content: trimmedContent,
            symbol: parentMessage.symbol ?? normalizedSymbol ?? undefined,
            side: input.side,
            entryPrice: input.entryPrice,
            stopLoss: input.stopLoss,
            takeProfit1: input.takeProfit1,
            takeProfit2: input.takeProfit2,
            takeProfit3: input.takeProfit3,
            riskPercent: input.riskPercent,
            parentId: input.parentId,
            deliveryDiagnosticsJson: funnel.diagnostics ? JSON.stringify(funnel.diagnostics) : null,
            createdAt: new Date().toISOString(),
          });
        }

        const threadRootMessageId = parentMessage?.id ?? messageId;

        if (linkedAlertId !== null) {
          await db.extendRecommendationAlertActivity(linkedAlertId, ctx.user.id);
        }

        const mutedUserIds = input.type === 'recommendation'
          ? []
          : await db.getMutedRecommendationUserIdsForThread(
              threadRootMessageId,
              funnelEligible.map((sub) => sub.userId),
            );
        const recipients = input.type === 'recommendation'
          ? funnelEligible
          : filterRecipientsByMutedThreads(funnelEligible, mutedUserIds);
        const batchId = `rec_live_${messageId}`;
        const eventKey = `rec_msg:${messageId}`;

        if (shouldNotifyRecipients && recipients.length && rootMessageForDelivery) {
          const emailRecipients = recipients.map((sub) => {
            const language = getPreferredNotificationLanguage(sub.notificationPrefs);
            const emailCopy = buildRecommendationMessageEmail({
              language,
              type: input.type,
              recommendation: rootMessageForDelivery!,
              latestMessage: input.type === 'recommendation' ? undefined : { content: trimmedContent },
              threadUnfollowUrl: input.type === 'recommendation'
                ? undefined
                : buildRecommendationThreadUnfollowUrl(threadRootMessageId),
            });
            return { sub, language, emailCopy };
          });

          await db.prepareRecommendationDeliveries({
            eventKey,
            eventKind: input.type,
            refId: messageId,
            threadRootMessageId,
            recipients: emailRecipients.map(({ sub, language, emailCopy }) => ({
              userId: sub.userId,
              recipientEmail: sub.email,
              language,
              subject: emailCopy.subject,
              bodyText: emailCopy.text,
              bodyHtml: emailCopy.html,
              metadata: { batchId, symbol: notificationSymbol || null },
            })),
          });

          // Record muted users as 'skipped' so admin observability shows why
          // certain subscribers didn't receive an update/result email.
          if (mutedUserIds.length) {
            const mutedSet = new Set(mutedUserIds);
            const mutedRows = funnelEligible
              .filter((sub) => mutedSet.has(sub.userId))
              .map((sub) => ({
                userId: sub.userId,
                recipientEmail: sub.email,
                skipReason: 'thread_muted',
                language: getPreferredNotificationLanguage(sub.notificationPrefs) as 'ar' | 'en',
              }));
            if (mutedRows.length) {
              await db.insertSkippedRecommendationDeliveries({
                eventKey,
                eventKind: input.type,
                refId: messageId,
                threadRootMessageId,
                skips: mutedRows,
              });
            }
          }

          const notificationCopy = buildRecommendationMessageNotificationCopy({
            type: input.type,
            symbol: notificationSymbol,
            content: trimmedContent,
          });

          await db.sendBulkNotification({
            userIds: recipients.map((sub) => sub.userId),
            type: 'info',
            titleEn: notificationCopy.titleEn,
            titleAr: notificationCopy.titleAr,
            contentEn: notificationCopy.contentEn,
            contentAr: notificationCopy.contentAr,
            actionUrl: '/recommendations',
            batchId,
          });

          deferRecommendationEmailDrain(ctx, eventKey);
        }

        if (ctx.user?.isStaff && !isAdmin) {
          await writeStaffActivityLog({
            ctx: { ...ctx, admin: null },
            path: 'recommendations.postMessage',
            type: 'mutation',
            input: {
              type: input.type,
              symbol: input.symbol?.trim().toUpperCase(),
              side: input.side,
              parentId: input.parentId,
              alertId: linkedAlertId,
            },
          });
        }

        if (input.type === 'recommendation') await recordParserSubmission({
          diagnosticId: input.parserDiagnosticId, actorUserId: ctx.user.id,
          messageId, content: trimmedContent, fields: input,
        });
        return { success: true, messageId };
      }),

    parseDraft: protectedProcedure
      .input(z.object({ rawText: z.string().min(3).max(4000) }))
      .mutation(async ({ ctx, input }) => {
        await ensureRecommendationPublishAccess(ctx);
        const result = await parseDraftWithDiagnostics(input.rawText, ctx.user.id);

        const isAdmin = !!(ctx.user?.email && await db.getAdminByEmail(ctx.user.email));
        if (ctx.user?.isStaff && !isAdmin) {
          await writeStaffActivityLog({
            ctx: { ...ctx, admin: null },
            path: 'recommendations.parseDraft',
            type: 'mutation',
            input: {
              length: input.rawText.length,
              source: result.parser.source,
              confidence: result.parser.confidence,
            },
          });
        }

        return result;
      }),

    parserDiagnostics: adminProcedure
      .input(z.object({ limit: z.number().int().min(1).max(100).default(100) }).optional())
      .query(({ input }) => listParserDiagnostics(input?.limit)),

    manageRecommendation: protectedProcedure
      .input(z.object({
        rootId: z.number().int().positive(), requestId: z.string().uuid(),
        action: z.enum(['cancel_pending','early_close','correction']),
        reason: z.string().trim().min(5).max(1000), confirmUntriggered: z.boolean().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        await ensureRecommendationPublishAccess(ctx);
        const isAdmin = !!(ctx.user?.email && await db.getAdminByEmail(ctx.user.email));
        const database = await db.getDb();
        if (!database) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Database unavailable.' });
        try {
          const result = await publishRecommendationManagement(database, { ...input, actorUserId:ctx.user.id, isAdmin });
          deferRecommendationEmailDrain(ctx, result.eventKey);
          return { success:true, messageId:result.messageId };
        } catch (error) {
          if (error instanceof RecommendationManagementError) throw new TRPCError({code:'BAD_REQUEST',message:error.message});
          logger.error('[RECOMMENDATIONS] Management transaction failed',{rootId:input.rootId,action:input.action});
          throw new TRPCError({ code:'INTERNAL_SERVER_ERROR', message:'Unable to publish trade instruction. Refresh and retry.' });
        }
      }),

    editMessage: protectedProcedure
      .input(z.object({ messageId:z.number(), content:z.string().optional() }))
      .mutation(async ({ctx}) => {
        await ensureRecommendationPublishAccess(ctx);
        throw new TRPCError({code:'FORBIDDEN',message:'Published messages cannot be edited. Append a clarification instead.'});
      }),

    monthlyTradeReport: protectedProcedure
      .input(z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional() }).optional())
      .query(async ({ ctx, input }) => {
        const access = await ensureRecommendationPublishAccess(ctx);

        const month = input?.month || new Date().toISOString().slice(0, 7);
        const report = await db.getRecommendationMonthlyTradeReport(
          month,
          access.isAdmin ? undefined : ctx.user.id,
        );

        const isAdmin = !!(ctx.user?.email && await db.getAdminByEmail(ctx.user.email));
        if (ctx.user?.isStaff && !isAdmin) {
          await writeStaffActivityLog({
            ctx: { ...ctx, admin: null },
            path: 'recommendations.monthlyTradeReport',
            type: 'query',
            input: {
              month,
              totalTrades: report.summary.totalTrades,
              unresolved: report.coverage.unresolved,
            },
          });
        }

        return report;
      }),

    saveTradeResult: protectedProcedure
      .input(z.object({
        messageId: z.number(),
        outcome: z.enum(['win', 'loss','breakeven']),
        pips: z.number().nonnegative().finite(),
        reason: z.string().trim().min(5).max(1000),
      }))
      .mutation(async ({ ctx, input }) => {
        await ensureRecommendationPublishAccess(ctx);
        const isAdmin = !!(ctx.user?.email && await db.getAdminByEmail(ctx.user.email));

        if (!isAdmin) throw new TRPCError({ code: 'FORBIDDEN', message: 'Only full admins can correct reported results.' });

        let updated: Awaited<ReturnType<typeof db.saveRecommendationTradeResultOverride>>;
        try {
          updated = await db.saveRecommendationTradeResultOverride({
            ...input,
            analystUserId: ctx.user.id,
            isAdmin,
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unable to save trade result';
          if (message === 'Recommendation result message not found') {
            throw new TRPCError({ code: 'NOT_FOUND', message });
          }
          if (message === 'You can only adjust your own recommendation results') {
            throw new TRPCError({ code: 'FORBIDDEN', message });
          }
          throw new TRPCError({ code: 'BAD_REQUEST', message });
        }

        if (ctx.user?.isStaff && !isAdmin) {
          await writeStaffActivityLog({
            ctx: { ...ctx, admin: null },
            path: 'recommendations.saveTradeResult',
            type: 'mutation',
            input,
          });
        }

        return { success: true, message: updated };
      }),

    closeThread: protectedProcedure
      .input(z.object({ messageId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await ensureRecommendationPublishAccess(ctx);

        const rootMessage = await db.getRecommendationMessageById(input.messageId);
        if (!rootMessage) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Recommendation thread not found.' });
        }
        if (rootMessage.parentId || rootMessage.type !== 'recommendation') {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Only top-level recommendations can be closed.' });
        }
        if (rootMessage.threadStatus === 'closed') {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'This recommendation thread is already closed.' });
        }
        const isAdmin = !!(ctx.user?.email && await db.getAdminByEmail(ctx.user.email));
        if (!isAdmin && rootMessage.userId !== ctx.user.id) {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'You can only close your own recommendation threads.' });
        }

        const hasResultChild = await db.hasRecommendationResultChild(rootMessage.id);
        if (!hasResultChild) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Add a result before closing this recommendation thread.' });
        }

        await db.closeRecommendationThread(rootMessage.id, ctx.user.id, isAdmin);

        if (ctx.user?.isStaff && !isAdmin) {
          await writeStaffActivityLog({
            ctx: { ...ctx, admin: null },
            path: 'recommendations.closeThread',
            type: 'mutation',
            input,
          });
        }

        return { success: true };
      }),

    react: protectedProcedure
      .input(
        z.object({
          messageId: z.number(),
          reaction: z.enum(RECOMMENDATION_REACTIONS).nullable(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await ensureRecommendationReadAccess(ctx);
        await db.setRecommendationReaction(input.messageId, ctx.user.id, input.reaction);
        return { success: true };
      }),

    deleteMessage: protectedProcedure
      .input(z.object({messageId:z.number()}))
      .mutation(async ({ctx}) => {
        await ensureRecommendationPublishAccess(ctx);
        throw new TRPCError({code:'FORBIDDEN',message:'Published recommendations, updates and results cannot be deleted.'});
      }),

  }),

  recommendationAdmin: router({
    listAnalysts: adminProcedure.query(async () => {
      return await db.getRecommendationPublishers();
    }),

    analystComparisonReport: adminProcedure
      .input(z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional() }).optional())
      .query(async ({ input }) => {
        const month = input?.month || new Date().toISOString().slice(0, 7);
        return await db.getRecommendationAnalystComparisonReport(month);
      }),

    subscriptions: router({
      list: adminProcedure.query(async () => {
        return await db.getRecommendationSubscriptionsWithUsers();
      }),
      pause: adminProcedure
        .input(z.object({ subscriptionId: z.number(), reason: z.string().optional() }))
        .mutation(async ({ input }) => {
          await db.pauseRecommendationSubscription(input.subscriptionId, input.reason);
          return { success: true };
        }),
      resume: adminProcedure
        .input(z.object({ subscriptionId: z.number() }))
        .mutation(async ({ input }) => {
          await db.resumeRecommendationSubscription(input.subscriptionId);
          return { success: true };
        }),
      grantComplimentary: adminProcedure
        .input(z.object({
          userId: z.number(),
          days: z.number().int().min(1).max(366).default(30),
          reason: z.string().trim().min(3).max(255),
        }))
        .mutation(async ({ input }) => {
          const user = await db.getUserById(input.userId);
          if (!user) {
            throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
          }
          const grant = await db.grantComplimentaryRecommendationAccess(input);
          return { success: true, ...grant };
        }),
    }),

    setAnalyst: adminProcedure
      .input(z.object({ userId: z.number(), enabled: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        if (input.enabled) {
          // Ensure user is marked as staff so they appear in Admin Roles page
          await db.markUserAsStaff(input.userId);
          await db.assignRole(input.userId, 'analyst', (ctx as any).admin?.id);
        } else {
          await db.removeRole(input.userId, 'analyst');
        }
        return { success: true };
      }),
  }),

  lexaiAdmin: router({
    subscriptions: adminProcedure.query(async () => {
      logger.info('[LexAI] Getting subscriptions (admin)');
      return await db.getLexaiSubscriptionsWithUsers();
    }),
    
    // Get all users with LexAI conversations (for admin moderation)
    conversationUsers: adminProcedure.query(async () => {
      logger.info('[LexAI] Getting conversation users (admin)');
      return await db.getLexaiConversationUsers();
    }),
    
    // Get all messages (for admin moderation)
    allMessages: adminProcedure
      .input(z.object({ limit: z.number().min(1).max(1000).optional() }).optional())
      .query(async ({ input }) => {
        logger.info('[LexAI] Getting all messages (admin)');
        return await db.getAllLexaiMessagesWithUsers(input?.limit ?? 500);
      }),
    
    // Get messages for a specific user (for admin moderation)
    userMessages: adminProcedure
      .input(z.object({ userId: z.number(), limit: z.number().min(1).max(500).optional() }))
      .query(async ({ input }) => {
        logger.info('[LexAI] Getting user messages (admin)', { userId: input.userId });
        return await db.getLexaiMessagesByUser(input.userId, input.limit ?? 100);
      }),
    
    // Delete a specific user's chat history (for admin moderation)
    deleteUserMessages: adminProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        logger.info('[LexAI] Deleting user messages (admin)', { userId: input.userId, adminId: ctx.admin.id });
        await db.deleteLexaiMessagesByUser(input.userId);
        return { success: true };
      }),

    pauseSubscription: adminProcedure
      .input(z.object({ subscriptionId: z.number(), reason: z.string().optional() }))
      .mutation(async ({ input }) => {
        await db.pauseLexaiSubscription(input.subscriptionId, input.reason);
        return { success: true };
      }),

    resumeSubscription: adminProcedure
      .input(z.object({ subscriptionId: z.number() }))
      .mutation(async ({ input }) => {
        await db.resumeLexaiSubscription(input.subscriptionId);
        return { success: true };
      }),
  }),

  lexaiSupport: router({
    // Explicit operator request only. Do not add this query to the existing
    // fifteen-second case refresh path.
    requestAttempts: lexaiSupportProcedure
      .input(z.object({ userId: z.number().int().positive() }))
      .query(async ({ input }) => {
        const connection = await db.getDb();
        if (!connection)
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Analysis storage is unavailable",
          });
        return recentLexaiAttempts(connection.$client, input.userId);
      }),

    listCases: lexaiSupportProcedure
      .input(z.object({
        search: z.string().max(200).optional(),
        status: z.enum(LEXAI_SUPPORT_CASE_STATUSES).optional(),
        assignedToMe: z.boolean().optional(),
      }).optional())
      .query(async ({ ctx, input }) => {
        return db.listLexaiSupportCases({
          search: input?.search,
          status: input?.status,
          assignedToUserId: input?.assignedToMe ? ctx.user.id : undefined,
        });
      }),

    getCase: lexaiSupportProcedure
      .input(z.object({ caseId: z.number() }))
      .query(async ({ input }) => {
        const supportCase = await db.getLexaiSupportCase(input.caseId);
        if (!supportCase) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'LexAI support case not found' });
        }
        await db.markLexaiSupportCaseReviewed(input.caseId);
        return supportCase;
      }),

    usageReport: lexaiSupportProcedure
      .input(z.object({ days: z.number().int().min(1).max(365).optional(), userId: z.number().int().positive().optional(), scope: z.enum(['lexai','support_chat','all']).optional(), period: z.enum(['rolling','month']).optional() }).optional())
      .query(async ({ ctx, input }) => {
        const scope=input?.scope ?? 'lexai';
        if (scope !== 'lexai' && !ctx.admin) throw new TRPCError({code:'FORBIDDEN',message:'Admin access required for academy-wide usage'});
        return db.getOpenAiUsageReport(input?.days ?? 7, {
          featureName: scope === 'all' ? null : scope, period: input?.period,
          ...(input?.userId && scope === 'lexai' ? { userId: input.userId } : {}),
        });
      }),

    addNote: lexaiSupportProcedure
      .input(z.object({
        caseId: z.number(),
        content: z.string().min(1).max(4000),
        noteType: z.enum(['note', 'assignment', 'status_change', 'admin_request']).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        await db.addLexaiSupportNote({
          caseId: input.caseId,
          authorUserId: ctx.user.id,
          content: input.content,
          noteType: input.noteType,
        });
        return { success: true };
      }),

    notes: lexaiSupportProcedure
      .input(z.object({ caseId: z.number() }))
      .query(async ({ input }) => {
        return db.getLexaiSupportNotes(input.caseId);
      }),

    assignCase: lexaiSupportProcedure
      .input(z.object({ caseId: z.number(), assignedToUserId: z.number().nullable() }))
      .mutation(async ({ ctx, input }) => {
        await db.assignLexaiSupportCase(input.caseId, input.assignedToUserId, ctx.user.id, !!ctx.admin);
        return { success: true };
      }),

    updateStatus: lexaiSupportProcedure
      .input(z.object({
        caseId: z.number(),
        status: z.enum(LEXAI_SUPPORT_CASE_STATUSES),
        note: z.string().max(1000).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        await db.updateLexaiSupportCaseStatus(input.caseId, input.status, ctx.user.id, input.note);
        return { success: true };
      }),

    updatePriority: lexaiSupportProcedure
      .input(z.object({
        caseId: z.number(),
        priority: z.enum(LEXAI_SUPPORT_CASE_PRIORITIES),
      }))
      .mutation(async ({ ctx, input }) => {
        await db.updateLexaiSupportCasePriority(input.caseId, input.priority, ctx.user.id);
        return { success: true };
      }),

    requestFollowup: lexaiSupportProcedure
      .input(z.object({ caseId: z.number(), note: z.string().max(1000).optional() }))
      .mutation(async ({ ctx, input }) => {
        await db.requestLexaiSupportFollowup(input.caseId, ctx.user.id, input.note);
        return { success: true };
      }),

    pauseSubscription: adminProcedure
      .input(z.object({ subscriptionId: z.number(), reason: z.string().optional() }))
      .mutation(async ({ input }) => {
        await db.pauseLexaiSubscription(input.subscriptionId, input.reason);
        return { success: true };
      }),

    resumeSubscription: adminProcedure
      .input(z.object({ subscriptionId: z.number() }))
      .mutation(async ({ input }) => {
        await db.resumeLexaiSubscription(input.subscriptionId);
        return { success: true };
      }),

    deleteHistory: adminProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ input }) => {
        await db.deleteLexaiMessagesByUser(input.userId);
        return { success: true };
      }),
  }),
  
  // Contact Support (public, sends email to admin)
  contactSupport: publicProcedure
    .input(z.object({
      email: z.string().trim().max(254).email(),
      message: z.string().trim().min(5).max(2000),
    }))
    .mutation(async ({ input, ctx }) => {
      const adminEmail = ENV.emailFrom || 'support@xflexacademy.com';
      try {
        const delivery = await sendEmail({
          to: adminEmail,
          subject: `[XFlex Support] New message from ${input.email}`,
          text: `New support message from: ${input.email}\n\n${input.message}\n\n---\nReply directly to ${input.email}`,
          audit: {
            eventType: 'contact_support',
            templateId: 'contact_support',
            metadata: { fromEmail: input.email },
          },
        });
        if (delivery.skipped || !delivery.provider) throw new Error('No provider accepted contact request');
      } catch {
        logger.error('[CONTACT] Contact request delivery was not confirmed');
        throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Contact request delivery was not confirmed' });
      }
      return { success: true };
    }),

  // =========================================================================
  // Support Chat – real-time 1-on-1 client↔support messaging
  // =========================================================================

  // ── Working-hours & AI auto-reply helpers ──────────────────────────────
  // Palestine working hours: Sun-Thu 15:00-19:00 (Asia/Hebron)
  // Outside those hours, GPT-4o-mini answers automatically.
  // ──────────────────────────────────────────────────────────────────────

  supportChat: router({
    // Upload attachment (file or voice note) to R2
    uploadAttachment: protectedProcedure
      .input(z.object({
        fileData: z.string(), // base64 encoded
        fileName: z.string(),
        contentType: z.string(),
        attachmentType: supportAttachmentTypeSchema.default('file'),
        attachmentDuration: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const env = getWorkerEnv();
        if (!env?.VIDEOS_BUCKET) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'R2 bucket not configured' });
        }

        const buffer = Buffer.from(input.fileData, 'base64');
        if (input.attachmentType === 'video') {
          if (!input.contentType.startsWith('video/')) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Only video uploads are allowed for video attachments' });
          }
          if (typeof input.attachmentDuration !== 'number' || !Number.isFinite(input.attachmentDuration) || input.attachmentDuration <= 0) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Video duration is required' });
          }
          if (input.attachmentDuration >= SUPPORT_VIDEO_MAX_SECONDS) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Video must be shorter than one minute' });
          }
        }
        if (input.attachmentType === 'voice' && !input.contentType.startsWith('audio/') && !input.contentType.startsWith('video/')) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Only audio uploads are allowed for voice attachments' });
        }

        const maxSize = input.attachmentType === 'voice'
          ? SUPPORT_VOICE_MAX_BYTES
          : input.attachmentType === 'video'
            ? SUPPORT_VIDEO_MAX_BYTES
            : SUPPORT_FILE_MAX_BYTES;
        if (buffer.length > maxSize) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'File too large' });
        }

        const randomSuffix = Math.random().toString(36).substring(2, 10);
        const attachmentPrefix = input.attachmentType === 'video' ? 'support/videos' : 'support';
        const key = `${attachmentPrefix}/${ctx.user.id}/${Date.now()}-${randomSuffix}-${input.fileName}`;
        const result = await storagePutR2(env.VIDEOS_BUCKET, key, buffer, input.contentType);
        return { url: result.url, key: result.key, size: buffer.length };
      }),

    // Client: get or create their conversation and the newest bounded page.
    // Older history is fetched explicitly so long conversations do not replace
    // the browser's scroll viewport every few seconds.
    myConversation: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      // Recover a welcome if activation completed but its follow-up was interrupted.
      try {
        if (await db.ensureStudentSupportWelcome(ctx.user.id)) deferSupportReplyEmailDrain(ctx);
      } catch (error) {
        logger.error('[STUDENT WELCOME] Chat recovery failed', { userId: ctx.user.id, error });
      }
      const conv = await db.getOrCreateSupportConversation(ctx.user.id);
      const checkedAt = new Date().toISOString();
      const history = await db.getSupportMessageHistory({
        conversationId: conv.id,
        limit: 50,
      });
      // Mark support/admin replies as read
      await db.markClientMessagesRead(conv.id);
      return { conversation: studentSupportConversation(conv), ...history, checkedAt };
    }),

    // Client: load an older page from their own conversation. The conversation
    // id is deliberately inferred from the authenticated user.
    myMessageHistory: protectedProcedure
      .input(z.object({
        limit: z.number().int().min(1).max(100).default(50),
        cursor: z.object({
          createdAt: z.string(),
          id: z.number().int().positive(),
        }),
      }))
      .query(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const conv = await db.getOrCreateSupportConversation(ctx.user.id);
        return db.getSupportMessageHistory({
          conversationId: conv.id,
          limit: input.limit,
          cursor: input.cursor,
        });
      }),

    // Client: poll only new/edited/deleted messages and current conversation
    // state rather than downloading the latest 200-message window repeatedly.
    myMessageChanges: protectedProcedure
      .input(z.object({
        afterMessageId: z.number().int().min(0),
        changedAfter: z.string().datetime(),
      }))
      .query(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        // Passive refresh must never reopen a resolved case or start a new one.
        const conv = await db.findSupportConversationForUser(ctx.user.id);
        if (!conv) throw new TRPCError({ code: "NOT_FOUND" });
        const messages = await db.getSupportMessageChanges({
          conversationId: conv.id,
          afterMessageId: input.afterMessageId,
          changedAfter: input.changedAfter,
        });
        if (messages.some((message) => (
          (message.senderType === 'support' || message.senderType === 'admin')
          && !message.isRead
        ))) {
          await db.markClientMessagesRead(conv.id);
        }
        return { conversation: studentSupportConversation(conv), messages, checkedAt: new Date().toISOString() };
      }),

    // Client: send a message (with optional attachment)
    send: protectedProcedure
      .input(z.object({
        content: z.string().min(1).max(5000),
        replyToMessageId: z.number().int().positive().optional(),
        attachmentUrl: z.string().optional(),
        attachmentName: z.string().optional(),
        attachmentSize: z.number().optional(),
        attachmentType: supportAttachmentTypeSchema.optional(),
        attachmentDuration: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const storedConversation = await db.getOrCreateSupportConversation(ctx.user.id);
        const conv = await db.resumeSupportAiIfDue(storedConversation);
        const normalizedAttachmentDuration = typeof input.attachmentDuration === 'number' && Number.isFinite(input.attachmentDuration)
          ? Math.round(input.attachmentDuration)
          : undefined;
        if (input.attachmentType === 'video' && (!normalizedAttachmentDuration || normalizedAttachmentDuration >= SUPPORT_VIDEO_MAX_SECONDS)) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Video must be shorter than one minute' });
        }
        const msg = await db.createSupportMessage({
          conversationId: conv.id,
          senderId: ctx.user.id,
          senderType: 'client',
          content: input.content,
          replyToMessageId: input.replyToMessageId,
          attachmentUrl: input.attachmentUrl,
          attachmentName: input.attachmentName,
          attachmentSize: input.attachmentSize,
          attachmentType: input.attachmentType,
          attachmentDuration: normalizedAttachmentDuration && normalizedAttachmentDuration > 0 ? normalizedAttachmentDuration : undefined,
        });

        const clientRequestedHumanByText = isExplicitHumanSupportRequest(input.content);
        let humanEscalationNotified = false;
        if (clientRequestedHumanByText) {
          await db.setNeedsHuman(conv.id, true, false, 'human_request', { type: 'student', id: ctx.user.id });
        }
        if (clientRequestedHumanByText && !conv.needsHuman) {
          await db.createSupportMessage({
            conversationId: conv.id,
            senderId: 0,
            senderType: 'bot',
            content: '⚠️ Student requested a human agent.',
          });

          await db.notifyStaffByEvent('human_escalation', {
            titleEn: `Human agent requested by ${ctx.user.name || ctx.user.email}`,
            titleAr: `طلب تحويل لموظف من ${ctx.user.name || ctx.user.email}`,
            contentEn: 'A student asked to speak with a human support agent in chat.',
            contentAr: 'طالب طلب التحدث مع موظف دعم داخل المحادثة.',
            actionUrl: `/admin/support?conversationId=${conv.id}`,
            coalesceKey: `support_conversation:${conv.id}`,
            metadata: { userId: ctx.user.id, conversationId: conv.id, sourceMessageId: msg.id },
            defer: ctx.defer,
          });
          humanEscalationNotified = true;
        }

        // Human handoffs persist until the student or staff explicitly re-enables AI.
        let effectiveNeedsHuman = conv.needsHuman || clientRequestedHumanByText;
        let shouldNotifyStaffOfNewMessage = effectiveNeedsHuman;
        if (!effectiveNeedsHuman) {
          const isArabicPreferred = /[\u0600-\u06FF]/.test(input.content);
          const attachmentDecision = input.attachmentUrl
            ? getSupportAttachmentAutoReply(input.content, isArabicPreferred)
            : null;
          const allMessages = attachmentDecision ? [] : await db.getSupportMessages(conv.id);
          const accountReview = isAcademyAccountRecoveryRequest(input.content)
            ? getSensitiveSupportReview("account_change", isArabicPreferred) : null;
          const accountDecision: SupportAIReply | null = accountReview ? {
            intent: "account_change", answer: accountReview.answer, confidence: 1, needsHuman: true,
            escalationReason: accountReview.escalationReason, decisionSource: "local_rule", providerRequestId: null,
            model: null, validationOutcome: "valid", validationIssue: "deterministic_academy_account_recovery", latencyMs: 0,
          } : null;
          const deterministicDecision = attachmentDecision
            ? null
            : accountDecision ?? getGuidanceAutoReply(allMessages, input.content) ?? getVtMarketsMigrationAutoReply(
              allMessages.map(m => ({ senderType: m.senderType, content: m.content })),
              input.content,
              isArabicPreferred,
            ) ?? getRepeatedNotificationFailureAutoReply(
              allMessages.map(m => ({ senderType: m.senderType, content: m.content })),
              input.content,
              isArabicPreferred,
            );
          let aiDecision = attachmentDecision ?? deterministicDecision ?? await generateSupportAIReply(
            allMessages.map(m => ({ senderType: m.senderType, content: m.content })),
            {
              userId: ctx.user.id,
              conversationId: conv.id,
              actionType: "support_auto_reply",
            },
          );
          if (aiDecision?.decisionSource === "openai" && !aiDecision.needsHuman && aiDecision.confidence < SUPPORT_AI_AUTO_HANDLE_CONFIDENCE) {
            aiDecision = {
              ...aiDecision,
              answer: isArabicPreferred
                ? "سيتابع فريق الدعم معك هنا للتحقق من التفاصيل وتقديم الخطوة المناسبة."
                : "The support team will continue with you here to check the details and provide the right next step.",
              needsHuman: true,
              escalationReason: "low_confidence",
              validationOutcome: "normalized",
              validationIssue: "low_confidence_auto_reply_blocked",
            };
          }
          if (aiDecision) {
            const triggerMessageId = getSupportMessageId(msg);
            const botMessage = triggerMessageId ? await db.createSupportAiMessageIfCurrent({
              conversationId: conv.id,
              userId: ctx.user.id,
              triggerMessageId,
              content: aiDecision.answer,
              expectedAiVersion: conv.aiStateVersion,
            }) : null;
            await recordSupportAiDecisionSafely({
              conversationId: conv.id,
              userId: ctx.user.id,
              triggerMessageId: getSupportMessageId(msg),
              botMessageId: getSupportMessageId(botMessage),
              actionType: "support_auto_reply",
              decision: botMessage ? aiDecision : { ...aiDecision, validationIssue: "reply_suppressed_conversation_changed" },
            });

            if (!botMessage) {
              // A staff reply, newer student turn, closure or ownership change won the race.
              shouldNotifyStaffOfNewMessage = true;
            } else if (aiDecision.needsHuman) {
              await db.setNeedsHuman(conv.id, true);
              effectiveNeedsHuman = true;
              shouldNotifyStaffOfNewMessage = false;
              await db.notifyStaffByEvent('human_escalation', {
                titleEn: `AI escalated support for ${ctx.user.name || ctx.user.email}`,
                titleAr: `حوّل المساعد الذكي محادثة ${ctx.user.name || ctx.user.email} للدعم`,
                contentEn: `The support assistant requested human review (${aiDecision.escalationReason}).`,
                contentAr: `طلب المساعد الذكي مراجعة بشرية (${aiDecision.escalationReason}).`,
                actionUrl: `/admin/support?conversationId=${conv.id}`,
                coalesceKey: `support_conversation:${conv.id}`,
                metadata: { userId: ctx.user.id, conversationId: conv.id, sourceMessageId: msg.id },
                defer: ctx.defer,
              });
              humanEscalationNotified = true;
            } else {
              shouldNotifyStaffOfNewMessage = aiDecision.confidence < SUPPORT_AI_AUTO_HANDLE_CONFIDENCE;
            }
          } else {
            // An unavailable or malformed AI response must remain visible to staff.
            shouldNotifyStaffOfNewMessage = true;
          }
        }

        // High-confidence, non-escalated AI answers stay out of the staff inbox.
        // Low-confidence, failed, attachment-only, and already-human threads remain visible.
        if (shouldNotifyStaffOfNewMessage && !humanEscalationNotified) {
          const recentMessagesForEmail = await db.getSupportMessages(conv.id, 10);
          const recentClientMessages = recentMessagesForEmail
            .filter((message) => message.senderType === 'client' && !message.deletedAt)
            .reverse()
            .map((message) => ({ content: message.content, createdAt: message.createdAt }));
          const supportActionUrl = `/admin/support?conversationId=${conv.id}`;
          const supportEmailContent = buildSupportStaffEmailContent({
            clientName: ctx.user.name,
            clientEmail: ctx.user.email,
            conversationId: conv.id,
            latestMessage: input.content,
            recentClientMessages,
          });

          await db.notifyStaffByEvent('new_support_message', {
            titleEn: `New support message from ${ctx.user.name || ctx.user.email}`,
            titleAr: `رسالة دعم جديدة من ${ctx.user.name || ctx.user.email}`,
            contentEn: supportEmailContent,
            contentAr: supportEmailContent,
            actionUrl: supportActionUrl,
            coalesceKey: `support_conversation:${conv.id}`,
            metadata: { userId: ctx.user.id, conversationId: conv.id, sourceMessageId: msg.id },
            defer: ctx.defer,
          });
        }

        // An eligible staff event stays recoverable if queue persistence failed.
        // Completed AI-only routing and a separately durable escalation can close
        // the ordinary evaluation marker without hiding an unsent staff alert.
        if (!shouldNotifyStaffOfNewMessage || humanEscalationNotified) await db.finishSupportStaffEmailRouting(conv.id, msg.id);
        return msg;
      }),

    // Client: check if support is currently in working hours
    isWorkingHours: protectedProcedure.query(() => {
      return { working: isSupportWorkingHours() };
    }),

    // Client: request human agent (escalation from AI)
    requestHuman: protectedProcedure.mutation(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      const conv = await db.getOrCreateSupportConversation(ctx.user.id);
      await db.setNeedsHuman(conv.id, true, true);
      // Add a system-style bot message so admin sees the escalation
      await db.createSupportMessage({
        conversationId: conv.id,
        senderId: 0,
        senderType: 'bot',
        content: '⚠️ Student requested a human agent.',
      });

      // Notify admin/support staff of escalation
      await db.notifyStaffByEvent('human_escalation', {
        titleEn: `Human agent requested by ${ctx.user.name || ctx.user.email}`,
        titleAr: `طلب تحويل لموظف من ${ctx.user.name || ctx.user.email}`,
        contentEn: 'A student has requested to speak with a human support agent.',
        contentAr: 'طالب يطلب التحدث مع موظف دعم.',
        actionUrl: `/admin/support?conversationId=${conv.id}`,
        coalesceKey: `support_conversation:${conv.id}`,
        metadata: { userId: ctx.user.id, conversationId: conv.id },
        defer: ctx.defer,
      });

      return { success: true };
    }),

    // Client: unread count badge
    unreadCount: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) return { count: 0 };
      const count = await db.getUnreadSupportCount(ctx.user.id);
      return { count };
    }),

    // Client: manually re-enable AI responses (clears the needsHuman escalation flag)
    resumeAI: protectedProcedure.input(z.object({ expectedVersion: z.number().int().min(0) })).mutation(async ({ ctx, input }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      const conv = await db.getOrCreateSupportConversation(ctx.user.id);
      const changed = await db.updateSupportAiControl({ conversationId: conv.id,
        expectedVersion: input.expectedVersion, action: 'enable', actorType: 'student', actorId: ctx.user.id });
      if (!changed) throw new TRPCError({ code: 'CONFLICT', message: 'Conversation changed. Refresh and try again.' });
      return { success: true };
    }),

    // Support/Admin: list all conversations with last message & unread counts
    listAll: supportStaffProcedure
      .input(z.object({ search: z.string().optional() }).optional())
      .query(async ({ input }) => {
        return db.getAllSupportConversations(input?.search);
      }),

    assignmentOptions: supportStaffProcedure.query(async () => {
      return db.getSupportAssignmentOptions();
    }),

    assign: supportStaffProcedure
      .input(z.object({
        conversationId: z.number().int().positive(),
        assignedTo: z.number().int().positive().nullable(),
        reason: z.string().trim().max(500).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const conversation = await db.getSupportConversation(input.conversationId);
        if (!conversation) throw new TRPCError({ code: 'NOT_FOUND', message: 'Conversation not found' });
        const isAdmin = !!ctx.admin;
        if (!isAdmin) {
          if (input.assignedTo !== null && input.assignedTo !== ctx.user.id) {
            throw new TRPCError({ code: 'FORBIDDEN', message: 'Support staff can only assign a conversation to themselves.' });
          }
          if (input.assignedTo === null && conversation.assignedTo !== null && conversation.assignedTo !== ctx.user.id) {
            throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the current assignee or an admin can unassign this conversation.' });
          }
        }
        if (input.assignedTo !== null) {
          const [assignee, hasSupportRole] = await Promise.all([
            db.getUserById(input.assignedTo),
            db.hasAnyRole(input.assignedTo, ['support']),
          ]);
          if (!assignee || !hasSupportRole || !(assignee as any).isStaff) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'The selected assignee is not an active support staff member.' });
          }
        }
        const updated = await db.assignSupportConversation({
          conversationId: conversation.id,
          assignedTo: input.assignedTo,
          actorType: isAdmin ? 'admin' : 'support',
          actorId: ctx.admin?.id ?? ctx.user.id,
          reason: input.reason,
        });
        if (!updated) throw new TRPCError({ code: 'NOT_FOUND', message: 'Conversation not found' });
        return updated;
      }),

    inboxPage: supportStaffProcedure
      .input(z.object({
        limit: z.number().int().min(1).max(50).default(30),
        status: z.enum(["all", "open", "closed"]).default("all"),
        search: z.string().max(200).optional(),
        cursor: z.object({
          updatedAt: z.string(),
          id: z.number().int().positive(),
        }).nullish(),
      }))
      .query(async ({ input }) => measureSupportEndpoint(
        "support_inbox_page",
        () => db.getSupportInboxPage({
          limit: input.limit,
          status: input.status,
          search: input.search,
          cursor: input.cursor ?? undefined,
        }),
        (result) => result.items.length,
      )),

    // Support/Admin: get messages of a specific conversation
    getMessages: supportStaffProcedure
      .input(z.object({ conversationId: z.number() }))
      .query(async ({ input }) => {
        const conv = await db.getSupportConversation(input.conversationId);
        if (!conv) throw new TRPCError({ code: 'NOT_FOUND', message: 'Conversation not found' });
        await db.markSupportMessagesRead(input.conversationId, 'support');
        const messages = await db.getSupportMessages(input.conversationId);
        return { conversation: conv, messages };
      }),

    messageHistory: supportStaffProcedure
      .input(z.object({
        conversationId: z.number().int().positive(),
        limit: z.number().int().min(1).max(100).default(50),
        cursor: z.object({
          createdAt: z.string(),
          id: z.number().int().positive(),
        }).nullish(),
      }))
      .query(async ({ input }) => measureSupportEndpoint(
        "support_message_history",
        async () => {
          const conv = await db.getSupportConversation(input.conversationId);
          if (!conv) throw new TRPCError({ code: "NOT_FOUND", message: "Conversation not found" });
          const client = await db.getUserById(conv.userId);
          if (!input.cursor) {
            await db.markSupportMessagesRead(input.conversationId, "support");
          }
          const history = await db.getSupportMessageHistory({
            conversationId: input.conversationId,
            limit: input.limit,
            cursor: input.cursor ?? undefined,
          });
          return {
            conversation: {
              ...conv,
              userName: client?.name ?? null,
              userEmail: client?.email ?? null,
            },
            ...history,
          };
        },
        (result) => result.messages.length,
      )),

    messageChanges: supportStaffProcedure
      .input(z.object({
        conversationId: z.number().int().positive(),
        afterMessageId: z.number().int().min(0),
        changedAfter: z.string().datetime(),
      }))
      .query(async ({ input }) => measureSupportEndpoint(
        "support_message_changes",
        async () => {
          const messages = await db.getSupportMessageChanges(input);
          if (messages.some((message) => message.senderType === "client" && !message.isRead)) {
            await db.markSupportMessagesRead(input.conversationId, "support");
          }
          return {
            messages,
            conversation: await db.getSupportConversation(input.conversationId),
            checkedAt: new Date(),
          };
        },
        (result) => result.messages.length,
      )),

    // Support/Admin: reply to a conversation
    reply: supportStaffProcedure
      .input(z.object({
        conversationId: z.number(),
        content: z.string().min(1).max(5000),
        replyToMessageId: z.number().int().positive().optional(),
        attachmentUrl: z.string().optional(),
        attachmentName: z.string().optional(),
        attachmentSize: z.number().optional(),
        attachmentType: supportAttachmentTypeSchema.optional(),
        attachmentDuration: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const conv = await db.getSupportConversation(input.conversationId);
        if (!conv) throw new TRPCError({ code: 'NOT_FOUND', message: 'Conversation not found' });

        const isAdmin = ctx.user.email ? !!(await db.getAdminByEmail(ctx.user.email)) : false;
        const normalizedAttachmentDuration = typeof input.attachmentDuration === 'number' && Number.isFinite(input.attachmentDuration)
          ? Math.round(input.attachmentDuration)
          : undefined;
        if (input.attachmentType === 'video' && (!normalizedAttachmentDuration || normalizedAttachmentDuration >= SUPPORT_VIDEO_MAX_SECONDS)) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Video must be shorter than one minute' });
        }
        const msg = await db.createSupportMessage({
          conversationId: input.conversationId,
          senderId: ctx.user.id,
          senderType: isAdmin ? 'admin' : 'support',
          senderDisplayName: isAdmin ? undefined : ctx.user.publicSupportName?.trim() || undefined,
          content: input.content,
          replyToMessageId: input.replyToMessageId,
          attachmentUrl: input.attachmentUrl,
          attachmentName: input.attachmentName,
          attachmentSize: input.attachmentSize,
          attachmentType: input.attachmentType,
          attachmentDuration: normalizedAttachmentDuration && normalizedAttachmentDuration > 0 ? normalizedAttachmentDuration : undefined,
        });

        if (!isAdmin && conv.assignedTo == null) {
          await db.assignSupportConversation({
            conversationId: conv.id,
            assignedTo: ctx.user.id,
            actorType: 'support',
            actorId: ctx.user.id,
            reason: 'Automatically assigned on first human reply',
          });
        }

        // Migration 145 takes ownership in the message INSERT transaction.
        // Do not write a later handoff here: it could overwrite a newer staff decision.

        // Notify student when admin/support replies
        if ((isAdmin || ctx.user.id !== conv.userId) && conv.userId) {
          await db.createNotification({
            userId: conv.userId,
            type: 'info',
            titleAr: 'رد جديد من الدعم',
            titleEn: 'New Support Reply',
            contentAr: input.content.length > 80 ? input.content.slice(0, 80) + '…' : input.content,
            contentEn: input.content.length > 80 ? input.content.slice(0, 80) + '…' : input.content,
            actionUrl: '/support',
          }).catch(() => {});

          const client = await db.getUserById(conv.userId);
          if (client?.email) {
            const supportEmail = buildSupportReplyEmail({
              clientName: client.name,
              replyContent: input.content,
              hasAttachment: Boolean(input.attachmentUrl),
            });
            const immediateId = await db.enqueueSupportReplyDigestEmail({
              conversationId: conv.id,
              messageId: msg.id,
              senderType: isAdmin ? 'admin' : 'support',
              recipientUserId: conv.userId,
              recipientEmail: client.email,
              subject: supportEmail.subject,
              clientName: client.name,
              replyContent: input.content,
              hasAttachment: Boolean(input.attachmentUrl),
              buildEmail: buildSupportReplyEmail,
            }).catch((error) => {
              logger.error('[SUPPORT EMAIL] Failed to queue client reply email', {
                conversationId: conv.id,
                messageId: msg.id,
                userId: conv.userId,
                error: error instanceof Error ? error.message : String(error),
              });
            });
            if (immediateId) deferSupportReplyEmailDrain(ctx, immediateId);
          }
        }

        // Do NOT auto-clear the escalation flag on staff reply.
        // The client may continue asking follow-up questions expecting the human to keep handling them.
        // Only an explicit client Resume AI or staff Clear Escalation releases the handoff.

        return msg;
      }),

    // Support/Admin: start (or reopen) a conversation and send the first staff
    // message in one call so the client is notified immediately.
    startConversationForUser: supportStaffProcedure
      .input(z.object({
        userId: z.number().int().positive(),
        content: z.string().trim().min(1, 'First message is required').max(5000),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const targetUser = await db.getUserById(input.userId);
        if (!targetUser) throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });

        const conv = await db.getOrCreateSupportConversation(input.userId);
        const isAdmin = ctx.user.email ? !!(await db.getAdminByEmail(ctx.user.email)) : false;
        const firstMessage = await db.createSupportMessage({
          conversationId: conv.id,
          senderId: ctx.user.id,
          senderType: isAdmin ? 'admin' : 'support',
          senderDisplayName: isAdmin ? undefined : ctx.user.publicSupportName?.trim() || undefined,
          content: input.content,
        });

        if (!isAdmin && conv.assignedTo == null) {
          await db.assignSupportConversation({
            conversationId: conv.id,
            assignedTo: ctx.user.id,
            actorType: 'support',
            actorId: ctx.user.id,
            reason: 'Automatically assigned when support started the conversation',
          });
        }

        // The human-message database trigger already paused AI atomically.

        await db.createNotification({
          userId: input.userId,
          type: 'info',
          titleAr: 'رسالة جديدة من الدعم',
          titleEn: 'New Support Message',
          contentAr: input.content.length > 80 ? input.content.slice(0, 80) + '…' : input.content,
          contentEn: input.content.length > 80 ? input.content.slice(0, 80) + '…' : input.content,
          actionUrl: '/support',
        }).catch(() => {});

        const supportEmail = buildSupportReplyEmail({
          clientName: targetUser.name,
          replyContent: input.content,
        });
        const immediateId = await db.enqueueSupportReplyDigestEmail({
          conversationId: conv.id,
          messageId: firstMessage.id,
          senderType: isAdmin ? 'admin' : 'support',
          recipientUserId: input.userId,
          recipientEmail: targetUser.email,
          subject: supportEmail.subject,
          clientName: targetUser.name,
          replyContent: input.content,
          initiatedByStaff: true,
          buildEmail: buildSupportReplyEmail,
        }).catch((error) => {
          logger.error('[SUPPORT EMAIL] Failed to queue initial client support email', {
            conversationId: conv.id,
            messageId: firstMessage.id,
            userId: input.userId,
            error: error instanceof Error ? error.message : String(error),
          });
        });
        if (immediateId) deferSupportReplyEmailDrain(ctx, immediateId);

        return { conversationId: conv.id, message: firstMessage };
      }),

    // Support/Admin: AI-suggested reply for a conversation
    suggestReply: supportStaffProcedure
      .input(z.object({ conversationId: z.number() }))
      .mutation(async ({ input }) => {
        // Drafts use the latest turn, without deleted content or older transcript pages.
        const allMessages = (await db.getSupportMessages(input.conversationId, 20))
          .filter(message => !message.deletedAt);
        if (!allMessages.some(message => message.senderType === "client")) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'No messages in conversation' });
        }
        const latestClient = allMessages.find(message => message.senderType === "client")!;
        const suggestion = await generateSupportAIReply(
          allMessages.map(m => ({ senderType: m.senderType, content: m.content })),
          {
            conversationId: input.conversationId,
            actionType: "support_suggest_reply",
          },
        );
        if (!suggestion) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'AI suggestion unavailable' });
        }
        await recordSupportAiDecisionSafely({
          conversationId: input.conversationId,
          triggerMessageId: getSupportMessageId(latestClient),
          actionType: "support_suggest_reply",
          decision: suggestion,
        });
        return { suggestion: suggestion.answer, clientMessageId: latestClient.id };
      }),

    // Retained name, but old non-versioned pages must refresh before releasing a handoff.
    clearEscalation: supportModeratorProcedure
      .input(z.object({ conversationId: z.number().int().positive(), expectedVersion: z.number().int().min(0).optional() }))
      .mutation(async ({ ctx, input }) => {
        if (input.expectedVersion === undefined) throw new TRPCError({ code: 'CONFLICT', message: 'Refresh the conversation before enabling AI.' });
        const changed = await db.updateSupportAiControl({ conversationId: input.conversationId,
          expectedVersion: input.expectedVersion, action: 'enable', actorType: ctx.admin ? 'admin' : 'support', actorId: ctx.user.id });
        if (!changed) throw new TRPCError({ code: 'CONFLICT', message: 'Conversation changed. Refresh and try again.' });
        return { success: true };
      }),

    controlAI: supportModeratorProcedure
      .input(z.object({
        conversationId: z.number().int().positive(),
        expectedVersion: z.number().int().min(0),
        action: z.enum(['enable', 'pause', 'schedule', 'cancel', 'resolve']),
        minutes: z.union([z.literal(30), z.literal(60)]).optional(),
        reviewed: z.boolean().optional(),
      }).refine(input => input.action !== 'schedule' || (input.reviewed === true && input.minutes !== undefined), {
        message: 'Review the case and choose a return duration first.',
      }))
      .mutation(async ({ ctx, input }) => {
        const changed = await db.updateSupportAiControl({ ...input,
          actorType: ctx.admin ? 'admin' : 'support', actorId: ctx.user.id });
        if (!changed) throw new TRPCError({ code: 'CONFLICT', message: 'Conversation changed. Refresh and try again.' });
        return { success: true, version: changed.aiStateVersion };
      }),

    // Support/Admin: close a conversation
    close: supportStaffProcedure
      .input(z.object({ conversationId: z.number() }))
      .mutation(async ({ input }) => {
        await db.closeSupportConversation(input.conversationId);
        return { success: true };
      }),

    // Support/Admin: reopen a closed conversation
    reopen: supportStaffProcedure
      .input(z.object({ conversationId: z.number() }))
      .mutation(async ({ input }) => {
        await db.reopenSupportConversation(input.conversationId);
        return { success: true };
      }),

    // Edit a message (client edits own, staff edits own)
    editMessage: protectedProcedure
      .input(z.object({ messageId: z.number(), content: z.string().min(1).max(5000) }))
      .mutation(async ({ ctx, input }) => {
        const updated = await db.editSupportMessage(input.messageId, ctx.user.id, input.content);
        if (!updated) throw new Error("Cannot edit this message");
        return { success: true, message: updated };
      }),

    messageDeletionAudits: supportModeratorProcedure
      .input(z.object({ conversationId: z.number().int().positive() }))
      .query(async ({ input }) => {
        const conversation = await db.getSupportConversation(input.conversationId);
        if (!conversation) throw new TRPCError({ code: "NOT_FOUND", message: "Conversation not found" });
        return db.getSupportMessageDeletionAudits(input.conversationId);
      }),

    // Clients can delete their own messages. Full admins and support-role users
    // can moderate any message, with a reason required when it is not their own.
    deleteMessage: protectedProcedure
      .input(z.object({
        messageId: z.number().int().positive(),
        reasonCategory: z.enum(["sensitive_information", "abusive_content", "accidental_message", "duplicate_spam", "other"]).optional(),
        reasonDetails: z.string().trim().max(500).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const admin = ctx.user.email ? await db.getAdminByEmail(ctx.user.email) : null;
        const hasSupportRole = !admin && await db.hasAnyRole(ctx.user.id, ["support"]);
        const canModerate = Boolean(admin || hasSupportRole);
        const deleted = await db.deleteSupportMessage({
          messageId: input.messageId,
          actorUserId: ctx.user.id,
          actorAdminId: admin?.id ?? null,
          actorType: admin ? "admin" : hasSupportRole ? "support" : "client",
          canModerate,
          reasonCategory: input.reasonCategory,
          reasonDetails: input.reasonDetails,
        });
        if (!deleted) throw new Error("Cannot delete this message");

        const attachmentUrl = deleted.message.attachmentUrl;
        const bucket = getWorkerEnv()?.VIDEOS_BUCKET;
        if (attachmentUrl && bucket) {
          const baseUrl = ENV.r2BucketUrl.replace(/\/+$/, "") + "/";
          if (attachmentUrl.startsWith(baseUrl)) {
            const key = decodeURIComponent(attachmentUrl.slice(baseUrl.length));
            if (key.startsWith("support/")) {
              await storageDeleteR2(bucket, key).catch((error) => logger.error("[SUPPORT] Failed to remove deleted attachment", {
                messageId: input.messageId,
                error: error instanceof Error ? error.message : String(error),
              }));
            }
          }
        }
        return { success: true };
      }),
  }),

  bugReports: router({
    uploadImage: userOnlyProcedure
      .input(z.object({
        fileData: z.string(),
        fileName: z.string(),
        contentType: z.string(),
        attachmentDuration: z.number().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const env = getWorkerEnv();
        if (!env?.VIDEOS_BUCKET) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'R2 bucket not configured' });
        }

        const isImage = input.contentType.startsWith('image/');
        const isVideo = input.contentType.startsWith('video/');
        if (!isImage && !isVideo) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Only image or video uploads are allowed' });
        }
        if (isVideo) {
          if (typeof input.attachmentDuration !== 'number' || !Number.isFinite(input.attachmentDuration) || input.attachmentDuration <= 0) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Video duration is required' });
          }
          if (input.attachmentDuration >= SUPPORT_VIDEO_MAX_SECONDS) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Video must be shorter than one minute' });
          }
        }

        const buffer = Buffer.from(input.fileData, 'base64');
        const maxSize = isVideo ? SUPPORT_VIDEO_MAX_BYTES : SUPPORT_IMAGE_MAX_BYTES;
        if (buffer.length > maxSize) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: isVideo ? 'Video too large' : 'Image too large' });
        }

        const randomSuffix = Math.random().toString(36).substring(2, 10);
        const reportPrefix = isVideo ? 'bug-reports/videos' : 'bug-reports';
        const key = `${reportPrefix}/${ctx.user.id}/${Date.now()}-${randomSuffix}-${input.fileName}`;
        const result = await storagePutR2(env.VIDEOS_BUCKET, key, buffer, input.contentType);

        return { url: result.url, key: result.key, size: buffer.length };
      }),

    submit: userOnlyProcedure
      .input(z.object({
        description: z.string().max(3000).optional(),
        imageUrl: z.string().max(1000).optional(),
      }).refine(
        (value) => Boolean(value.description?.trim() || value.imageUrl?.trim()),
        { message: 'Description or evidence file is required' }
      ))
      .mutation(async ({ ctx, input }) => {
        const report = await db.createBugReport({
          userId: ctx.user.id,
          description: input.description,
          imageUrl: input.imageUrl,
        });

        const clientLabel = ctx.user.name?.trim() || ctx.user.email;
        const hasDescription = !!input.description?.trim();

        await db.notifyStaffByEvent('bug_report_submitted', {
          titleEn: `New bug report from ${clientLabel}`,
          titleAr: `بلاغ خطأ جديد من ${clientLabel}`,
          contentEn: hasDescription
            ? input.description!.trim().slice(0, 140)
            : 'Media-only bug report submitted.',
          contentAr: hasDescription
            ? input.description!.trim().slice(0, 140)
            : 'تم إرسال بلاغ خطأ مرفق بملف توضيحي فقط.',
          metadata: { reportId: report.id, userId: ctx.user.id },
        });

        return report;
      }),

    myList: userOnlyProcedure.query(async ({ ctx }) => {
      return db.getMyBugReports(ctx.user.id);
    }),

    list: adminOrRoleProcedure(['support'])
      .input(z.object({
        status: z.enum(BUG_REPORT_STATUSES).optional(),
      }).optional())
      .query(async ({ input }) => {
        return db.listBugReports(input?.status ? { status: input.status } : undefined);
      }),

    review: adminOrRoleProcedure(['support'])
      .input(z.object({
        reportId: z.number(),
        decision: z.enum(['rewarded', 'rejected']),
        riskLevel: z.enum(BUG_REPORT_RISK_LEVELS).nullable().optional(),
        awardedPoints: z.number().min(0).max(100000).optional(),
        adminNote: z.string().max(1000).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        return db.reviewBugReport({
          reportId: input.reportId,
          reviewerContextId: ctx.user.id,
          decision: input.decision,
          riskLevel: input.riskLevel,
          awardedPoints: input.awardedPoints,
          adminNote: input.adminNote,
        });
      }),
  }),

  // =========================================================================
  // Financial dashboard and management P&L (approved ledger only)
  // =========================================================================
  financialReports: router({
    access: protectedProcedure.input(z.object({viewerId:z.number().int()}).strict()).query(async({ctx,input})=>{
      if(input.viewerId!==ctx.user.id)throw new TRPCError({code:'FORBIDDEN'});
      const admin=await db.getAdminByEmail(ctx.user.email);
      const actor=await db.resolveFinanceActor({adminId:admin?.id??null,userId:ctx.user.id});
      return{viewerId:ctx.user.id,access:actor&&actor.access!=='clerk'?actor.access:null};
    }),
    summary: financeReportProcedure
      .input(z.object({from:z.string(),to:z.string(),grouping:z.enum(['month','year']).default('month'),
        viewerId:z.number().int(),access:z.enum(['owner','manager','viewer'])}).strict())
      .query(async({ctx,input})=>{
        if(input.viewerId!==ctx.user.id||input.access!==ctx.financeActor.access)throw new TRPCError({code:'FORBIDDEN'});
        const report=await db.getFinancialManagementDashboard({...input,includeLedger:false});
        return{reportVersion:report.reportVersion,basis:report.basis,currency:report.currency,timezone:report.timezone,
          from:report.from,to:report.to,generatedAt:report.generatedAt,totals:report.totals,quality:report.quality,
          receiptCount:report.receiptCount,correctionCount:report.correctionCount};
      }),
    dashboard: financeReportProcedure
      .input(z.object({
        from: z.string(),
        to: z.string(),
        grouping: z.enum(['month', 'year']).default('month'),
        viewerId:z.number().int().optional(),
        access:z.enum(['owner','manager','viewer']).optional(),
      }))
      .query(async ({ ctx, input }) => {
        if((input.viewerId!==undefined&&input.viewerId!==ctx.user.id)
          ||(input.access!==undefined&&input.access!==ctx.financeActor.access))throw new TRPCError({code:'FORBIDDEN'});
        return {
        access: ctx.financeActor.access,
        canViewLedger: ctx.financeActor.access === 'owner' || ctx.financeActor.access === 'manager',
        ...(await db.getFinancialManagementDashboard({
          ...input,
          includeLedger: ctx.financeActor.access === 'owner' || ctx.financeActor.access === 'manager',
          ledgerLimit: 100,
        })),
      }; }),
  }),

  // =========================================================================
  // Adjustments, append-only reversals, and accounting-period locks
  // =========================================================================
  financialControls: router({
    workspace: financeControlProcedure.input(financeViewerScope.extend({ includeLegacyEntries: z.boolean().optional() }).optional()).query(async ({ ctx, input }) => {
      assertFinanceViewerScope(ctx, input);
      return {
        ...(await (input?.includeLegacyEntries === false ? db.getFinancialControlWorkspace(ctx.financeActor, undefined, { includeReversibleEntries: false }) : db.getFinancialControlWorkspace(ctx.financeActor))),
        viewerId: ctx.user.id, access: ctx.financeActor.access, generatedAt: new Date().toISOString(),
        canReview: true, canReverse: ctx.financeActor.access === 'owner', canManageLocks: ctx.financeActor.access === 'owner',
      };
    }),

    entries: financeControlProcedure.input(financeViewerScope.extend({
      limit: z.number().int().min(1).max(25).default(20), ledgerId: z.number().int().positive().optional(), orderId: z.number().int().positive().optional(),
      before: z.object({ effectiveAt: z.string().min(1).max(50), id: z.number().int().positive() }).optional(),
    })).query(async ({ctx,input}) => {
      assertFinanceViewerScope(ctx,input);
      if(ctx.financeActor.access !== 'owner' || ctx.financeActor.actorType !== 'admin') throw new TRPCError({code:'FORBIDDEN',message:'Only the finance owner can browse correction sources.'});
      return { ...await financialReviewOperation(()=>db.getFinancialControlEntryPage(ctx.financeActor,input)), viewerId:ctx.user.id,access:ctx.financeActor.access,generatedAt:new Date().toISOString() };
    }),

    previewCorrection: financeControlProcedure.input(financeViewerScope.extend({request:z.discriminatedUnion('action',[
      z.object({action:z.literal('reverse'),entryId:z.number().int().positive(),effectiveDate:z.string().min(1),reason:z.string().trim().min(3).max(1000),replacementAmountIlsMinor:z.number().int().min(-100_000_000_00).max(100_000_000_00).refine(v=>v!==0).nullable().optional(),replacementDescription:z.string().max(1000).nullable().optional()}),
      z.object({action:z.literal('reclassify'),entryId:z.number().int().positive(),nextPurpose:z.enum(FINANCIAL_PAYMENT_PURPOSES),reason:z.string().trim().min(5).max(1000)}),
    ])})).query(async ({ctx,input})=>{
      assertFinanceViewerScope(ctx,input);
      if(ctx.financeActor.access !== 'owner' || ctx.financeActor.actorType !== 'admin') throw new TRPCError({code:'FORBIDDEN',message:'Only the finance owner can preview corrections.'});
      return {...await financialReviewOperation(()=>db.getFinancialCorrectionPreview(ctx.financeActor,input.request)),viewerId:ctx.user.id,access:ctx.financeActor.access};
    }),

    createAdjustment: financeControlProcedure
      .input(z.object({
        effectiveDate: z.string(),
        amountIlsMinor: z.number().int().min(-100_000_000_00).max(100_000_000_00).refine(value => value !== 0),
        description: z.string().trim().min(3).max(1000),
        reason: z.string().trim().min(3).max(1000),
        internalNotes: z.string().max(1000).nullable().optional(),
      }))
      .mutation(({ ctx, input }) => db.createFinancialAdjustmentDraft(ctx.financeActor, input)),

    updateAdjustment: financeControlProcedure
      .input(z.object({
        adjustmentId: z.number().int().positive(),
        effectiveDate: z.string(),
        amountIlsMinor: z.number().int().min(-100_000_000_00).max(100_000_000_00).refine(value => value !== 0),
        description: z.string().trim().min(3).max(1000),
        reason: z.string().trim().min(3).max(1000),
        internalNotes: z.string().max(1000).nullable().optional(),
      }))
      .mutation(({ ctx, input }) => {
        const { adjustmentId, ...values } = input;
        return db.updateFinancialAdjustmentDraft({ actor: ctx.financeActor, adjustmentId, values });
      }),

    submitAdjustment: financeControlProcedure
      .input(z.object({ adjustmentId: z.number().int().positive() }))
      .mutation(({ ctx, input }) => db.submitFinancialAdjustment({
        actor: ctx.financeActor,
        adjustmentId: input.adjustmentId,
      })),

    reviewAdjustment: financeControlProcedure
      .input(z.object({
        adjustmentId: z.number().int().positive(),
        decision: z.enum(['approved', 'rejected']),
        reason: z.string().trim().min(3).max(1000),
        expectedPeriodLocked: z.boolean().optional(),
      }))
      .mutation(({ ctx, input }) => financialReviewOperation(() => db.reviewFinancialAdjustment({
        actor: ctx.financeActor,
        adjustmentId: input.adjustmentId,
        decision: input.decision,
        reason: input.reason,
        ...(input.expectedPeriodLocked !== undefined ? { expectedPeriodLocked: input.expectedPeriodLocked } : {}),
      }))),

    setPeriodLock: financeControlProcedure
      .input(z.object({
        month: z.string(),
        action: z.enum(['locked', 'unlocked']),
        reason: z.string().trim().min(3).max(1000),
      }))
      .mutation(({ ctx, input }) => {
        if (ctx.financeActor.access !== 'owner') {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the finance owner can manage period locks.' });
        }
        return db.setFinancialPeriodLock({ actor: ctx.financeActor, ...input });
      }),

    reverseEntry: financeControlProcedure
      .input(z.object({
        entryId: z.number().int().positive(),
        effectiveDate: z.string(),
        reason: z.string().trim().min(3).max(1000),
        replacementAmountIlsMinor: z.number().int().min(-100_000_000_00).max(100_000_000_00).nullable().optional(),
        replacementDescription: z.string().max(1000).nullable().optional(),
        expectedPeriodLocked: z.boolean().optional(),
      }))
      .mutation(({ ctx, input }) => {
        if (ctx.financeActor.access !== 'owner') {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the finance owner can reverse ledger entries.' });
        }
        return financialReviewOperation(() => db.reverseFinancialLedgerEntry({ actor: ctx.financeActor, ...input }));
      }),

    reclassifyPayment: financeControlProcedure
      .input(z.object({
        entryId: z.number().int().positive(),
        nextPurpose: z.enum(FINANCIAL_PAYMENT_PURPOSES),
        reason: z.string().trim().min(5).max(1000),
        expectedPeriodLocked: z.boolean().optional(),
      }))
      .mutation(({ ctx, input }) => {
        if (ctx.financeActor.access !== 'owner') {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the finance owner can reclassify payments.' });
        }
        return financialReviewOperation(() => db.reclassifyFinancialPaymentPurpose({ actor: ctx.financeActor, ...input }));
      }),
  }),

  // =========================================================================
  // Historic financial reconciliation (source records remain read-only)
  // =========================================================================
  financialReconciliation: router({
    items: financeControlProcedure.input(financeViewerScope.extend({
      status: z.enum(['unresolved','approved_opening_balance','approved_adjustment','excluded']).default('unresolved'),
      sourceType: z.enum(RECONCILIATION_SOURCES).optional(), treatment: z.enum(FINANCIAL_RECONCILIATION_TREATMENTS).optional(),
      confidence: z.enum(RECONCILIATION_CONFIDENCE).optional(), limit: z.number().int().min(1).max(25).default(20),
      exact: z.object({type:z.enum(['item','order','key']),id:z.number().int().positive().max(Number.MAX_SAFE_INTEGER)}).strict().optional(),
      before: z.object({updatedAt:z.string().min(1).max(50),id:z.number().int().positive().max(Number.MAX_SAFE_INTEGER)}).strict().optional(),
    }).strict()).query(async ({ctx,input})=>{
      assertFinanceViewerScope(ctx,input);
      return {...await financialReviewOperation(()=>db.getHistoricalReviewItems(ctx.financeActor,input)),
        viewerId:ctx.user.id,access:ctx.financeActor.access,generatedAt:new Date().toISOString()};
    }),

    sourceReview: financeControlProcedure.input(financeViewerScope.extend({itemId:z.number().int().positive(),
      before:z.object({createdAt:z.string().min(1).max(50),id:z.number().int().positive()}).strict().optional(),
    }).strict()).query(async ({ctx,input})=>{
      assertFinanceViewerScope(ctx,input);
      if(ctx.financeActor.access!=='owner'||ctx.financeActor.actorType!=='admin') throw new TRPCError({code:'FORBIDDEN',message:'Only the finance owner can review historical sources.'});
      return {...await financialReviewOperation(()=>db.getHistoricalReviewContext(ctx.financeActor,input.itemId,input.before)),
        viewerId:ctx.user.id,access:ctx.financeActor.access,generatedAt:new Date().toISOString()};
    }),

    decisionPreview: financeControlProcedure.input(financeViewerScope.extend({request:z.object({
      itemId:z.number().int().positive(),decision:z.enum(['excluded','approved_adjustment']),reason:z.string().trim().min(5).max(1000),
      effectiveDate:z.string().nullable().optional(),amountIlsMinor:z.number().int().min(1).max(100_000_000_00).nullable().optional(),
    }).strict()}).strict()).query(async ({ctx,input})=>{
      assertFinanceViewerScope(ctx,input);
      if(ctx.financeActor.access!=='owner'||ctx.financeActor.actorType!=='admin') throw new TRPCError({code:'FORBIDDEN',message:'Only the finance owner can preview historical decisions.'});
      return {...await financialReviewOperation(()=>db.getHistoricalDecisionPreview(ctx.financeActor,input.request)),viewerId:ctx.user.id,access:ctx.financeActor.access};
    }),

    preview: financeControlProcedure.input(financeViewerScope.optional()).query(async ({ ctx, input }) => {
      assertFinanceViewerScope(ctx, input);
      return {
        ...(await db.previewFinancialReconciliation()),
        viewerId: ctx.user.id, access: ctx.financeActor.access, generatedAt: new Date().toISOString(),
        canMaterialize: true, canManageDrafts: true, canResolve: ctx.financeActor.access === 'owner',
      };
    }),

    workspace: financeControlProcedure
      .input(z.object({
        status: z.enum(['unresolved', 'approved_opening_balance', 'approved_adjustment', 'excluded']).default('unresolved'),
        viewerId: z.number().int().optional(),
        access: financeViewerScope.shape.access.optional(),
        includeItems: z.boolean().optional(),
      }).strict())
      .query(async ({ ctx, input }) => {
        assertFinanceViewerScope(ctx, input);
        return {
          ...(await (input.includeItems === false ? db.getFinancialReconciliationDashboard(input.status,undefined,{includeItems:false}) : db.getFinancialReconciliationDashboard(input.status))),
          viewerId: ctx.user.id, access: ctx.financeActor.access, generatedAt: new Date().toISOString(),
          canMaterialize: true, canManageDrafts: true, canResolve: ctx.financeActor.access === 'owner',
        };
      }),

    materializeQueue: financeControlProcedure.mutation(({ ctx }) => db.prepareFinancialReconciliationQueue(ctx.financeActor)),

    updateDraft: financeControlProcedure
      .input(z.object({
        itemId: z.number().int().positive(),
        proposedTreatment: z.enum(FINANCIAL_RECONCILIATION_TREATMENTS),
        proposedAmountIlsMinor: z.number().int().min(-100_000_000_00).max(100_000_000_00).nullable().optional(),
        notes: z.string().max(1000),
        expectedDraftVersion: z.string().regex(/^[a-f0-9]{64}$/).optional(),
      }))
      .mutation(({ ctx, input }) => financialReviewOperation(()=>db.updateFinancialReconciliationDraft({ actor: ctx.financeActor, ...input }))),

    resolveItem: financeControlProcedure
      .input(z.object({
        itemId: z.number().int().positive(),
        decision: z.enum(['excluded', 'approved_opening_balance', 'approved_adjustment']),
        reason: z.string().trim().min(5).max(1000),
        effectiveDate: z.string().nullable().optional(),
        amountIlsMinor: z.number().int().min(-100_000_000_00).max(100_000_000_00).nullable().optional(),
        expectedReviewVersion: z.string().regex(/^[a-f0-9]{64}$/).optional(),
        expectedPeriodLocked: z.boolean().optional(),
      }))
      .mutation(({ ctx, input }) => {
        if (ctx.financeActor.access !== 'owner') {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the finance owner can resolve historical financial items.' });
        }
        return financialReviewOperation(()=>db.resolveFinancialReconciliationItem({ actor: ctx.financeActor, ...input }));
      }),
  }),

  // =========================================================================
  // Financial expense workflow (owner/manager/clerk; viewer is report-only)
  // =========================================================================
  financeExpenses: router({
    access: financeExpenseProcedure.input(z.object({ viewerId: z.number().int() }).strict().optional()).query(({ ctx, input }) => {
      if (input && input.viewerId !== ctx.user.id) throw new TRPCError({ code: 'FORBIDDEN' });
      return { viewerId: ctx.user.id, access: ctx.financeActor.access,
        canReview: ctx.financeActor.access === 'owner' || ctx.financeActor.access === 'manager' };
    }),

    workspaceList: financeExpenseProcedure.input(financeViewerScope.extend({
      status: z.enum(FINANCIAL_EXPENSE_STATUSES).optional(),
      limit: z.number().int().min(1).max(200).default(100),
    }).strict()).query(async ({ ctx, input }) => {
      assertFinanceViewerScope(ctx, input);
      return { expenses: await db.listFinancialExpenses({ actor: ctx.financeActor, status: input.status, limit: input.limit }),
        viewerId: ctx.user.id, access: ctx.financeActor.access, generatedAt: new Date().toISOString() };
    }),

    list: financeExpenseProcedure
      .input(z.object({
        status: z.enum(FINANCIAL_EXPENSE_STATUSES).optional(),
        limit: z.number().int().min(1).max(200).default(100),
      }).optional())
      .query(({ ctx, input }) => db.listFinancialExpenses({
        actor: ctx.financeActor,
        status: input?.status,
        limit: input?.limit,
      })),

    createDraft: financeExpenseProcedure
      .input(z.object({
        paidAt: z.string(),
        category: z.enum(FINANCIAL_EXPENSE_CATEGORIES),
        supplierOrPayee: z.string().max(200).nullable().optional(),
        amountMinor: z.number().int().positive().max(100_000_000_00),
        vatRateBps: z.number().int().min(0).max(10_000).nullable().optional(),
        vatAmountMinor: z.number().int().min(0).nullable().optional(),
        vatIncluded: z.boolean().nullable().optional(),
        paymentMethod: z.enum(FINANCIAL_EXPENSE_PAYMENT_METHODS).nullable().optional(),
        paymentReference: z.string().max(160).nullable().optional(),
        description: z.string().max(1000).nullable().optional(),
        internalNotes: z.string().max(1000).nullable().optional(),
      }))
      .mutation(({ ctx, input }) => db.createFinancialExpenseDraft(ctx.financeActor, input)),

    updateDraft: financeExpenseProcedure
      .input(z.object({
        expenseId: z.number().int().positive(),
        paidAt: z.string(),
        category: z.enum(FINANCIAL_EXPENSE_CATEGORIES),
        supplierOrPayee: z.string().max(200).nullable().optional(),
        amountMinor: z.number().int().positive().max(100_000_000_00),
        vatRateBps: z.number().int().min(0).max(10_000).nullable().optional(),
        vatAmountMinor: z.number().int().min(0).nullable().optional(),
        vatIncluded: z.boolean().nullable().optional(),
        paymentMethod: z.enum(FINANCIAL_EXPENSE_PAYMENT_METHODS).nullable().optional(),
        paymentReference: z.string().max(160).nullable().optional(),
        description: z.string().max(1000).nullable().optional(),
        internalNotes: z.string().max(1000).nullable().optional(),
      }))
      .mutation(({ ctx, input }) => {
        const { expenseId, ...values } = input;
        return db.updateFinancialExpenseDraft({ actor: ctx.financeActor, expenseId, values });
      }),

    submit: financeExpenseProcedure
      .input(z.object({ expenseId: z.number().int().positive() }))
      .mutation(({ ctx, input }) => db.submitFinancialExpense({
        actor: ctx.financeActor,
        expenseId: input.expenseId,
      })),

    review: financeExpenseProcedure
      .input(z.object({
        expenseId: z.number().int().positive(),
        decision: z.enum(['approved', 'rejected']),
        reason: z.string().trim().min(3).max(1000),
      }))
      .mutation(({ ctx, input }) => {
        if (ctx.financeActor.access !== 'owner' && ctx.financeActor.access !== 'manager') {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Independent finance review access is required.' });
        }
        return db.reviewFinancialExpense({
          actor: ctx.financeActor,
          expenseId: input.expenseId,
          decision: input.decision,
          reason: input.reason,
        });
      }),
  }),

  // =========================================================================
  // Role Management (admin only)
  // =========================================================================
  roles: router({
    // List all role assignments
    list: adminProcedure.query(async () => {
      return db.getAllRoleAssignments();
    }),

    // UI convenience only; every finance mutation repeats the server-side
    // owner check and never trusts this boolean from the browser.
    myFinanceAuthority: adminProcedure.query(async ({ ctx }) => ({
      isFinanceOwner: await db.isFinanceOwnerAdmin(ctx.admin.id),
    })),

    // List users with a specific role
    byRole: adminProcedure
      .input(z.object({ role: z.string() }))
      .query(async ({ input }) => {
        return db.getUsersWithRole(input.role);
      }),

    // Assign a role to a user
    assign: adminProcedure
      .input(z.object({
        userId: z.number(),
        role: z.enum(ASSIGNABLE_STAFF_ROLES),
      }))
      .mutation(async ({ ctx, input }) => {
        // Verify user exists
        const user = await db.getUserById(input.userId);
        if (!user) throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
        if (db.isFinanceStaffRole(input.role)) {
          await requireFinanceOwnerAdmin(ctx.admin.id);
          if (!(user as any).isStaff) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Finance roles can be assigned only to staff members' });
          }
          await db.setFinanceRoleAssignment({
            userId: input.userId,
            role: input.role,
            action: 'assigned',
            performedByAdminId: (ctx as any).admin.id,
          });
        } else {
          await db.assignRole(input.userId, input.role, (ctx as any).admin?.id);
        }

        return { success: true };
      }),

    // Remove a role from a user
    remove: adminProcedure
      .input(z.object({
        userId: z.number(),
        role: z.enum(ASSIGNABLE_STAFF_ROLES),
      }))
      .mutation(async ({ ctx, input }) => {
        if (db.isFinanceStaffRole(input.role)) {
          await requireFinanceOwnerAdmin(ctx.admin.id);
          await db.setFinanceRoleAssignment({
            userId: input.userId,
            role: input.role,
            action: 'removed',
            performedByAdminId: (ctx as any).admin.id,
          });
        } else {
          await db.removeRole(input.userId, input.role);
        }

        return { success: true };
      }),

    // Bulk update: set all roles for a user at once
    setRoles: adminProcedure
      .input(z.object({
        userId: z.number(),
        roles: z.array(z.enum(ASSIGNABLE_STAFF_ROLES)),
        publicSupportName: z.string().trim().max(80).nullable().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const user = await db.getUserById(input.userId);
        if (!user) throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
        if (!(user as any).isStaff) throw new TRPCError({ code: 'BAD_REQUEST', message: 'User must be a staff member' });
        const previousRoles = await db.getUserRoles(input.userId);
        const priorFinanceRoles = new Set(previousRoles.map((row) => row.role).filter(db.isFinanceStaffRole));
        const nextFinanceRoles = new Set(input.roles.filter(db.isFinanceStaffRole));
        const changesFinanceAccess = [...priorFinanceRoles].some((role) => !nextFinanceRoles.has(role))
          || [...nextFinanceRoles].some((role) => !priorFinanceRoles.has(role));
        if (changesFinanceAccess) await requireFinanceOwnerAdmin(ctx.admin.id);
        const preservedFinanceRoles = previousRoles.map((row) => row.role).filter(db.isFinanceStaffRole);
        const requestedNonFinanceRoles = input.roles.filter((role) => !db.isFinanceStaffRole(role));
        await db.setUserRoles(input.userId, [...requestedNonFinanceRoles, ...preservedFinanceRoles], (ctx as any).admin?.id);
        for (const role of nextFinanceRoles) {
          if (!priorFinanceRoles.has(role)) {
            await db.setFinanceRoleAssignment({ userId: input.userId, role, action: 'assigned', performedByAdminId: (ctx as any).admin.id });
          }
        }
        for (const role of priorFinanceRoles) {
          if (!nextFinanceRoles.has(role)) {
            await db.setFinanceRoleAssignment({ userId: input.userId, role, action: 'removed', performedByAdminId: (ctx as any).admin.id });
          }
        }
        if (input.publicSupportName !== undefined) {
          await db.updateStaffPublicSupportName(input.userId, input.publicSupportName);
        }
        return { success: true };
      }),

    // Get roles for a specific user
    forUser: adminProcedure
      .input(z.object({ userId: z.number() }))
      .query(async ({ input }) => {
        return db.getUserRoles(input.userId);
      }),

    // Client: get my own roles (for UI gating)
    myRoles: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) return [];
      return db.getUserRoles(ctx.user.id);
    }),

    // ---- Staff Management ----

    // Create a staff member (+ assign roles in one step)
    createStaff: adminProcedure
      .input(z.object({
        name: z.string().min(2),
        email: z.string().email(),
        phone: z.string().optional(),
        publicSupportName: z.string().trim().max(80).optional(),
        roles: z.array(z.enum(ASSIGNABLE_STAFF_ROLES)).min(1),
      }))
      .mutation(async ({ ctx, input }) => {
        if (input.roles.some(db.isFinanceStaffRole)) {
          await requireFinanceOwnerAdmin(ctx.admin.id);
        }
        const userId = await db.createStaffUser({
          name: input.name,
          email: input.email,
          phone: input.phone,
          publicSupportName: input.publicSupportName,
        });
        // Assign all selected roles
        for (const role of input.roles) {
          if (db.isFinanceStaffRole(role)) {
            await db.setFinanceRoleAssignment({ userId, role, action: 'assigned', performedByAdminId: (ctx as any).admin.id });
          } else {
            await db.assignRole(userId, role, (ctx as any).admin?.id);
          }
        }

        // Send welcome email to the new staff member
        const roleLabels: Record<string, string> = {
          analyst: 'Analyst / محلل',
          analyst_duplicate_guard: 'Analyst Duplicate Guard / فحص تكرار توصيات المحلل',
          support: 'Support / دعم فني',
          lexai_support: 'LexAI Support / دعم LexAI',
          key_manager: 'Key Manager / مدير المفاتيح',
          plan_manager: 'Plan Manager / مدير الخطط',
          view_progress: 'View Progress / عرض التقدم',
          view_recommendations: 'View Recommendations / عرض التوصيات',
          view_subscriptions: 'View Subscriptions / عرض الاشتراكات',
          view_quizzes: 'View Quizzes / عرض الاختبارات',
          client_lookup: 'Client Lookup / بحث العملاء',
          manage_client_notifications: 'Manage Client Notifications / إدارة إشعارات العملاء',
          staff_performance_employee: 'Performance Employee / موظف',
          staff_performance_manager: 'Performance Manager / مدير الأداء',
          student_surveys_manager: 'Student Surveys Manager / مدير استبيانات الطلاب',
          loyalty_rewards_manager: 'Loyalty Rewards Manager / مدير نقاط الولاء',
          student_community_moderator: 'Community Moderator / مشرف المجتمع',
          student_job_eligibility_manager: 'Job Eligibility Manager / مدير أهلية الوظائف',
          finance_manager: 'Finance Manager / مدير المالية',
          finance_clerk: 'Finance Clerk / موظف المالية',
          finance_viewer: 'Finance Viewer / مشاهد المالية',
          live_recording_uploader: 'Live Recording Uploader / رافع تسجيلات لايف',
          live_recording_publisher: 'Live Recording Publisher / ناشر تسجيلات لايف',
          live_expert: 'Live Expert / خبير لايف',
        };
        try {
          await sendStaffWelcomeEmail(input.email, {
            name: input.name,
            roles: input.roles,
            roleLabels,
          });
        } catch (emailErr) {
          // Don't fail the mutation if email fails — staff is still created
          console.error('[createStaff] Welcome email failed:', emailErr);
        }

        return { success: true, userId };
      }),

    // List all staff members with their roles
    listStaff: adminProcedure.query(async () => {
      return db.getStaffMembers();
    }),

    // Remove a staff member (reverts to student, removes all roles)
    removeStaff: adminProcedure
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const assignedRoles = await db.getUserRoles(input.userId);
        if (assignedRoles.some((row) => db.isFinanceStaffRole(row.role))) {
          await requireFinanceOwnerAdmin(ctx.admin.id);
        }
        await db.removeStaffStatus(input.userId, ctx.admin.id);
        return { success: true };
      }),

    // Read-only review of one staff account; this never creates an employee session.
    getStaffAccessPreview: adminProcedure
      .input(z.object({ userId: z.number().int().positive() }))
      .query(async ({ input }) => {
        const user = await db.getUserById(input.userId);
        if (!user) throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
        const roles = await db.getUserRoles(input.userId);
        return {
          userId: user.id,
          name: user.name,
          email: user.email,
          phone: (user as any).phone,
          isStaff: (user as any).isStaff,
          roles: roles.map((r: any) => r.role),
          lastSignIn: user.lastSignedIn,
          loginBlockedAt: user.loginBlockedAt,
          hasEmployeeTraining: user.isStaff ? await db.hasStaffTrainingEnrollment(user.id) : false,
        };
      }),
  }),

  // =========================================================================
  // Support Dashboard – permission-gated client data for support staff
  // =========================================================================
  supportDashboard: router({
    // Search clients by email or name (requires 'client_lookup' or 'support' role, or admin)
    searchClients: supportStaffProcedure
      .input(z.object({ query: z.string().min(1).max(200) }))
      .query(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const isAdmin = !!(ctx.user.email && await db.getAdminByEmail(ctx.user.email));
        if (!isAdmin) {
          const canSearch = await db.hasAnyRole(ctx.user.id, ['client_lookup', 'support']);
          if (!canSearch) throw new TRPCError({ code: 'FORBIDDEN', message: 'Client lookup permission required' });
        }
        const allUsers = await db.getAllUsers();
        const q = input.query.toLowerCase();
        return (allUsers ?? []).filter((u: any) =>
          u.email?.toLowerCase().includes(q) ||
          u.name?.toLowerCase().includes(q) ||
          u.phone?.includes(q)
        ).slice(0, 50).map((u: any) => ({
          id: u.id, email: u.email, name: u.name, phone: u.phone, createdAt: u.createdAt,
        }));
      }),

    // Get client course progress & enrollments (requires 'view_progress' or admin)
    clientProgress: supportStaffProcedure
      .input(z.object({ userId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const isAdmin = !!(ctx.user.email && await db.getAdminByEmail(ctx.user.email));
        if (!isAdmin) {
          const canView = await db.hasAnyRole(ctx.user.id, ['view_progress']);
          if (!canView) throw new TRPCError({ code: 'FORBIDDEN', message: 'View progress permission required' });
        }
        const enrollmentsList = await db.getEnrollmentsByUserId(input.userId);
        // For each enrollment, get episode-level progress
        const result = [];
        for (const enr of enrollmentsList) {
          const epProgress = await db.getUserCourseProgress(input.userId, enr.courseId);
          result.push({ ...enr, episodeProgress: epProgress });
        }
        return result;
      }),

    // Get client subscriptions & keys (requires 'view_subscriptions' or admin)
    clientSubscriptions: supportStaffProcedure
      .input(z.object({ userId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const isAdmin = !!(ctx.user.email && await db.getAdminByEmail(ctx.user.email));
        if (!isAdmin) {
          const canView = await db.hasAnyRole(ctx.user.id, ['view_subscriptions']);
          if (!canView) throw new TRPCError({ code: 'FORBIDDEN', message: 'View subscriptions permission required' });
        }
        const lexai = await db.getActiveLexaiSubscription(input.userId);
        const recommendation = await db.getActiveRecommendationSubscription(input.userId);
        const enrollmentsList = await db.getEnrollmentsByUserId(input.userId);
        return {
          lexai: lexai ?? null,
          recommendation: recommendation ?? null,
          enrollments: enrollmentsList,
        };
      }),

    // Get client quiz progress (requires 'view_quizzes' or admin)
    clientQuizProgress: supportStaffProcedure
      .input(z.object({ userId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const isAdmin = !!(ctx.user.email && await db.getAdminByEmail(ctx.user.email));
        if (!isAdmin) {
          const canView = await db.hasAnyRole(ctx.user.id, ['view_quizzes']);
          if (!canView) throw new TRPCError({ code: 'FORBIDDEN', message: 'View quizzes permission required' });
        }
        // Get all quiz attempts for this user
        return db.getQuizAttemptsByUser(input.userId);
      }),

    // Get recommendation feed (requires 'view_recommendations' or admin)
    recommendationFeed: supportStaffProcedure
      .query(async ({ ctx }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const isAdmin = !!(ctx.user.email && await db.getAdminByEmail(ctx.user.email));
        if (!isAdmin) {
          const canView = await db.hasAnyRole(ctx.user.id, ['view_recommendations']);
          if (!canView) throw new TRPCError({ code: 'FORBIDDEN', message: 'View recommendations permission required' });
        }
        const access = await db.getUserRecommendationsAccess(ctx.user.id);
        const analystUserId = access.canPublish && !isAdmin ? ctx.user.id : undefined;
        const messages = await db.getRecommendationMessagesFeed(ctx.user.id, 100, analystUserId);
        return protectRecommendationAuthors(messages, ctx.user.id, isAdmin);
      }),

    // Get my staff permissions (support + analyst)
    myPermissions: supportStaffProcedure.query(async ({ ctx }) => {
      if (!ctx.user) return { isAdmin: false, isAnalyst: false, permissions: [] as string[] };
      const isAdmin = !!(ctx.user.email && await db.getAdminByEmail(ctx.user.email));
      if (isAdmin) {
        return {
          isAdmin: true,
          isAnalyst: true,
          permissions: ['support', 'lexai_support', 'analyst', 'analyst_duplicate_guard', 'client_lookup', 'view_progress', 'view_recommendations', 'view_subscriptions', 'view_quizzes', 'key_manager', 'manage_client_notifications'],
        };
      }
      const roles = await db.getUserRoles(ctx.user.id);
      const roleNames = roles.map(r => r.role);
      const access = await db.getUserRecommendationsAccess(ctx.user.id);
      return {
        isAdmin: false,
        isAnalyst: access.canPublish || roleNames.includes('analyst'),
        permissions: roleNames,
      };
    }),
  }),

  // =============================================
  // PACKAGES (public + admin)
  // =============================================
  packages: router({
    offerClock: publicProcedure.query(()=>commercialQuote(false)),
    // Public: list published packages
    list: publicProcedure.query(async () => {
      const [allPackages, live] = await Promise.all([db.getAllPackages(false), getLivePackageContext()]);
      return allPackages.filter((pkg) => isPublicStandardPackage(pkg) || (pkg.packageType === 'live' && live.availability.visible)).map(currentPackage);
    }),

    // Public: get single package by slug
    bySlug: publicProcedure
      .input(z.object({ slug: z.string() }))
      .query(async ({ input }) => {
        const pkg = await db.getPackageBySlug(input.slug);
        if (!pkg) throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' });
        if (pkg.packageType === 'live') {
          const { availability } = await getLivePackageContext();
          if (!availability.visible) throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' });
        } else if (!isPublicStandardPackage(pkg)) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' });
        }
        return currentPackage(pkg);
      }),

    // Public: get single package by id
    byId: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        const pkg = await db.getPackageById(input.id);
        if (!pkg) throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' });
        if (pkg.packageType === 'live') {
          const { availability } = await getLivePackageContext();
          if (!availability.visible) throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' });
        } else if (!isPublicStandardPackage(pkg)) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' });
        }
        return currentPackage(pkg);
      }),

    // Public: get courses in a package
    courses: publicProcedure
      .input(z.object({ packageId: z.number() }))
      .query(async ({ input }) => {
        const pkg = await db.getPackageById(input.packageId);
        if (!pkg) throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' });
        if (pkg.packageType === 'live') {
          const { availability } = await getLivePackageContext();
          if (!availability.visible) throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' });
        } else if (!isPublicStandardPackage(pkg)) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Package not found' });
        }
        return db.getPackageCourses(input.packageId);
      }),

    livePublicState: publicProcedure.query(async () => {
      const { pkg, config, availability } = await getLivePackageContext();
      if (!pkg || !availability.visible) return { visible: false, purchasable: false } as const;
      return {
        visible: true,
        purchasable: availability.purchasable,
        lifecycle: availability.lifecycle,
        slug: pkg.slug,
        nameEn: pkg.nameEn,
        nameAr: pkg.nameAr,
        descriptionEn: pkg.descriptionEn,
        descriptionAr: pkg.descriptionAr,
        price: pkg.price,
        currency: pkg.currency,
        registrationOpen: config.registrationOpen,
        cohortStatus: config.cohortStatus,
        sessionStartsAt: config.cohortStatus === 'not_started' ? null : config.sessionStartsAt,
        sessionEndsAt: config.cohortStatus === 'not_started' ? null : config.sessionEndsAt,
        recordingPolicy: config.recordingPolicy,
        prelaunchCtaAr: 'ترقبوا الحدث الأضخم هالسنة',
        activeLabelAr: 'بكج مؤقت ومحدود',
      } as const;
    }),

    liveAdminPreview: adminProcedure.query(async () => {
      const { pkg, courses, config, availability } = await getLivePackageContext();
      return { package: pkg, courses, config, availability };
    }),

    previewLiveConfig: adminProcedure
      .input(livePackageConfigInput.extend({ courseIds: z.array(z.number().int().positive()).default([]) }))
      .mutation(async ({ input }) => {
        const [current, allCourses] = await Promise.all([getLivePackageContext(), db.getAllCourses()]);
        const uniqueCourseIds = [...new Set(input.courseIds)];
        const selectedCourses = allCourses.filter(course => uniqueCourseIds.includes(course.id));
        if (selectedCourses.length !== uniqueCourseIds.length) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "One or more preview courses no longer exist." });
        }
        const proposedConfig = parseLivePackageConfig(
          {
            ...current.settings,
            ...Object.fromEntries(livePackageConfigUpdates(input)),
            [LIVE_PACKAGE_SETTING_KEYS.registrationOpen]: "true",
          },
          true,
        );
        const availability = getLivePackageAvailability({
          config: proposedConfig,
          packageRecord: current.pkg,
          assignedCourseCount: selectedCourses.length,
        });
        return {
          package: current.pkg,
          courses: selectedCourses.map(course => ({ id: course.id, titleEn: course.titleEn, titleAr: course.titleAr })),
          config: proposedConfig,
          availability,
          previewOnly: true as const,
          persisted: false as const,
        };
      }),

    updateLiveConfig: adminProcedure
      .input(livePackageConfigInput)
      .mutation(async ({ ctx, input }) => {
        const previous = await getLivePackageContext();
        const updates = livePackageConfigUpdates(input);
        const proposedConfig = parseLivePackageConfig(
          { ...previous.settings, ...Object.fromEntries(updates) },
          previous.config.deploymentEnabled,
        );
        const proposedAvailability = getLivePackageAvailability({
          config: proposedConfig,
          packageRecord: previous.pkg,
          assignedCourseCount: previous.courses.length,
        });
        const commercialTermsChanged = [
          'cohortKey',
          'recordingPolicy',
          'recordingAccessEndsAt',
        ].some((key) => previous.config[key as keyof typeof previous.config] !== proposedConfig[key as keyof typeof proposedConfig]);
        const scheduleChanged = previous.config.sessionStartsAt !== proposedConfig.sessionStartsAt
          || previous.config.sessionEndsAt !== proposedConfig.sessionEndsAt;
        if (commercialTermsChanged && previous.pkg && await db.hasLivePackageCommitments(previous.pkg.id)) {
          throw new TRPCError({ code: 'CONFLICT', message: 'Cohort and recording terms are locked after the first order or cohort content is created.' });
        }
        if (scheduleChanged && previous.pkg && (
          previous.config.cohortStatus !== 'not_started'
          || proposedConfig.cohortStatus !== 'not_started'
          || await db.hasLivePackageStarted(previous.pkg.id)
        )) {
          throw new TRPCError({ code: 'CONFLICT', message: 'Live cohort schedule is locked after the cohort or first session starts.' });
        }
        await db.setAdminSettings(updates.map(([key, value]) => ({ key, value })));
        await db.logAdminAction(ctx.admin.id, ctx.admin.id, 'update_live_package_config', {
          previous: previous.config,
          next: proposedConfig,
          deploymentEnabled: proposedConfig.deploymentEnabled,
        });
        return (await getLivePackageContext()).availability;
      }),

    setLiveRegistration: adminProcedure
      .input(z.object({ registrationOpen: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        const previous = await getLivePackageContext();
        if (input.registrationOpen && previous.availability.errors.length) {
          throw new TRPCError({
            code: 'PRECONDITION_FAILED',
            message: previous.availability.errors.join(' '),
          });
        }
        await db.setAdminSettings([{
          key: LIVE_PACKAGE_SETTING_KEYS.registrationOpen,
          value: String(input.registrationOpen),
        }]);
        await db.logAdminAction(ctx.admin.id, ctx.admin.id, 'set_live_package_registration', {
          previousValue: previous.config.registrationOpen,
          nextValue: input.registrationOpen,
          cohortStatus: previous.config.cohortStatus,
          changedAt: new Date().toISOString(),
        });
        return (await getLivePackageContext()).availability;
      }),

    // Admin: list all packages (including unpublished)
    adminList: adminProcedure.query(async () => {
      return db.getAllPackages(false);
    }),

    // Admin: create package
    create: adminProcedure
      .input(z.object({
        slug: z.string().min(1),
        nameEn: z.string().min(1),
        nameAr: z.string().min(1),
        descriptionEn: z.string().optional(),
        descriptionAr: z.string().optional(),
        price: z.number().min(0),
        currency: z.string().default('USD'),
        renewalPrice: z.number().optional(),
        renewalPeriodDays: z.number().optional(),
        renewalDescription: z.string().optional(),
        includesLexai: z.union([z.boolean(), z.number().min(0).max(1)]).default(0),
        includesRecommendations: z.union([z.boolean(), z.number().min(0).max(1)]).default(0),
        includesSupport: z.union([z.boolean(), z.number().min(0).max(1)]).default(0),
        includesPdf: z.union([z.boolean(), z.number().min(0).max(1)]).default(0),
        durationDays: z.number().optional(),
        isLifetime: z.union([z.boolean(), z.number().min(0).max(1)]).default(1),
        isPublished: z.union([z.boolean(), z.number().min(0).max(1)]).default(0),
        displayOrder: z.number().default(0),
        thumbnailUrl: z.string().optional(),
        upgradePrice: z.number().optional(),
      }))
      .mutation(async ({ input }) => {
        return db.createPackage({
          ...input,
          includesLexai: Boolean(input.includesLexai),
          includesRecommendations: Boolean(input.includesRecommendations),
          includesSupport: Boolean(input.includesSupport),
          includesPdf: Boolean(input.includesPdf),
          isLifetime: Boolean(input.isLifetime),
          isPublished: Boolean(input.isPublished),
        });
      }),

    // Admin: update package
    update: adminProcedure
      .input(z.object({
        id: z.number(),
        slug: z.string().optional(),
        nameEn: z.string().optional(),
        nameAr: z.string().optional(),
        descriptionEn: z.string().optional(),
        descriptionAr: z.string().optional(),
        price: z.number().optional(),
        currency: z.string().optional(),
        renewalPrice: z.number().optional(),
        renewalPeriodDays: z.number().optional(),
        renewalDescription: z.string().optional(),
        includesLexai: z.union([z.boolean(), z.number().min(0).max(1)]).optional(),
        includesRecommendations: z.union([z.boolean(), z.number().min(0).max(1)]).optional(),
        includesSupport: z.union([z.boolean(), z.number().min(0).max(1)]).optional(),
        includesPdf: z.union([z.boolean(), z.number().min(0).max(1)]).optional(),
        durationDays: z.number().optional(),
        isLifetime: z.union([z.boolean(), z.number().min(0).max(1)]).optional(),
        isPublished: z.union([z.boolean(), z.number().min(0).max(1)]).optional(),
        displayOrder: z.number().optional(),
        thumbnailUrl: z.string().optional(),
        upgradePrice: z.number().optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        const existingPackage = await db.getPackageById(id);
        if (existingPackage?.packageType === 'live') {
          const forbiddenFields = ['slug', 'price', 'currency', 'renewalPrice', 'renewalPeriodDays', 'includesLexai', 'includesRecommendations', 'includesSupport', 'includesPdf', 'durationDays', 'isLifetime', 'isPublished', 'upgradePrice'];
          if (forbiddenFields.some((field) => Object.prototype.hasOwnProperty.call(data, field))) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Use the Live Package control room for lifecycle changes; commercial and entitlement invariants are locked.' });
          }
        }
        const updateData: Record<string, unknown> = { ...data };
        if (data.includesLexai !== undefined) updateData.includesLexai = Boolean(data.includesLexai);
        if (data.includesRecommendations !== undefined) updateData.includesRecommendations = Boolean(data.includesRecommendations);
        if (data.includesSupport !== undefined) updateData.includesSupport = Boolean(data.includesSupport);
        if (data.includesPdf !== undefined) updateData.includesPdf = Boolean(data.includesPdf);
        if (data.isLifetime !== undefined) updateData.isLifetime = Boolean(data.isLifetime);
        if (data.isPublished !== undefined) updateData.isPublished = Boolean(data.isPublished);
        return db.updatePackage(id, updateData);
      }),

    // Admin: delete package
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        const pkg = await db.getPackageById(input.id);
        if (pkg?.packageType === 'live') {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'The Live package is a managed product and cannot be deleted.' });
        }
        return db.deletePackage(input.id);
      }),

    // Admin: set courses for a package
    setCourses: adminProcedure
      .input(z.object({
        packageId: z.number(),
        courseIds: z.array(z.number().int().positive()).max(100),
      }))
      .mutation(async ({ ctx, input }) => {
        const pkg = await db.getPackageById(input.packageId);
        if (pkg?.packageType === 'live' && input.courseIds.length < 1) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Live Package must keep at least one course entitlement.' });
        }
        if (new Set(input.courseIds).size !== input.courseIds.length) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Course assignments must be unique.' });
        }
        const assignedCourses = await Promise.all(input.courseIds.map((courseId) => db.getCourseById(courseId)));
        if (assignedCourses.some((course) => !course)) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'One or more assigned courses do not exist.' });
        }
        await db.setPackageCourses(input.packageId, input.courseIds);
        return { success: true };
      }),
  }),

  // =============================================
  // LIVE PACKAGE (separate cohort entitlement)
  // =============================================
  livePackage: router({
    recordingPlayback: protectedProcedure
      .input(z.object({ recordingId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const admin = ctx.user.email ? await db.getAdminByEmail(ctx.user.email) : null;
        const canPreviewDraft = Boolean(admin)
          || (ctx.user.id > 0 && await db.hasAnyRole(ctx.user.id, ['live_recording_publisher']));
        const recording = canPreviewDraft
          ? await db.getLivePackageRecordingForAdmin(input.recordingId)
          : await db.getLivePackageRecordingForUser(input.recordingId, ctx.user.id);
        if (!recording) throw new TRPCError({ code: 'NOT_FOUND', message: 'Recording not found.' });
        const token = await generateLiveRecordingPlaybackToken(input.recordingId);
        return {
          streamPath: `/api/live-package-recordings/${input.recordingId}/stream?token=${encodeURIComponent(token)}`,
        };
      }),
    myPurchaseQuote: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      const context = await getLivePackageContext();
      if (!context.pkg || !context.availability.visible) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Live package not found.' });
      }
      const [quote, entitlement] = await Promise.all([
        db.getLivePackagePurchaseQuote(ctx.user.id),
        db.getAnyLivePackageEntitlement(ctx.user.id, context.config.cohortKey),
      ]);
      return {
        ...quote,
        alreadyOwned: Boolean(entitlement),
        registrationOpen: context.config.registrationOpen,
        cohortStatus: context.config.cohortStatus,
      };
    }),
    myWorkspace: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      const entitlement = await db.getLivePackageEntitlement(ctx.user.id);
      if (!entitlement) return { hasAccess: false, entitlement: null, sessions: [], recordings: [] };
      const [sessions, recordings] = await Promise.all([
        db.listLivePackageSessions(entitlement.packageId, entitlement.cohortKey),
        db.listLivePackageRecordings(ctx.user.id),
      ]);
      const context = await getLivePackageContext();
      const scheduleStartsAt = context.config.sessionStartsAt || entitlement.sessionStartsAt;
      const scheduleEndsAt = context.config.sessionEndsAt || entitlement.sessionEndsAt;
      const now = Date.now();
      return {
        hasAccess: true,
        cohortStatus: context.config.cohortStatus,
        entitlement: {
          cohortKey: entitlement.cohortKey,
          sessionStartsAt: scheduleStartsAt,
          sessionEndsAt: scheduleEndsAt,
          liveAccessActive: context.config.cohortStatus === 'in_progress'
            && Boolean(scheduleStartsAt && scheduleEndsAt)
            && now >= Date.parse(scheduleStartsAt)
            && now <= Date.parse(scheduleEndsAt),
          recordingPolicy: entitlement.recordingPolicy,
          recordingAccessEndsAt: entitlement.recordingAccessEndsAt,
        },
        sessions,
        recordings,
      };
    }),

    joinSession: protectedProcedure
      .input(z.object({ sessionId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const context = await getLivePackageContext();
        if (context.config.cohortStatus !== 'in_progress') {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'The Live cohort is not currently in progress.' });
        }
        const session = await db.getLivePackageSessionJoinInfo(input.sessionId, ctx.user.id);
        if (!session) throw new TRPCError({ code: 'FORBIDDEN', message: 'An active Live entitlement is required.' });
        return session;
      }),

    adminWorkspace: adminOrRoleProcedure(['live_sessions_manager', 'live_notifications_manager', 'live_recording_uploader', 'live_recording_publisher']).query(async () => {
      const context = await getLivePackageContext();
      if (!context.pkg) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Apply the Live package migration first.' });
      const [sessions, recordings, stats, notificationJobs] = await Promise.all([
        db.listLivePackageSessionsAdmin(context.pkg.id, context.config.cohortKey),
        db.listLivePackageRecordingsAdmin(context.pkg.id, context.config.cohortKey),
        db.getLivePackageAdminStats(context.pkg.id),
        db.listLivePackageNotificationJobs(context.pkg.id, context.config.cohortKey),
      ]);
      return {
        package: context.pkg,
        courses: context.courses,
        config: context.config,
        availability: context.availability,
        sessions,
        recordings,
        notificationJobs,
        stats,
      };
    }),

    createSession: liveSessionManagerProcedure
      .input(z.object({
        sessionType: z.enum(['educational', 'trading_analysis']).default('educational'),
        titleEn: z.string().trim().max(200).optional().default(''),
        titleAr: z.string().trim().max(200).optional().default(''),
        descriptionEn: z.string().trim().max(2000).optional(),
        descriptionAr: z.string().trim().max(2000).optional(),
        startsAt: z.string().datetime(),
        endsAt: z.string().datetime(),
        zoomJoinUrl: z.string().url().max(2000),
      }))
      .mutation(async ({ ctx, input }) => {
        const normalizedInput = {
          ...input,
          titleEn: input.titleEn || (input.sessionType === 'trading_analysis' ? 'Live trading analysis' : 'Live educational session'),
          titleAr: input.titleAr || (input.sessionType === 'trading_analysis' ? 'جلسة تداول وتحليل مباشر' : 'جلسة تعليمية مباشرة'),
        };
        if (!isTrustedZoomJoinUrl(input.zoomJoinUrl)) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Use an HTTPS zoom.us meeting URL.' });
        if (Date.parse(input.startsAt) >= Date.parse(input.endsAt)) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Session end must be after its start.' });
        const context = await getLivePackageContext();
        if (!context.pkg) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Live package is not configured.' });
        if (context.config.sessionStartsAt && context.config.sessionEndsAt && (Date.parse(input.startsAt) < Date.parse(context.config.sessionStartsAt) || Date.parse(input.endsAt) > Date.parse(context.config.sessionEndsAt))) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Session must remain inside the configured Live cohort window.' });
        }
        const actorAdminId = ctx.admin?.id ?? ctx.user!.id;
        const session = await db.createLivePackageSession({
          ...normalizedInput,
          packageId: context.pkg.id,
          cohortKey: context.config.cohortKey,
          adminId: actorAdminId,
        });
        await db.recordLivePackageSessionAudit({
          sessionId: session.id,
          packageId: context.pkg.id,
          cohortKey: context.config.cohortKey,
          actorAdminId,
          action: 'create',
          after: { sessionType: session.sessionType, startsAt: session.startsAt, endsAt: session.endsAt, status: session.status },
        });
        if (ctx.admin) await db.logAdminAction(ctx.admin.id, ctx.admin.id, 'create_live_package_session', {
          sessionId: session.id,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          hasZoomJoinUrl: true,
        });
        return { ...session, zoomJoinUrl: '[protected]' };
      }),

    createSessions: liveSessionManagerProcedure
      .input(z.object({
        sessions: z.array(z.object({
          sessionType: z.enum(['educational', 'trading_analysis']),
          titleEn: z.string().trim().max(200).optional().default(''),
          titleAr: z.string().trim().max(200).optional().default(''),
          descriptionEn: z.string().trim().max(2000).optional(),
          descriptionAr: z.string().trim().max(2000).optional(),
          startsAt: z.string().datetime(),
          endsAt: z.string().datetime(),
          zoomJoinUrl: z.string().url().max(2000),
        })).min(1).max(40),
      }))
      .mutation(async ({ ctx, input }) => {
        const normalizedSessions = input.sessions.map((session) => ({
          ...session,
          titleEn: session.titleEn || (session.sessionType === 'trading_analysis' ? 'Live trading analysis' : 'Live educational session'),
          titleAr: session.titleAr || (session.sessionType === 'trading_analysis' ? 'جلسة تداول وتحليل مباشر' : 'جلسة تعليمية مباشرة'),
        }));
        const created = [];
        for (const session of normalizedSessions) {
          if (!isTrustedZoomJoinUrl(session.zoomJoinUrl)) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Use HTTPS zoom.us meeting URLs.' });
          if (Date.parse(session.startsAt) >= Date.parse(session.endsAt)) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Session end must be after its start.' });
        }
        const context = await getLivePackageContext();
        if (!context.pkg) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Live package is not configured.' });
        for (const session of normalizedSessions) {
          if (context.config.sessionStartsAt && context.config.sessionEndsAt && (Date.parse(session.startsAt) < Date.parse(context.config.sessionStartsAt) || Date.parse(session.endsAt) > Date.parse(context.config.sessionEndsAt))) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Sessions must remain inside the configured Live cohort window.' });
          }
        }
        db.assertLivePackageSessionBatchSlotsAvailable(normalizedSessions);
        for (const session of normalizedSessions) {
          await db.assertLivePackageSessionSlotAvailable({
            packageId: context.pkg.id,
            cohortKey: context.config.cohortKey,
            startsAt: session.startsAt,
            endsAt: session.endsAt,
          });
        }
        const actorAdminId = ctx.admin?.id ?? ctx.user!.id;
        const recurrenceKey = `recurrence:${Date.now()}:${crypto.randomUUID()}`;
        for (const session of normalizedSessions) {
          const row = await db.createLivePackageSession({
            ...session,
            packageId: context.pkg.id,
            cohortKey: context.config.cohortKey,
            recurrenceKey,
            adminId: actorAdminId,
          });
          await db.recordLivePackageSessionAudit({
            sessionId: row.id,
            packageId: context.pkg.id,
            cohortKey: context.config.cohortKey,
            actorAdminId,
            action: 'create',
            after: { sessionType: row.sessionType, startsAt: row.startsAt, endsAt: row.endsAt, status: row.status, recurrenceKey },
          });
          created.push({ ...row, zoomJoinUrl: '[protected]' });
        }
        if (ctx.admin) await db.logAdminAction(ctx.admin.id, ctx.admin.id, 'create_live_package_session_recurrence', {
          recurrenceKey,
          count: created.length,
        });
        return { count: created.length, sessions: created };
      }),

    updateSession: liveSessionManagerProcedure
      .input(z.object({
        id: z.number().int().positive(),
        sessionType: z.enum(['educational', 'trading_analysis']).optional(),
        titleEn: z.string().trim().min(1).max(200).optional(),
        titleAr: z.string().trim().min(1).max(200).optional(),
        descriptionEn: z.string().trim().max(2000).nullable().optional(),
        descriptionAr: z.string().trim().max(2000).nullable().optional(),
        startsAt: z.string().datetime().optional(),
        endsAt: z.string().datetime().optional(),
        zoomJoinUrl: z.string().url().max(2000).optional(),
        status: z.enum(['scheduled', 'cancelled', 'completed']).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (input.zoomJoinUrl && !isTrustedZoomJoinUrl(input.zoomJoinUrl)) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Use an HTTPS zoom.us meeting URL.' });
        if (input.startsAt && input.endsAt && Date.parse(input.startsAt) >= Date.parse(input.endsAt)) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Session end must be after its start.' });
        const session = await db.updateLivePackageSession({ ...input, adminId: ctx.admin?.id ?? ctx.user!.id });
        if (!session) throw new TRPCError({ code: 'NOT_FOUND', message: 'Session not found.' });
        if (ctx.admin) await db.logAdminAction(ctx.admin.id, ctx.admin.id, 'update_live_package_session', {
          sessionId: input.id,
          fields: Object.keys(input).filter((key) => key !== 'zoomJoinUrl' && key !== 'id'),
          zoomJoinUrlChanged: input.zoomJoinUrl !== undefined,
        });
        return { ...session, zoomJoinUrl: '[protected]' };
      }),

    uploadRecording: liveRecordingUploadProcedure
      .input(z.object({
        sessionId: z.number().int().positive().nullable().optional(),
        titleEn: z.string().trim().max(200).optional().default(''),
        titleAr: z.string().trim().max(200).optional().default(''),
        descriptionEn: z.string().trim().max(2000).optional(),
        descriptionAr: z.string().trim().max(2000).optional(),
        fileName: z.string().trim().min(1).max(255),
        contentType: z.enum(['video/mp4', 'video/webm']),
        fileData: z.string().max(70_000_000),
      }))
      .mutation(async ({ ctx, input }) => {
        const env = getWorkerEnv();
        if (!env?.VIDEOS_BUCKET) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Protected storage is not configured.' });
        const buffer = Buffer.from(input.fileData, 'base64');
        if (!buffer.length || buffer.length > 50 * 1024 * 1024) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Recording must be between 1 byte and 50 MB.' });
        const context = await getLivePackageContext();
        if (!context.pkg) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Live package is not configured.' });
        const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
        const defaultTitle = input.fileName.replace(/\.[^.]+$/, '').trim().slice(0, 200) || 'Live recording';
        const objectKey = `protected/live-package/${context.config.cohortKey}/${Date.now()}-${safeName}`;
        await storagePutR2(env.VIDEOS_BUCKET, objectKey, buffer, input.contentType);
        const recording = await db.createLivePackageRecording({
          packageId: context.pkg.id,
          cohortKey: context.config.cohortKey,
          sessionId: input.sessionId,
          titleEn: input.titleEn || input.titleAr || defaultTitle,
          titleAr: input.titleAr || input.titleEn || defaultTitle,
          descriptionEn: input.descriptionEn,
          descriptionAr: input.descriptionAr,
          objectKey,
          originalFileName: input.fileName,
          mimeType: input.contentType,
          fileSizeBytes: buffer.length,
          adminId: ctx.admin?.id ?? ctx.user!.id,
        });
        if (ctx.admin) await db.logAdminAction(ctx.admin.id, ctx.admin.id, 'upload_live_package_recording', {
          recordingId: recording.id,
          sessionId: input.sessionId ?? null,
          fileSizeBytes: buffer.length,
          mimeType: input.contentType,
        });
        return { id: recording.id, isPublished: recording.isPublished };
      }),

    updateRecording: liveRecordingPublishProcedure
      .input(z.object({
        id: z.number().int().positive(),
        isPublished: z.boolean().optional(),
        sortOrder: z.number().int().min(0).optional(),
        titleEn: z.string().trim().min(1).max(200).optional(),
        titleAr: z.string().trim().min(1).max(200).optional(),
        descriptionEn: z.string().trim().max(2000).nullable().optional(),
        descriptionAr: z.string().trim().max(2000).nullable().optional(),
        sessionId: z.number().int().positive().nullable().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const recording = await db.updateLivePackageRecording({ ...input, adminId: ctx.admin?.id ?? ctx.user!.id });
        if (!recording) throw new TRPCError({ code: 'NOT_FOUND', message: 'Recording not found.' });
        if (ctx.admin) await db.logAdminAction(ctx.admin.id, ctx.admin.id, 'update_live_package_recording', input);
        return recording;
      }),

    previewNotification: liveNotificationManagerProcedure
      .input(z.object({
        sessionId: z.number().int().positive(),
      }))
      .query(async ({ input }) => {
        const context = await getLivePackageContext();
        if (!context.pkg) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Live package is not configured.' });
        const session = await db.getLivePackageSessionById(input.sessionId);
        if (!session || session.packageId !== context.pkg.id || session.cohortKey !== context.config.cohortKey) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Session not found.' });
        }
        const recipients = await db.listLivePackageNotificationRecipients(context.pkg.id, context.config.cohortKey);
        const academyTime = formatAcademyDateTime(session.startsAt, 'en');
        const subject = `Live session reminder: ${session.titleEn}`;
        const bodyText = `Live Package session: ${session.titleEn}\nTime: ${academyTime} ${ACADEMY_TIME_LABEL_EN}\nJoin Zoom: ${session.zoomJoinUrl}\n\nThis message is sent with recipients hidden in BCC.`;
        return { recipientCount: recipients.length, subject, bodyText };
      }),

    scheduleNotification: liveNotificationManagerProcedure
      .input(z.object({
        sessionId: z.number().int().positive(),
        mode: z.enum(['now', 'after_hours', 'at']),
        afterHours: z.number().int().min(1).max(168).optional(),
        scheduledFor: z.string().datetime().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const context = await getLivePackageContext();
        if (!context.pkg) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Live package is not configured.' });
        const session = await db.getLivePackageSessionById(input.sessionId);
        if (!session || session.packageId !== context.pkg.id || session.cohortKey !== context.config.cohortKey) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Session not found.' });
        }
        const recipients = await db.listLivePackageNotificationRecipients(context.pkg.id, context.config.cohortKey);
        const now = Date.now();
        const scheduledFor = input.mode === 'now'
          ? new Date(now).toISOString()
          : input.mode === 'after_hours'
            ? new Date(now + (input.afterHours ?? 1) * 60 * 60 * 1000).toISOString()
            : input.scheduledFor;
        if (!scheduledFor || Date.parse(scheduledFor) < now - 60_000) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Choose a valid notification time.' });
        }
        const academyTime = formatAcademyDateTime(session.startsAt, 'en');
        const subject = `Live session reminder: ${session.titleEn}`;
        const bodyText = `Live Package session: ${session.titleEn}\nTime: ${academyTime} ${ACADEMY_TIME_LABEL_EN}\nJoin Zoom: ${session.zoomJoinUrl}\n\nRecipients are resolved at dispatch time and hidden in BCC.`;
        const job = await db.createLivePackageNotificationJob({
          sessionId: session.id,
          packageId: context.pkg.id,
          cohortKey: context.config.cohortKey,
          subject,
          bodyText,
          scheduledFor,
          adminId: ctx.admin?.id ?? ctx.user!.id,
          previewRecipientCount: recipients.length,
        });
        return job;
      }),

    cancelNotification: liveNotificationManagerProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const job = await db.cancelLivePackageNotificationJob(input.id, ctx.admin?.id ?? ctx.user!.id);
        if (!job) throw new TRPCError({ code: 'NOT_FOUND', message: 'Queued notification not found or already dispatched.' });
        return job;
      }),

    grantComplimentaryAccess: adminProcedure
      .input(z.object({ userId: z.number().int().positive(), reason: z.string().trim().min(10).max(1000) }))
      .mutation(async ({ ctx, input }) => {
        const context = await getLivePackageContext();
        if (!context.pkg) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Live package is not configured.' });
        if (await db.getAnyLivePackageEntitlement(input.userId, context.config.cohortKey)) {
          throw new TRPCError({ code: 'CONFLICT', message: 'This user already has Live Package history for the cohort.' });
        }
        const entitlement = await db.fulfillLivePackageEntitlement({
          userId: input.userId,
          packageId: context.pkg.id,
          accessSource: 'complimentary',
          grantReason: input.reason,
          grantedByAdminId: ctx.admin.id,
        });
        await db.logAdminAction(ctx.admin.id, input.userId, 'grant_live_package_complimentary_access', {
          entitlementId: entitlement.id,
          cohortKey: context.config.cohortKey,
          reason: input.reason,
        });
        return entitlement;
      }),
  }),

  // =============================================
  // ORDERS
  // =============================================
  orders: router({
    approvalReview: adminOrRoleProcedure(['key_manager','finance_manager','support'])
      .input(z.object({orderId:z.number().int().positive()}).strict())
      .query(async({input})=>orderReviewOperation(async()=>{
        const client=(await db.getDb())?.$client;if(!client)throw Error('Database unavailable');
        return (await readOrderApprovalReview(client,input.orderId)).review;
      })),
    paidCancellationReview: adminProcedure.input(paidCancellationFields)
      .query(async({ctx,input})=>orderReviewOperation(async()=>{
        const client=(await db.getDb())?.$client;if(!client)throw Error('Database unavailable');
        return (await readPaidCancellation(client,input,{adminId:ctx.admin.id,financeOwner:await db.isFinanceOwnerAdmin(ctx.admin.id)})).review;
      })),
    cancelPaid: adminProcedure.input(paidCancellationFields.extend({version:z.string().regex(/^[a-f0-9]{64}$/),
      confirmed:z.literal(true),lockedPeriodConfirmed:z.boolean().optional()}).strict())
      .mutation(async({ctx,input})=>orderReviewOperation(async()=>{
        const client=(await db.getDb())?.$client;if(!client)throw Error('Database unavailable');
        return applyPaidCancellation(client,input,{adminId:ctx.admin.id,financeOwner:await db.isFinanceOwnerAdmin(ctx.admin.id)});
      })),
    requestCancellation: adminOrRoleProcedure(['support','key_manager','finance_manager'])
      .input(z.object({orderId:z.number().int().positive(),comment:z.string().trim().min(5).max(1000)}).strict())
      .mutation(async({ctx,input})=>orderReviewOperation(async()=>{
        const client=(await db.getDb())?.$client;if(!client)throw Error('Database unavailable');
        return requestPaidCancellation(client,input.orderId,input.comment,{type:ctx.admin?'admin':'staff',id:ctx.admin?.id??ctx.user.id});
      })),
    cancellationRequests: adminOrRoleProcedure(['support','key_manager','finance_manager'])
      .input(z.object({beforeId:z.number().int().positive().optional()}).strict())
      .query(async({input})=>orderReviewOperation(async()=>{
        const client=(await db.getDb())?.$client;if(!client)throw Error('Database unavailable');
        const rows=await client.prepare(`SELECT id,order_id,comment,created_at FROM order_cancellation_requests WHERE status='pending'
          ${input.beforeId?'AND id<?':''} ORDER BY id DESC LIMIT 11`).bind(...(input.beforeId?[input.beforeId]:[])).all<{id:number;order_id:number;comment:string;created_at:string}>();
        if(!rows.success)throw Error('Request list unavailable');
        return {items:rows.results.slice(0,10),nextCursor:rows.results.length>10?rows.results[9].id:null};
      })),
    cancelUnpaid: adminOrRoleProcedure(['support','key_manager','finance_manager'])
      .input(z.object({orderId:z.number().int().positive(),reason:z.string().trim().min(5).max(500),confirmed:z.literal(true),version:orderCancellationVersion}).strict())
      .mutation(async({ctx,input})=>orderReviewOperation(async()=>{
        const {client,authority}=await orderCancellationContext(ctx);
        return cancelReviewedUnpaidOrder(client,{...input,authority:{...authority,operational:authority.operational||await db.hasAnyRole(ctx.user.id,['support'])},
          actorType:ctx.admin?'admin':'staff',actorId:ctx.admin?.id??ctx.user.id});
      })),
    // User: create order (checkout)
    create: protectedProcedure
      .input(z.object({
        items: z.array(z.object({
          itemType: z.enum(['package']),
          packageId: z.number().int().positive(),
          courseId: z.number().optional(),
        })).min(1).max(1),
        paymentMethod: z.literal('bank_transfer'),
        isGift: z.boolean().default(false),
        giftEmail: z.string().max(320).optional(),
        giftMessage: z.string().max(2000).optional(),
        notes: z.string().max(2000).optional(),
        couponCode: z.string().max(50).optional(),
        checkoutIntentKey: checkoutIntentKeyInput,
        expectedQuote: z.object({ grossSubtotalMinor: z.number().int().nonnegative(), grossDiscountMinor: z.number().int().nonnegative(), currency: z.enum(['USD', 'ILS']), vatRate: z.number().int().min(0).max(100) }).optional(),
        termsAcceptedAt: z.string().optional(),
        termsAcceptedVersion: z.string().optional(),
      }).superRefine((input, ctx) => {
        if (input.isGift && !isValidEmail(normalizeEmailAddress(input.giftEmail ?? ''))) {
          ctx.addIssue({
            code: 'custom',
            path: ['giftEmail'],
            message: 'A valid gift recipient email is required',
          });
        }
      }))
      .mutation(async ({ input, ctx }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        if (!input.termsAcceptedAt || !isAcceptedCheckoutTermsVersion(input.termsAcceptedVersion)) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Terms acceptance is required' });
        }
        await db.requireCurrentLegalDocumentRegistry();
        const intent = await checkoutIntentForUser(ctx.user.id, 'package', input);
        const resumed = await checkoutOperation(() => db.getCheckoutIntentOrder(intent));
        if (resumed) return { ...resumed, checkoutIntentReused: true };
        const termsAcceptedAt = new Date().toISOString();
        const termsAcceptedIpAddress = getRequestIp(ctx.req) || null;
        const termsAcceptedUserAgent = getRequestUserAgent(ctx.req) || null;

        if (input.items.length !== 1 || !input.items[0]?.packageId) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Checkout supports one package per order.' });
        }

        // Calculate totals in the package's native minor currency unit.
        let subtotal = 0;
        let orderCurrency: 'USD' | 'ILS' = 'USD';
        let liveUpgradeFromPackageId: number | null = null;
        let liveIsAddon = false;
        let containsLivePackage = false;
        const resolvedItems: Array<{ itemType: string; packageId?: number; courseId?: number; price: number; currency: string; packageSlug: string; packageName: string }> = [];

        for (const item of input.items) {
          if (item.itemType === 'package' && item.packageId) {
            const original = await db.getPackageById(item.packageId);
            const pkg = original && currentPackage(original);
            if (!pkg) throw new TRPCError({ code: 'NOT_FOUND', message: `Package ${item.packageId} not found` });
            let itemPrice = pkg.price;
            if (pkg.packageType === 'live') {
              containsLivePackage = true;
              const { availability } = await getLivePackageContext();
              if (!availability.purchasable) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Live package sales are not open.' });
              if (input.isGift) {
                throw new TRPCError({ code: 'BAD_REQUEST', message: 'Live Package gift checkout is not supported because subscriber eligibility must be verified on the purchasing account.' });
              }
              if (ctx.user.isStaff) throw new TRPCError({ code: 'FORBIDDEN', message: 'Staff Live access requires an explicit complimentary admin grant.' });
              if (await db.getAnyLivePackageEntitlement(ctx.user.id)) {
                throw new TRPCError({ code: 'CONFLICT', message: 'This account already has Live Package history for this cohort.' });
              }
              if (await db.hasLivePackageOrderForRecipient({
                packageId: pkg.id,
                purchaserUserId: ctx.user.id,
                isGift: false,
              })) {
                throw new TRPCError({ code: 'CONFLICT', message: 'An active Live Package order already exists for this account.' });
              }
              const quote = await db.getLivePackagePurchaseQuote(ctx.user.id);
              itemPrice = quote.price;
              liveUpgradeFromPackageId = quote.upgradeFromPackageId;
              liveIsAddon = quote.tier !== 'newSubscriber';
            } else if (!isPublicStandardPackage(pkg)) {
              throw new TRPCError({ code: 'NOT_FOUND', message: `Package ${item.packageId} not found` });
            }
            if (pkg.slug === 'comprehensive' && !input.isGift) {
              const offer = await db.checkUpgradeEligibility(ctx.user.id, pkg.id);
              if (offer?.isUpgrade === false && offer.pendingOrderId) {
                const existingOrder = await db.getOrderById(offer.pendingOrderId);
                if (existingOrder && !input.checkoutIntentKey?.startsWith('new:')) return { ...await checkoutOperation(() => db.registerCheckoutIntentOrder(intent, existingOrder.id)), checkoutIntentReused: true };
              }
            }
            if (pkg.currency !== 'USD' && pkg.currency !== 'ILS') {
              throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Unsupported package currency.' });
            }
            orderCurrency = pkg.currency;
            subtotal += itemPrice;
            resolvedItems.push({ itemType: 'package', packageId: item.packageId, price: itemPrice, currency: pkg.currency, packageSlug: pkg.slug, packageName: pkg.nameEn || pkg.nameAr || 'Package' });
          }
        }

        // Apply coupon discount
        let grossDiscount = 0;
        let appliedCouponRow: NonNullable<Awaited<ReturnType<typeof db.getCouponByCode>>> | undefined;
        if (input.couponCode) {
          if ((new Date().toISOString()>=offerStart&&resolvedItems.some(i=>i.packageSlug==='comprehensive')) || orderCurrency !== 'USD') {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Coupons are not configured for this package currency.' });
          }
          const coupon = await db.getCouponByCode(input.couponCode);
          if (!coupon) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Coupon not found. Remove it or apply a valid code.' });
          const validation = db.validateCoupon(coupon, subtotal, resolvedItems[0]?.packageId);
          if (!validation.valid) throw new TRPCError({ code: 'BAD_REQUEST', message: validation.error || 'Coupon is unavailable.' });
          grossDiscount = db.calculateDiscount(coupon, subtotal);
          appliedCouponRow = coupon;
        }

        const { grossSubtotalMinor, grossDiscountMinor, formatVersion, ...invoice } = getCheckoutInvoiceAmounts(subtotal, grossDiscount);
        const { totalAmount } = invoice;
        if (input.expectedQuote && (input.expectedQuote.grossSubtotalMinor !== grossSubtotalMinor || input.expectedQuote.grossDiscountMinor !== grossDiscountMinor || input.expectedQuote.currency !== orderCurrency || input.expectedQuote.vatRate !== invoice.vatRate)) {
          throw new TRPCError({ code: 'CONFLICT', message: 'The checkout price or coupon changed. Refresh the price, recheck your coupon and review the total before submitting.' });
        }

        // Re-read the manual switch at the write boundary. A checkout page that
        // was opened earlier cannot create an order after an admin closes registration.
        if (containsLivePackage && !(await getLivePackageContext()).availability.purchasable) {
          throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Live package registration was closed before the order was created.' });
        }

        const now = new Date().toISOString(), item = resolvedItems[0];
        if(item?.packageSlug==='comprehensive' && now>=offerStart && (subtotal!==commercialQuote(false,now).amount || !input.expectedQuote))
          throw new TRPCError({code:'CONFLICT',message:'Refresh and confirm the current Comprehensive quote.'});
        if (!item) throw new TRPCError({ code: 'BAD_REQUEST', message: 'A valid package is required.' });
        const saved = await checkoutOperation(() => db.createCheckoutOrder({ intent, order: {
          userId: ctx.user.id,
          status: 'pending',
          ...invoice,
          currency: orderCurrency,
          paymentMethod: input.paymentMethod,
          isGift: input.isGift,
          giftEmail: input.isGift ? normalizeEmailAddress(input.giftEmail ?? '') : null,
          giftMessage: input.isGift ? input.giftMessage?.trim() || null : null,
          notes: input.notes?.trim() || null,
          isUpgrade: liveIsAddon,
          upgradeFromPackageId: liveUpgradeFromPackageId,
          transactionPurpose: liveIsAddon ? 'upgrade' : 'new_sale',
          termsAcceptedAt,
          termsAcceptedVersion: CURRENT_TERMS_VERSION,
          termsAcceptedIpAddress,
          termsAcceptedUserAgent,
          createdAt: now,
          updatedAt: now,
        }, item: {
            itemType: item.itemType,
            packageId: item.packageId || null,
            courseId: null,
            priceAtPurchase: item.price,
            currency: item.currency,
            transactionPurpose: liveIsAddon ? 'upgrade' : 'new_sale',
          }, pricing: grossDiscountMinor > 0 ? { grossSubtotalMinor, grossDiscountMinor, formatVersion, createdAt: now } : undefined,
          coupon: appliedCouponRow,
        }));
        const order = saved.order;
        if (saved.idempotent) return { ...order, checkoutIntentReused: true };
        const packageName = item.packageName, packageSlug = item.packageSlug;

        // In Workers, detached promises can be dropped before the provider call completes.
        const totalUsd = orderCurrency === 'USD' ? totalAmount / 100 : null;
        const totalIls = getOrderDisplayTotalIls({
          totalAmount,
          currency: orderCurrency,
          packageSlug,
        });
        const totalIlsEn = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'ILS' }).format(totalIls);
        const totalIlsAr = new Intl.NumberFormat('ar-IL', { style: 'currency', currency: 'ILS' }).format(totalIls);
        const [orderEmailResult, adminOrderEmailResult] = await Promise.allSettled([
          sendOrderConfirmationEmail(ctx.user.email, {
            orderId: order.id, packageName, totalIls, paymentMethod: input.paymentMethod, comprehensive:packageSlug==='comprehensive',
          }),
          sendAdminNewOrderNotification({
            orderId: order.id, userEmail: ctx.user.email, packageName, totalIls, paymentMethod: input.paymentMethod,
          }),
        ]);

        if (orderEmailResult.status === 'rejected') {
          logger.warn('[ORDER_EMAIL] Failed to send order confirmation', {
            orderId: order.id,
            error: orderEmailResult.reason instanceof Error ? orderEmailResult.reason.message : String(orderEmailResult.reason),
          });
        }
        if (adminOrderEmailResult.status === 'rejected') {
          logger.warn('[ORDER_EMAIL] Failed to send admin new order notification', {
            orderId: order.id,
            error: adminOrderEmailResult.reason instanceof Error ? adminOrderEmailResult.reason.message : String(adminOrderEmailResult.reason),
          });
        }

        // Notify admin/key_manager staff of new order
        await db.notifyStaffByEvent('new_order', {
          titleEn: `New order #${order.id} — ${packageName} (${totalIlsEn})`,
          titleAr: `طلب جديد #${order.id} — ${packageName} (${totalIlsAr})`,
          contentEn: `${ctx.user.email} placed a bank transfer order.`,
          contentAr: `${ctx.user.email} قام بتقديم طلب حوالة بنكية.`,
          metadata: { orderId: order.id, userId: ctx.user.id, packageName, totalUsd, totalIls },
        }).catch(() => logger.warn('[ORDER_NOTIFICATION] Request saved; staff notification needs follow-up', { orderId: order.id, stage: 'staff_notification' }));

        return { ...order, checkoutIntentReused: false };
      }),

    myRenewalCredit: protectedProcedure.query(async ({ ctx }) => ({
      currency: 'ILS' as const,
      amountIlsMinor: (await getRenewalCreditBalances([ctx.user.id])).get(ctx.user.id) ?? 0,
    })),

    // User: get my orders
    myOrders: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      const orders = await db.getUserOrders(ctx.user.id);
      const packageItems = await db.getOrderPackageConfigurationSummaries(orders.map((order) => order.id));
      return orders.map((order) => attachOrderDisplayPricing(
        order,
        packageItems.filter((item) => item.orderId === order.id),
      ));
    }),

    // User: get order details
    byId: protectedProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input, ctx }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const order = await db.getOrderById(input.id);
        if (!order) throw new TRPCError({ code: 'NOT_FOUND' });
        // Only allow order owner or admin to see the order
        if (order.userId !== ctx.user.id) {
          const admin = ctx.user.email ? await db.getAdminByEmail(ctx.user.email) : null;
          if (!admin) throw new TRPCError({ code: 'FORBIDDEN' });
        }
        const items = await db.getOrderItems(input.id);
        const activationKeys = await db.getOrderActivationKeys(input.id);
        const packageItems = await db.getOrderPackageConfigurationSummaries([input.id]);
        const fulfillmentRows = await db.getOrderKeyFulfillmentRows([input.id]);
        return { ...attachOrderDisplayPricing(order, packageItems), items, activationKeys,
          fulfillment: describeOrderKeyFulfillment({ status: order.status, transactionPurpose: order.transactionPurpose,
            packageIds: [...new Set(packageItems.map(item => item.packageId))], rows: fulfillmentRows }) };
      }),

    // User: upload payment proof (bank transfer)
    uploadProof: protectedProcedure
      .input(z.object({
        orderId: z.number(),
        paymentProofUrl: z.string().url(),
        paymentReference: z.string().optional(),
      }))
      .mutation(async () => {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Legacy payment-proof linking is disabled. Upload through the authenticated order page.',
        });
      }),

    adminPage: adminOrRoleProcedure(['key_manager','finance_manager','support'])
      .input(z.object({viewerId:z.number().int(),accessVersion:z.enum(['evidence','support']),status:z.enum(['outstanding','pending','awaiting_confirmation','paid','completed','cancelled','refunded']).optional(),search:z.string().trim().max(200).default(''),page:z.number().int().min(1).max(1_000_000).default(1),pageSize:z.union([z.literal(10),z.literal(25),z.literal(50)]).default(10)}).strict())
      .query(async ({ctx,input})=>{
        const canReadRequestEvidence=!!ctx.admin||await db.hasAnyRole(ctx.user.id,['key_manager','finance_manager']);
        const accessVersion=canReadRequestEvidence?'evidence':'support';
        if(input.viewerId!==ctx.user.id||input.accessVersion!==accessVersion)throw new TRPCError({code:'FORBIDDEN'});
        const page=await db.getAdminOrderPage(input);
        return {...page,items:await decorateAdminOrderRows(page.items,canReadRequestEvidence),viewerId:ctx.user.id,accessVersion};
      }),
    adminReplacementChoices: financeControlProcedure
      .input(z.object({viewerId:z.number().int(),orderId:z.number().int().positive(),before:z.number().int().positive().optional()}).strict())
      .query(async ({ctx,input})=>{
        if(input.viewerId!==ctx.user.id)throw new TRPCError({code:'FORBIDDEN'});
        const page=await db.getOrderReplacementChoices(input.orderId,input.before);
        if(!page)throw new TRPCError({code:'NOT_FOUND'});
        const rows=page.ids.length?await db.getAllOrders(undefined,page.ids):[];
        return {items:await decorateAdminOrderRows(rows,true),nextBefore:page.nextBefore,viewerId:ctx.user.id,orderId:input.orderId};
      }),

    // Support may read orders; operational changes and finance approval use separate guards.
    adminList: adminOrRoleProcedure(['key_manager', 'finance_manager', 'support'])
      .input(z.object({
        status: z.string().optional(),
      }).optional())
      .query(async ({ input, ctx }) => {
        const orders = await db.getAllOrders(input?.status);
        const canReadRequestEvidence = !!ctx.admin || await db.hasAnyRole(ctx.user.id, ['key_manager', 'finance_manager']);
        return decorateAdminOrderRows(orders,canReadRequestEvidence);
      }),

    adminRelatedCompleted: adminOrRoleProcedure(['key_manager', 'finance_manager', 'support'])
      .input(z.object({ orderId: z.number().int().positive() }))
      .query(async ({ input }) => {
        const context = await db.getRelatedCompletedOrdersForReview(input.orderId);
        if (!context) throw new TRPCError({ code: 'NOT_FOUND', message: 'Order not found' });
        const items = await db.getOrderPackageConfigurationSummaries(context.orders.map(order => order.id));
        return { hasMore: context.hasMore, orders: context.orders.map(order => ({
          id: order.id, createdAt: order.createdAt, completedAt: order.completedAt,
          transactionPurpose: order.transactionPurpose, isGift: order.isGift, giftEmail: order.giftEmail,
          packages: items.filter(item => item.orderId === order.id).map(item => ({ nameEn: item.packageNameEn, nameAr: item.packageNameAr })),
        })) };
      }),

    adminKeyDelivery: adminOrRoleProcedure(['key_manager', 'finance_manager'])
      .input(z.object({ orderId: z.number().int().positive() }))
      .query(async ({ input }) => {
        try { return await getOrderKeyDeliveryDetails(input.orderId); }
        catch {
          logger.warn('[ORDER_DELIVERY] Diagnostics unavailable', { orderId: input.orderId, stage: 'diagnostics', code: 'diagnostics_read_failed' });
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Order key delivery could not be loaded.' });
        }
      }),

    adminResendKey: adminOrRoleProcedure(['key_manager', 'finance_manager'])
      .input(z.object({ orderId: z.number().int().positive() }))
      .mutation(async ({ input, ctx }) => {
        const order = await db.getOrderById(input.orderId);
        if (!order) throw new TRPCError({ code: 'NOT_FOUND' });
        // Record the request without copying credentials or email bodies into the audit.
        await db.logAdminAction(ctx.admin?.id ?? ctx.user.id, order.userId, 'request_resend_order_activation_key', {
          orderId: order.id, actorType: ctx.admin ? 'admin' : 'staff',
        });
        let queued;
        try { queued = await queueOrderKeyDelivery(order.id, true); }
        catch (error) { throw new TRPCError({ code: 'BAD_REQUEST', message: error instanceof Error ? error.message : 'Key email could not be queued.' }); }
        // Persist the queue before calling the provider. Scheduled retries survive request failure.
        await drainGenericEmailOutbox({ limit: 1, ids: [queued.id], eventTypes: ['payment_received'] }).catch(() => {});
        return getOrderKeyDeliveryDetails(order.id);
      }),

    adminRecoverKeyDelivery: adminOrRoleProcedure(['key_manager', 'finance_manager'])
      .input(z.object({ orderId: z.number().int().positive() }))
      .mutation(async ({ input, ctx }) => {
        const context = await getOrderKeyDeliveryDetails(input.orderId);
        if (context.blockReason) throw new TRPCError({ code: 'BAD_REQUEST', message: context.blockReason });
        const order = await db.getOrderById(input.orderId);
        if (!order) throw new TRPCError({ code: 'NOT_FOUND' });
        await db.logAdminAction(ctx.admin?.id ?? ctx.user.id, order.userId, 'recover_order_key_delivery', {
          orderId: order.id, actorType: ctx.admin ? 'admin' : 'staff',
        });
        // Fill missing channels only; an accepted email is not sent again.
        const result = await dispatchOrderKey(order.id, { explicit: true });
        if (result.emailId) await drainGenericEmailOutbox({ limit: 1, ids: [result.emailId], eventTypes: ['payment_received'] })
          .catch(() => logger.warn('[ORDER_DELIVERY] Immediate drain unavailable; scheduled retry retained', { orderId: order.id, stage: 'drain' }));
        return getOrderKeyDeliveryDetails(order.id);
      }),

    adminRetireLiveOrder: financeControlProcedure
      .input(z.object({
        orderId: z.number().int().positive(), replacementOrderId: z.number().int().positive(),
        paidIlsMinor: z.number().int().positive().max(1_000_000_000),
        reason: z.string().trim().min(5).max(1000),
      }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.financeActor.access !== 'owner' || ctx.financeActor.actorType !== 'admin') {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Only the finance owner can remove a replaced paid Live order.' });
        }
        try { return await retireReplacedLiveOrder(ctx.financeActor, input); }
        catch (error) { throw new TRPCError({ code: 'BAD_REQUEST', message: error instanceof Error ? error.message : 'Live order could not be removed.' }); }
      }),

    adminClassifyPurpose: adminOrRoleProcedure(['finance_manager'])
      .input(z.object({
        orderId: z.number().int().positive(),
        purpose: z.enum(['new_sale', 'renewal', 'upgrade']),
        reason: z.string().trim().min(5).max(1000),
      }))
      .mutation(async ({ ctx, input }) => {
        const allowed = ctx.admin
          ? await db.isFinanceOwnerAdmin(ctx.admin.id)
          : await db.hasAnyRole(ctx.user.id, ['finance_manager']);
        if (!allowed) throw new TRPCError({ code: 'FORBIDDEN', message: 'Finance approval access is required.' });
        return db.classifyOpenOrderTransactionPurpose({
          ...input,
          actorType: ctx.admin ? 'admin' : 'staff',
          actorId: ctx.admin?.id ?? ctx.user.id,
        });
      }),

    // Admin/Key Manager: correct the activation recipient before any key is issued.
    adminCorrectActivationRecipient: adminOrRoleProcedure(['key_manager'])
      .input(z.object({
        orderId: z.number().int().positive(),
        isGift: z.boolean(),
        giftEmail: z.string().max(320).nullable().optional(),
        reason: z.string().trim().min(10).max(500),
      }).superRefine((input, ctx) => {
        if (input.isGift && !isValidEmail(normalizeEmailAddress(input.giftEmail ?? ''))) {
          ctx.addIssue({
            code: 'custom',
            path: ['giftEmail'],
            message: 'A valid gift recipient email is required',
          });
        }
      }))
      .mutation(async ({ input, ctx }) => {
        const order = await db.getOrderById(input.orderId);
        if (!order) throw new TRPCError({ code: 'NOT_FOUND' });
        if (!['pending', 'awaiting_confirmation', 'paid'].includes(order.status)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'The activation recipient can only be corrected before the order is completed.',
          });
        }
        const existingKeys = await db.getOrderActivationKeys(order.id);
        if (existingKeys.length) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'This order already has an activation key and can no longer be corrected here.',
          });
        }

        const normalizedGiftEmail = input.isGift
          ? normalizeEmailAddress(input.giftEmail ?? '')
          : null;
        const updated = await db.updatePendingOrderActivationRecipient({
          orderId: order.id,
          isGift: input.isGift,
          giftEmail: normalizedGiftEmail,
        });
        if (!updated) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'The order changed while it was being corrected. Refresh and try again.',
          });
        }

        const actorType = ctx.admin ? 'admin' as const : 'staff' as const;
        const actorId = ctx.admin?.id ?? ctx.user.id;
        await db.logAdminAction(actorId, order.userId, 'correct_order_activation_recipient', {
          orderId: order.id,
          actorType,
          previous: { isGift: order.isGift, giftEmail: order.giftEmail },
          next: { isGift: updated.isGift, giftEmail: updated.giftEmail },
          reason: input.reason.trim(),
          ipAddress: getRequestIp(ctx.req) || null,
        });
        return updated;
      }),

    // Admin/support: account-level compliance, including clients whose access
    // did not originate from an order.
    termsCompliance: adminOrRoleProcedure(['key_manager', 'support', 'client_lookup'])
      .query(async () => db.getClientTermsCompliance()),

    adminStatusHistory: adminOrRoleProcedure(['key_manager', 'finance_manager', 'support', 'client_lookup'])
      .input(z.object({ orderId: z.number().int().positive(), viewerId: z.number().int(), beforeId: z.number().int().positive().optional() }).strict())
      .query(async ({ ctx, input }) => {
        if (input.viewerId !== ctx.user.id) throw new TRPCError({ code: 'FORBIDDEN', message: 'The signed-in account changed. Reload the order history.' });
        const connection = await db.getDb();
        if (!connection?.$client) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Order history is temporarily unavailable.' });
        try { return { ...await readOrderStatusHistory(connection.$client, input.orderId, input.beforeId), viewerId: ctx.user.id }; }
        catch (error) {
          if (error instanceof OrderCancellationError) throw new TRPCError({ code: error.code, message: error.message });
          throw error;
        }
      }),

    adminCancellationReview: adminOrRoleProcedure(['key_manager', 'finance_manager', 'support'])
      .input(z.object({ orderId: z.number().int().positive() }).strict())
      .query(async ({ ctx, input }) => {
        const { client, authority } = await orderCancellationContext(ctx);
        try { return await readOrderCancellationReview(client, input.orderId, {...authority,operational:authority.operational||await db.hasAnyRole(ctx.user.id,['support'])}); }
        catch (error) {
          if (error instanceof OrderCancellationError) throw new TRPCError({ code: error.code, message: error.message });
          throw error;
        }
      }),

    // Admin/Key Manager: update order status; receipt cancellation requires finance review.
    adminUpdateStatus: adminOrRoleProcedure(['key_manager', 'finance_manager'])
      .input(z.object({
        orderId: z.number(),
        status: z.enum(['pending', 'awaiting_confirmation', 'paid', 'completed', 'cancelled', 'refunded']),
        paymentReference: z.string().optional(),
        reason: z.string().max(500).optional(),
        approvalReview: z.object({version:z.string().regex(/^[a-f0-9]{64}$/),acknowledged:z.boolean(),comment:z.string().trim().max(1000)}).strict().optional(),
        cancellationReview: z.object({ confirmed: z.literal(true), version: orderCancellationVersion }).strict().optional(),
        financialPayment: z.object({
          paidAt: z.string().datetime().optional(),
          baseAmountIlsMinor: z.number().int().nonnegative().max(1_000_000_000),
          rationale: z.string().trim().min(5).max(500),
          adjustmentReason:z.string().trim().max(500).optional(),
          waiveRemainder:z.boolean().optional(),
          complimentaryConfirmed:z.boolean().optional(),
        }).optional(),
        keyConfigurations: z.array(z.object({
          packageId: z.number().int().positive(),
          entitlementDays: z.number().int().min(1).max(3650),
          expiresAt: z.string().max(50).nullable().optional(),
          configurationNotes: z.string().max(1000).nullable().optional(),
        })).min(1).max(10).optional(),
      }))
      .mutation(async ({ input, ctx }) => {
        const order = await db.getOrderById(input.orderId);
        if (!order) throw new TRPCError({ code: 'NOT_FOUND' });
        if (await findRetiredOrder(order.id)) throw new TRPCError({ code: 'CONFLICT', message: 'This replaced order has been removed and cannot be reopened.' });

        const actorType = ctx.admin ? 'admin' as const : 'staff' as const;
        const actorId = ctx.admin?.id ?? ctx.user.id;
        if (input.status === 'cancelled') {
          if (!input.cancellationReview || !input.reason || input.reason.trim().length < 5) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Open the cancellation review, confirm it and enter a reason of at least 5 characters.' });
          }
          const { client, authority } = await orderCancellationContext(ctx);
          try {
            const cancellation = await cancelReviewedUnpaidOrder(client, {
              orderId: order.id, reason: input.reason, ...input.cancellationReview,
              actorType, actorId, authority, ipAddress: getRequestIp(ctx.req) || null,
            });
            const updated = await db.getOrderById(order.id);
            if (!updated) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Cancellation was recorded; refresh the order list to verify its current state.' });
            return { order: updated, activationKeys: [], keyDeliveryQueued: null, keySupportDelivered: null, cancellationIdempotent: cancellation.idempotent };
          } catch (error) {
            if (error instanceof OrderCancellationError) throw new TRPCError({ code: error.code, message: error.message });
            throw error;
          }
        }
        let activationKeys: Array<{ id: number; keyCode: string; packageId: number }> = [];
        let resolvedKeyConfigurations = input.keyConfigurations ?? [];
        let preserveExistingKeys = false;
        let keyDeliveryQueued: boolean | null = null;
        let keySupportDelivered: boolean | null = null;
        let approvalGuard: ReviewStatement | undefined;
        let settlementDecision:SettlementDecision|undefined;
        let comprehensive:Awaited<ReturnType<typeof finalTransfer>>|undefined;

        // Financial confirmation is persisted before the email-bound
        // entitlement credential. Redemption remains operational only.
        if (input.status === 'completed') {
          // Key-management access alone cannot recognize cash. Only the
          // explicitly bootstrapped owner or a finance manager may confirm it.
          const canConfirmPayment = ctx.admin
            ? await db.isFinanceOwnerAdmin(ctx.admin.id)
            : await db.hasAnyRole(ctx.user.id, ['finance_manager']);
          if (!canConfirmPayment) {
            throw new TRPCError({ code: 'FORBIDDEN', message: 'Finance approval access is required to confirm a payment.' });
          }
          // Never turn a historical completed order into revenue merely because
          // someone revisits it. Those rows are handled through reconciliation.
          const existingConfirmation = await db.getOrderFulfillmentAuthorization(order.id);
          preserveExistingKeys = !!existingConfirmation;
          if (order.status === 'completed' && !existingConfirmation) {
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'This completed order is historical. It must be reviewed through financial reconciliation, not re-approved.',
            });
          }
          if (!existingConfirmation && !input.financialPayment) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Confirmed-payment date, ILS value, and rationale are required before approving this order.',
            });
          }
          const approvalItems = await db.getOrderItems(order.id);
          const approvalPackages = await Promise.all(approvalItems
            .filter((item) => item.itemType === 'package' && item.packageId)
            .map((item) => db.getPackageById(Number(item.packageId))));
          if (order.transactionPurpose === 'renewal') {
            const detail = await db.getOrderRenewalDetail(order.id);
            if (!detail) throw new TRPCError({ code: 'BAD_REQUEST', message: 'This renewal order is missing its immutable renewal terms.' });
            resolvedKeyConfigurations = [{
              packageId: detail.packageId,
              entitlementDays: detail.entitlementDays,
              expiresAt: null,
              configurationNotes: `Paid renewal order #${order.id}; duration fixed at checkout`,
            }];
          }
          const expectedIlsMinor = Math.round(getOrderDisplayTotalIls({
            totalAmount: order.totalAmount,
            currency: order.currency,
            packageSlug: approvalPackages.length === 1 ? approvalPackages[0]?.slug : null,
            isUpgrade: !!order.isUpgrade,
          }) * 100);
          if (!existingConfirmation) {
            const payment=input.financialPayment!;
            const decision={receivedIlsMinor:payment.baseAmountIlsMinor,adjustmentReason:payment.adjustmentReason,
              waiveRemainder:payment.waiveRemainder,complimentaryConfirmed:payment.complimentaryConfirmed};
            if(approvalPackages.some(pkg=>pkg?.slug==='comprehensive')&&order.transactionPurpose!=='renewal'&&new Date().toISOString()>=offerStart){
              if(!payment.paidAt||payment.waiveRemainder||payment.complimentaryConfirmed)throw new TRPCError({code:'BAD_REQUEST',message:'A verified full transfer is required for Comprehensive.'});
              const client=(await db.getDb())?.$client;if(!client)throw Error('Database unavailable');
              comprehensive=await finalTransfer(client,order,payment.baseAmountIlsMinor,new Date(payment.paidAt).toISOString());
            }else try{const checked=validateSettlement(expectedIlsMinor,decision);if(checked.kind!=='paid')settlementDecision=decision;}
            catch(error){throw new TRPCError({code:'BAD_REQUEST',message:(error as Error).message});}
            if(payment.baseAmountIlsMinor>0&&!payment.paidAt)throw new TRPCError({code:'BAD_REQUEST',message:'The actual receiving date is required for a cash payment.'});
          }
          const requiresTimedServiceConfiguration = approvalPackages.some((pkg) => pkg?.packageType !== 'live');
          if (requiresTimedServiceConfiguration && !resolvedKeyConfigurations.length) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'The key manager must select the service duration before issuing the key.',
            });
          }
          if (!order.termsAcceptedAt || !order.termsAcceptedVersion) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'The client must accept the Terms & Conditions before this order can be approved.',
            });
          }
          // Receipt attachment is optional for an authorized financial approval. If present,
          // it must still be a trusted upload; actor, amount, date and rationale remain mandatory.
          if (order.paymentMethod === 'bank_transfer' && order.paymentProofUrl && !isTrustedPaymentProofUrl(order.paymentProofUrl)) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'The attached payment evidence is invalid. Replace it with a receipt uploaded through the order form.',
            });
          }
          // Check the known renewal conflict before recognizing cash. Keep the
          // DB duplicate guard for concurrent requests and legacy email forms;
          // any later failure remains recoverable from the saved confirmation.
          try {
            await db.assertRenewalKeyIssuanceReady(order, approvalPackages.filter(Boolean).map(pkg => pkg!.id));
          } catch (error) {
            throw new TRPCError({ code: 'CONFLICT', message: error instanceof Error ? error.message : 'Renewal key review is required.' });
          }
          if (!existingConfirmation) {
            const client=(await db.getDb())?.$client;
            if(!client)throw new TRPCError({code:'CONFLICT',message:'Approval review is unavailable.'});
            const state=await orderReviewOperation(()=>readOrderApprovalReview(client,order.id));
            if(!input.approvalReview||input.approvalReview.version!==state.review.version)
              throw new TRPCError({code:'CONFLICT',message:'Refresh and review possible duplicate orders before confirming payment.'});
            if(state.review.blocked.length)throw new TRPCError({code:'CONFLICT',message:state.review.blocked.join(' ')});
            if((state.review.warnings.length||state.review.hasMore)&&(!input.approvalReview.acknowledged||input.approvalReview.comment.length<5))
              throw new TRPCError({code:'BAD_REQUEST',message:'Review the related orders and explain why this is a separate valid purchase.'});
            approvalGuard=approvalReviewGuard({orderId:order.id,actorType,actorId,version:state.review.version,
              comment:input.approvalReview.comment||'No duplicate signals in reviewed snapshot'},state);
          }
        } else if (!ctx.admin && !await db.hasAnyRole(ctx.user.id, ['key_manager'])) {
          // Finance managers can confirm cash without inheriting unrelated
          // cancellation, refund-status, or operational key-manager powers.
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Key-management access is required for this order status change.' });
        }

        const updated = input.status === 'completed'
          ? await (async () => {
            try {
              if (!await db.getOrderFulfillmentAuthorization(order.id)) {
                const approval={
                  order,
                  actorType,
                  actorId,
                  paidAt: input.financialPayment!.paidAt??new Date().toISOString(),
                  paymentReference: input.paymentReference,
                  rationale: input.financialPayment!.rationale,
                  baseAmountIlsMinor: input.financialPayment!.baseAmountIlsMinor,
                  approvalGuard,
                };
                if(comprehensive)await db.confirmOrderPayment({...approval,comprehensive});
                else if(settlementDecision)await db.confirmOrderSettlement({...approval,decision:settlementDecision});
                else await db.confirmOrderPayment(approval);
              }
              return await db.getOrderById(order.id);
            } catch (error) {
              throw new TRPCError({
                code: 'BAD_REQUEST',
                message: error instanceof Error ? error.message : 'Failed to record the financial payment confirmation.',
              });
            }
          })()
          : await db.updateOrderStatus(input.orderId, input.status, {
            paymentReference: input.paymentReference,
          });

        if (!updated) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Failed to update order' });

        if (input.status === 'completed') {
          try {
            activationKeys = await db.createOrderActivationKeys({
              order: updated,
              actorType,
              actorId,
              configurations: resolvedKeyConfigurations,
              preserveExistingKeys,
            });
          } catch (error) {
            logger.error('[ORDER_DELIVERY] Key issuance failed after payment confirmation', {
              orderId: order.id, stage: 'key_issuance', code: 'issuance_failed',
              category: getDatabaseFailureCategory(error),
              diagnostic: getDatabaseErrorDiagnostic(error),
            });
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: (await db.getOrderFulfillmentAuthorization(order.id))?.authorization_kind==='complimentary'?ORDER_GIFT_ISSUANCE_PENDING_MESSAGE:ORDER_KEY_ISSUANCE_PENDING_MESSAGE,
              cause: error,
            });
          }
        }

        if (order.status !== input.status&&!settlementDecision) await db.logOrderStatusHistory({
          orderId: order.id,
          userId: order.userId,
          previousStatus: order.status,
          newStatus: input.status,
          actorType,
          actorId,
          reason: input.reason?.trim() || null,
          ipAddress: getRequestIp(ctx.req) || null,
          createdAt: new Date().toISOString(),
        });

        if (input.status === 'refunded') {
          await db.deactivateUnusedOrderActivationKeys(
            order.id,
            `${input.status} by ${actorType} #${actorId}`,
          );
          await db.revokeLivePackageEntitlementForOrder(order.id);
        }

        // Queue the existing keys durably before trying the provider. Delivery
        // failure must not obscure the saved payment or create another key.
        if (input.status === 'completed' && updated) {
          try {
            const delivery = await dispatchOrderKey(order.id, { explicit: true });
            keyDeliveryQueued = delivery.emailId != null;
            keySupportDelivered = delivery.supportStatus === 'delivered';
            if (delivery.emailId) await drainGenericEmailOutbox({ limit: 1, ids: [delivery.emailId], eventTypes: ['payment_received'] })
              .catch(() => logger.warn('[ORDER_DELIVERY] Immediate drain unavailable; scheduled retry retained', { orderId: order.id, stage: 'drain' }));
          } catch {
            keyDeliveryQueued = false;
            logger.warn('[ORDER_DELIVERY] Key ready but delivery needs review', { orderId: order.id, stage: 'dispatch', code: 'dispatch_unavailable' });
          }
        }

        return { order: updated, activationKeys, keyDeliveryQueued, keySupportDelivered };
      }),
  }),

  // =============================================
  // PACKAGE SUBSCRIPTIONS
  // =============================================
  subscriptions: router({
    activationAudit: adminProcedure
      .input(z.object({ limit: z.number().int().min(1).max(500).optional() }).optional())
      .query(async ({ input }) => {
        return db.getTimedServiceActivationAuditReport(input?.limit ?? 200);
      }),

    // User: get my active subscriptions
    mySubscriptions: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      const subs = await db.getUserPackageSubscriptions(ctx.user.id);
      // Enrich each subscription with package name
      const enriched = await Promise.all(
        subs.map(async (sub) => {
          const pkg = await db.getPackageById(sub.packageId);
          return {
            ...sub,
            packageNameEn: pkg?.nameEn ?? `Package #${sub.packageId}`,
            packageNameAr: pkg?.nameAr ?? `الباقة #${sub.packageId}`,
          };
        })
      );
      return enriched;
    }),

    // User: get active package (most recent active)
    myActivePackage: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      const pkg = await db.getUserActivePackage(ctx.user.id);
      // Include LexAI/Rec endDate for remaining days display (course is forever)
      const lexaiSub = await db.getUserLexaiSubscription(ctx.user.id);
      const recSub = await db.getActiveRecommendationSubscription(ctx.user.id);
      return {
        ...pkg,
        lexaiEndDate: lexaiSub?.endDate ?? null,
        recEndDate: recSub?.endDate ?? null,
      };
    }),

    serviceAccessSummary: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });

      const [lexai, recommendation, readiness] = await Promise.all([
        db.getLexaiServiceAccessSummary(ctx.user.id),
        db.getRecommendationServiceAccessSummary(ctx.user.id),
        db.getTimedServiceReadinessSummary(ctx.user.id),
      ]);

      return { lexai, recommendation, readiness };
    }),

    // User: check if subscriptions are pending activation + course progress
    activationStatus: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      return db.getPendingActivationStatus(ctx.user.id);
    }),

    // User: get subscription timeline history
    myTimeline: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      return db.getStudentTimeline(ctx.user.id);
    }),

    // User: check if LexAI / Recommendations are frozen
    frozenStatus: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      const frozenLexai = await db.getFrozenLexaiSubscription(ctx.user.id);
      const frozenRec = await db.getFrozenRecommendationSubscription(ctx.user.id);
      return {
        lexaiFrozen: !!frozenLexai,
        lexaiFrozenUntil: frozenLexai?.frozenUntil ?? null,
        recFrozen: !!frozenRec,
        recFrozenUntil: frozenRec?.frozenUntil ?? null,
      };
    }),

    // User: start the 30-day timer now (student's choice)
    activateNow: protectedProcedure.mutation(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      const status = await db.getPendingActivationStatus(ctx.user.id);
      if (!status.hasPending) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No pending subscriptions to activate' });
      }
      if (!status.canActivate) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: `Complete the course first (currently at ${status.progressPercent}%)`,
        });
      }
      return db.activateStudentSubscriptions(ctx.user.id, "manual");
    }),

    // User: request freeze (sends a support chat message, admin handles manually)
    requestFreeze: protectedProcedure.mutation(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });

      // Auto-send a freeze request as a support chat message
      const conv = await db.getOrCreateSupportConversation(ctx.user.id);
      await db.createSupportMessage({
        conversationId: conv.id,
        senderId: ctx.user.id,
        senderType: 'client',
        content: `🧊 Freeze Request / طلب تجميد\n\nI would like to freeze my subscription. Please contact me to discuss the freeze period.\n\nأرغب في تجميد اشتراكي. يرجى التواصل معي لمناقشة فترة التجميد.`,
      });

      return { success: true };
    }),

    // Admin: list all subscriptions
    adminList: adminProcedure.query(async () => {
      return db.getAllPackageSubscriptions();
    }),
  }),

  // =============================================
  // PAID RENEWALS — cash is recognized only after finance confirmation
  // =============================================
  renewals: router({
    quote: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      try {
        return await db.getPaidRenewalQuote(ctx.user.id);
      } catch (error) {
        throw new TRPCError({ code: 'PRECONDITION_FAILED', message: error instanceof Error ? error.message : 'Renewal is unavailable.' });
      }
    }),

    createOrder: protectedProcedure
      .input(z.object({
        paymentMethod: z.literal('bank_transfer'),
        termsAcceptedAt: z.string().min(1),
        termsAcceptedVersion: z.string().min(1),
        notes: z.string().max(1000).nullable().optional(),
        checkoutIntentKey: checkoutIntentKeyInput,
        expectedQuote: z.object({ packageId: z.number().int().positive(), amountIlsMinor: z.number().int().nonnegative(), entitlementDays: z.number().int().positive(), recommendationsCurrentEndAt: z.string().nullable(), lexaiCurrentEndAt: z.string().nullable() }).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        if (!isAcceptedCheckoutTermsVersion(input.termsAcceptedVersion)) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Current Terms acceptance is required.' });
        }
        await db.requireCurrentLegalDocumentRegistry();
        try {
          const checkoutIntent = await checkoutIntentForUser(ctx.user.id, 'renewal', input);
          return await checkoutOperation(() => db.createPaidRenewalOrder({
            userId: ctx.user.id,
            paymentMethod: input.paymentMethod,
            termsAcceptedAt: new Date().toISOString(),
            termsAcceptedVersion: CURRENT_TERMS_VERSION,
            termsAcceptedIpAddress: getRequestIp(ctx.req) || null,
            termsAcceptedUserAgent: getRequestUserAgent(ctx.req) || null,
            notes: input.notes,
            checkoutIntent,
            expectedQuote: input.expectedQuote,
          }));
        } catch (error) {
          if (error instanceof TRPCError) throw error;
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Renewal order could not be saved. Refresh the quote and retry.' });
        }
      }),

    adminQuote: adminOrRoleProcedure(['key_manager', 'support', 'finance_manager'])
      .input(z.object({ userId: z.number().int().positive() }))
      .query(({ input }) => db.getPaidRenewalQuote(input.userId)),

    adminPrepareOrder: adminOrRoleProcedure(['key_manager', 'support', 'finance_manager'])
      .input(z.object({ userId: z.number().int().positive(), notes: z.string().max(1000).nullable().optional() }))
      .mutation(async ({ input }) => {
        const user = await db.getUserById(input.userId);
        if (!user) throw new TRPCError({ code: 'NOT_FOUND', message: 'Client account not found.' });
        const terms = await db.getUserTermsAcceptanceStatus(user.id, user.email);
        if (!terms.accepted || !terms.latestAcceptance) {
          throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'The client must accept the Terms before staff can prepare a renewal order.' });
        }
        return db.createPaidRenewalOrder({
          userId: user.id,
          paymentMethod: 'bank_transfer',
          termsAcceptedAt: terms.latestAcceptance.acceptedAt,
          termsAcceptedVersion: terms.latestAcceptance.termsVersion,
          notes: input.notes,
        });
      }),
  }),

  // =============================================
  // TRADE COPIER — private sale, external account linking
  // =============================================
  reservations: router({
    reminders:protectedProcedure.query(async({ctx})=>{
      const clock=commercialQuote(false);
      if(clock.now<offerStart||clock.now>=clock.balanceDeadline)return [];
      const client=(await db.getDb())?.$client;if(!client)throw Error('Database unavailable');
      const rows=await client.prepare(`SELECT o.id FROM orders o WHERE o.userId=? AND o.status IN ('pending','awaiting_confirmation','paid') AND EXISTS(SELECT 1 FROM comprehensive_deposits WHERE order_id=o.id) ORDER BY o.id DESC LIMIT 5`).bind(ctx.user.id).all<{id:number}>();
      const result:{id:number,remaining:number}[]=[];
      for(const row of rows.results){
        const b=await booking(client,row.id,ctx.user.id);
        if(b?.reserved)result.push({id:row.id,remaining:b.remaining});
      }
      return result;
    }),
    mine: protectedProcedure.input(z.object({id:z.number().int().positive()})).query(async({ctx,input})=>{
      const client=(await db.getDb())?.$client;if(!client)throw Error('Database unavailable');
      const b=await booking(client,input.id,ctx.user.id);if(!b)return null;
      const {row,decision,entries,...q}=b;
      return {...q,entries:entries.map(({paidAt,amount})=>({paidAt,amount})),approved:decision?.approved};
    }),
    review:adminOrRoleProcedure(['support','finance_manager','key_manager']).input(z.object({id:z.number().int().positive()})).query(async({ctx,input})=>{
      const client=(await db.getDb())?.$client;if(!client)throw Error('Database unavailable');
      const b=await booking(client,input.id);if(!b)return null;
      return {...b,finance:ctx.admin?await db.isFinanceOwnerAdmin(ctx.admin.id):await db.hasAnyRole(ctx.user.id,['finance_manager']),canDecide:!!ctx.admin||await db.hasAnyRole(ctx.user.id,['support'])};
    }),
    deposit:adminOrRoleProcedure(['finance_manager']).input(z.object({id:z.number().int().positive(),amount:z.number().int().positive().max(250000),bankRef:z.string().trim().min(4).max(100),local:z.string().length(16),reason:z.string().trim().min(5).max(500),reviewVersion:z.string().length(64)})).mutation(async({ctx,input})=>{
      if(ctx.admin&&!await db.isFinanceOwnerAdmin(ctx.admin.id))throw new TRPCError({code:'FORBIDDEN'});
      const client=(await db.getDb())?.$client;if(!client)throw Error('Database unavailable');
      await recordBooking(client,{...input,paidAt:transferInstant(input.local)},{actorId:ctx.admin?.id??ctx.user.id,actorType:ctx.admin?'admin':'staff'});
      return {ok:true};
    }),
    decide:adminOrRoleProcedure(['support']).input(z.object({id:z.number().int().positive(),approved:z.boolean(),reason:z.string().trim().min(5).max(500)})).mutation(async({ctx,input})=>{
      const client=(await db.getDb())?.$client;if(!client)throw Error('Database unavailable');
      await recordBooking(client,input,{actorId:ctx.admin?.id??ctx.user.id,actorType:ctx.admin?'admin':'staff'});
      return {ok:true};
    })
  }),
  tradeCopier: router({
    mine: protectedProcedure.query(async({ctx})=>{
      const client=(await db.getDb())?.$client;if(!client)throw Error('Database unavailable');
      return client.prepare("SELECT id,status,service_key AS source,ends_at AS endsAt,NOT EXISTS(SELECT 1 FROM copier_renewal_policy WHERE subscription_id IN (0,t.id) AND enabled=0) AS renew FROM trade_copier_subscriptions t WHERE user_id=? AND status IN ('active','awaiting_external_link','suspended') ORDER BY id DESC LIMIT 1").bind(ctx.user.id).first<{id:number,status:string,source:string,endsAt:string|null,renew:number}>();
    }),
    policies:adminOrRoleProcedure(['support','key_manager','finance_manager']).query(async({ctx})=>{
      const client=(await db.getDb())?.$client;if(!client)throw Error('Database unavailable');
      return {admin:!!ctx.admin,disabled:(await client.prepare('SELECT subscription_id id FROM copier_renewal_policy WHERE enabled=0').all<{id:number}>()).results.map((r:{id:number})=>r.id)};
    }),
    setRenewal:adminProcedure.input(z.object({id:z.number().int().nonnegative(),enabled:z.boolean()})).mutation(async({ctx,input})=>{
      if(!ctx.admin)throw new TRPCError({code:'FORBIDDEN'});
      const client=(await db.getDb())?.$client;if(!client)throw Error('Database unavailable');
      const now=new Date().toISOString(),actor='admin:'+ctx.admin.id;
      await client.batch([client.prepare('INSERT INTO copier_renewal_policy VALUES(?,?,?,?) ON CONFLICT(subscription_id) DO UPDATE SET enabled=excluded.enabled,updated_at=excluded.updated_at,actor=excluded.actor').bind(input.id,+input.enabled,now,actor),
       client.prepare('INSERT INTO copier_term_events(subscription_id,action,actor,created_at) VALUES(?,?,?,?)').bind(input.id,input.enabled?'enable':'disable',actor,now)]);
      return {ok:true};
    }),
    offer: publicProcedure.query(() => ({
      serviceKey: db.TRADE_COPIER_SERVICE_KEY,
      nameEn: 'Trade Copier',
      nameAr: 'الناسخ',
      amountIlsMinor: db.TRADE_COPIER_AMOUNT_ILS_MINOR,
      currency: 'ILS' as const,
      accessDays: db.TRADE_COPIER_DEFAULT_ACCESS_DAYS,
      transactionPurpose: 'copier_subscription' as const,
      externalLinkingRequired: true as const,
    })),

    myOpenSubscription: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      return db.getUserOpenTradeCopierSubscription(ctx.user.id);
    }),

    createOrder: protectedProcedure
      .input(z.object({
        paymentMethod: z.literal('bank_transfer'),
        termsAcceptedAt: z.string().min(1),
        termsAcceptedVersion: z.string().min(1),
        notes: z.string().max(1000).nullable().optional(),
        checkoutIntentKey: checkoutIntentKeyInput,
        expectedOffer: z.object({ amountIlsMinor: z.number().int().nonnegative(), accessDays: z.number().int().positive() }).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        if (!isAcceptedCheckoutTermsVersion(input.termsAcceptedVersion)) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Current Terms acceptance is required.' });
        }
        await db.requireCurrentLegalDocumentRegistry();
        try {
          const checkoutIntent = await checkoutIntentForUser(ctx.user.id, 'copier', input);
          return await checkoutOperation(() => db.createTradeCopierOrder({
            userId: ctx.user.id,
            paymentMethod: input.paymentMethod,
            termsAcceptedAt: new Date().toISOString(),
            termsAcceptedVersion: CURRENT_TERMS_VERSION,
            termsAcceptedIpAddress: getRequestIp(ctx.req) || null,
            termsAcceptedUserAgent: getRequestUserAgent(ctx.req) || null,
            notes: input.notes,
            checkoutIntent,
            expectedOffer: input.expectedOffer,
          }));
        } catch (error) {
          if (error instanceof TRPCError) throw error;
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Copier order could not be saved. Refresh the offer and retry.',
          });
        }
      }),

    adminList: adminOrRoleProcedure(['support', 'key_manager', 'finance_manager'])
      .input(z.object({
        status: z.enum(['pending_payment', 'awaiting_external_link', 'active', 'suspended', 'expired', 'cancelled']).optional(),
        limit: z.number().int().min(1).max(500).default(100),
      }).optional())
      .query(({ input }) => db.listTradeCopierSubscriptions(input)),

    adminConfirmPayment: adminOrRoleProcedure(['finance_manager'])
      .input(z.object({
        orderId: z.number().int().positive(),
        paidAt: z.string().datetime().optional(),
        baseAmountIlsMinor: z.number().int().nonnegative().max(1_000_000_000),
        paymentReference: z.string().max(300).nullable().optional(),
        rationale: z.string().trim().max(500).default(''),
        adjustmentReason:z.string().trim().max(500).optional(),waiveRemainder:z.boolean().optional(),complimentaryConfirmed:z.boolean().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const order = await db.getOrderById(input.orderId);
        if (!order) throw new TRPCError({ code: 'NOT_FOUND', message: 'Order not found.' });
        if (order.transactionPurpose !== 'copier_subscription') {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'This order is not a trade copier order.' });
        }
        const canConfirmPayment = ctx.admin
          ? await db.isFinanceOwnerAdmin(ctx.admin.id)
          : await db.hasAnyRole(ctx.user.id, ['finance_manager']);
        if (!canConfirmPayment) {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Finance approval access is required to confirm this payment.' });
        }
        if (!order.termsAcceptedAt || !order.termsAcceptedVersion) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'The client must accept the Terms before this order can be approved.' });
        }
        if (input.baseAmountIlsMinor>0 && order.paymentMethod === 'bank_transfer' && !String(order.paymentProofUrl ?? '').trim()) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Bank-transfer payment evidence must be uploaded before this order can be approved.' });
        }
        const decision={receivedIlsMinor:input.baseAmountIlsMinor,adjustmentReason:input.adjustmentReason,waiveRemainder:input.waiveRemainder,complimentaryConfirmed:input.complimentaryConfirmed};
        let settlement: ReturnType<typeof validateSettlement>;
        try{settlement=validateSettlement(db.TRADE_COPIER_AMOUNT_ILS_MINOR,decision);}catch(error){throw new TRPCError({code:'BAD_REQUEST',message:(error as Error).message});}
        if(input.baseAmountIlsMinor>0&&!input.paidAt)throw new TRPCError({code:'BAD_REQUEST',message:'The actual receiving date is required for a cash payment.'});
        try {
          return await db.confirmTradeCopierPayment({
            order,
            actorType: ctx.admin ? 'admin' : 'staff',
            actorId: ctx.admin?.id ?? ctx.user.id,
            paidAt: input.paidAt??new Date().toISOString(),
            paymentReference: input.paymentReference,
            // Ordinary full-price approval needs no typed comment. Adjustments
            // still require their explicit reason/waiver through validateSettlement.
            rationale: input.rationale || settlement.reason || 'Full-price trade copier payment approved.',
            baseAmountIlsMinor: input.baseAmountIlsMinor,
            decision:input.baseAmountIlsMinor!==db.TRADE_COPIER_AMOUNT_ILS_MINOR?decision:undefined,
          });
        } catch (error) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: error instanceof Error ? error.message : 'Failed to confirm trade copier payment.',
          });
        }
      }),

    adminUpdateSubscription: adminOrRoleProcedure(['support', 'key_manager'])
      .input(z.object({
        id: z.number().int().positive(),
        status: z.enum(['pending_payment', 'awaiting_external_link', 'active', 'suspended', 'expired', 'cancelled']).optional(),
        externalProvider: z.string().max(200).nullable().optional(),
        tradingAccountRef: z.string().max(200).nullable().optional(),
        supportNotes: z.string().max(1000).nullable().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const updated = await db.updateTradeCopierSubscription({
          ...input,
          actorType: ctx.admin ? 'admin' : 'staff',
          actorId: ctx.admin?.id ?? ctx.user.id,
        });
        if (!updated) throw new TRPCError({ code: 'NOT_FOUND', message: 'Trade copier subscription not found.' });
        return updated;
      }),
  }),

  // =============================================
  // LEGACY CUSTOMER MIGRATION — entitlement only, never current revenue
  // =============================================
  legacyMigrations: router({
    access: legacyMigrationProcedure.query(({ ctx }) => ({
      canReviewAll: ctx.legacyActor.canReviewAll,
      canApprove: ctx.financeActor?.access === 'owner' && ctx.legacyActor.actorType === 'admin',
      canCreateClient: Boolean(ctx.admin),
    })),

    lookupClient: legacyMigrationProcedure
      .input(z.object({ email: z.string().email() }))
      .mutation(async ({ input }) => {
        const user = await db.getUserByEmail(normalizeEmailAddress(input.email));
        return user ? { id: user.id, email: user.email, name: user.name } : null;
      }),

    createClientAccount: legacyMigrationProcedure
      .input(z.object({ email: z.string().email(), name: z.string().trim().min(2).max(200) }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.admin) throw new TRPCError({ code: 'FORBIDDEN', message: 'A full admin login is required to create a client account.' });
        const email = normalizeEmailAddress(input.email);
        const existing = await db.getUserByEmail(email);
        if (existing) return { id: existing.id, email: existing.email, name: existing.name, idempotent: true };
        const passwordHash = await hashPassword(crypto.randomUUID());
        const userId = await db.createUser({ email, name: input.name.trim(), passwordHash });
        await db.logAdminAction(ctx.admin.id, userId, 'legacy_migration_client_created', { purpose: 'legacy_migration', financialImpact: 'none' });
        return { id: userId, email, name: input.name.trim(), idempotent: false };
      }),

    list: legacyMigrationProcedure
      .input(z.object({ status: z.enum(LEGACY_MIGRATION_STATUSES).optional(), limit: z.number().int().min(1).max(100).default(100) }).optional())
      .query(({ ctx, input }) => db.listLegacyCustomerMigrations({ actor: ctx.legacyActor, status: input?.status, limit: input?.limit })),

    createDraft: legacyMigrationProcedure
      .input(z.object({
        userId: z.number().int().positive(), packageId: z.number().int().positive(),
        originalPurchaseDate: z.string().nullable().optional(), oldReference: z.string().max(300).nullable().optional(),
        originalAmountMinor: z.number().int().min(0).nullable().optional(), originalCurrency: z.string().max(3).nullable().optional(),
        timedServicesEndAt: z.string().nullable().optional(), reason: z.string().trim().min(5).max(1000), notes: z.string().max(1000).nullable().optional(),
      }))
      .mutation(({ ctx, input }) => db.createLegacyCustomerMigrationDraft({ actor: ctx.legacyActor, values: input })),

    updateDraft: legacyMigrationProcedure
      .input(z.object({
        migrationId: z.number().int().positive(), userId: z.number().int().positive(), packageId: z.number().int().positive(),
        originalPurchaseDate: z.string().nullable().optional(), oldReference: z.string().max(300).nullable().optional(),
        originalAmountMinor: z.number().int().min(0).nullable().optional(), originalCurrency: z.string().max(3).nullable().optional(),
        timedServicesEndAt: z.string().nullable().optional(), reason: z.string().trim().min(5).max(1000), notes: z.string().max(1000).nullable().optional(),
      }))
      .mutation(({ ctx, input }) => {
        const { migrationId, ...values } = input;
        return db.updateLegacyCustomerMigrationDraft({ actor: ctx.legacyActor, migrationId, values });
      }),

    submit: legacyMigrationProcedure
      .input(z.object({ migrationId: z.number().int().positive() }))
      .mutation(({ ctx, input }) => db.submitLegacyCustomerMigration({ actor: ctx.legacyActor, migrationId: input.migrationId })),

    review: legacyMigrationProcedure
      .input(z.object({ migrationId: z.number().int().positive(), decision: z.enum(['approved', 'rejected']), reason: z.string().trim().min(5).max(1000) }))
      .mutation(({ ctx, input }) => {
        if (!ctx.financeActor || ctx.financeActor.access !== 'owner' || ctx.financeActor.actorType !== 'admin') {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Finance-owner approval is required.' });
        }
        return db.reviewLegacyCustomerMigration({ owner: ctx.financeActor, ...input });
      }),
  }),

  // =============================================
  // STUDENT DOCUMENTS
  // =============================================
  documents: router({
    myAccess: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      const access = await db.getUserCourseDocumentAccess(ctx.user.id);
      return { hasAccess: !!access };
    }),

    myLibrary: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });

      const courseAccess = await db.getUserCourseDocumentAccess(ctx.user.id);
      if (!courseAccess) {
        return {
          hasAccess: false,
          packageNameEn: null,
          packageNameAr: null,
          documents: [],
          bulkDownloadPath: null,
        };
      }

      const allDocuments = await db.listPublishedStudentDocuments();
      const bulkArchive = allDocuments.find((document) => document.isBulkArchive);
      const documents = allDocuments
        .filter((document) => !document.isBulkArchive)
        .map((document) => ({
          id: document.id,
          titleEn: document.titleEn,
          titleAr: document.titleAr,
          descriptionEn: document.descriptionEn,
          descriptionAr: document.descriptionAr,
          originalFileName: document.originalFileName,
          mimeType: document.mimeType,
          fileSizeBytes: document.fileSizeBytes,
          viewPath: document.mimeType === 'application/pdf'
            ? `/api/student-documents/${document.id}/view`
            : null,
          downloadPath: `/api/student-documents/${document.id}/download`,
        }));

      await db.trackEngagement({
        userId: ctx.user.id,
        eventType: 'student_document_library_opened',
        entityType: 'student_document_library',
        metadata: JSON.stringify({
          documentCount: documents.length,
          hasBulkDownload: !!bulkArchive,
        }),
      }).catch((error) => {
        logger.warn('[DOCUMENTS] Failed to track library access', {
          userId: ctx.user?.id,
          error: error instanceof Error ? error.message : String(error),
        });
      });

      return {
        hasAccess: true,
        packageNameEn: courseAccess.course.titleEn ?? null,
        packageNameAr: courseAccess.course.titleAr ?? null,
        documents,
        bulkDownloadPath: bulkArchive ? `/api/student-documents/${bulkArchive.id}/download` : null,
      };
    }),
  }),

  // =============================================
  // FREE LIBRARY (public)
  // =============================================
  clientGuides: router({
    playback: protectedProcedure.input(z.object({ slug: z.string().min(1).max(80) })).query(async ({ input, ctx }) => {
      const { getClientGuide } = await import('../shared/clientGuides');
      if (!getClientGuide(input.slug)) throw new TRPCError({ code: 'NOT_FOUND', message: 'Guide not found' });
      const { generateClientGuidePlaybackToken } = await import('./_core/clientGuidePlayback');
      const token = await generateClientGuidePlaybackToken(input.slug, ctx.user.id);
      return { streamPath: `/api/client-guides/${input.slug}/stream?token=${encodeURIComponent(token)}` };
    }),
  }),

  freeLibrary: router({
    list: publicProcedure.query(async () => {
      const videos = await Promise.all(
        FREE_LIBRARY_VIDEOS.map(async (video) => ({
          slug: video.slug,
          titleEn: video.titleEn,
          titleAr: video.titleAr,
          descriptionEn: video.descriptionEn,
          descriptionAr: video.descriptionAr,
          categoryEn: video.categoryEn,
          categoryAr: video.categoryAr,
          originalFileName: video.originalFileName,
          fileSizeBytes: video.fileSizeBytes,
          tone: video.tone,
          streamPath: buildFreeLibraryVideoStreamPath(
            video.slug,
            await generateFreeVideoPlaybackToken(video.slug),
          ),
        })),
      );

      const documents = FREE_LIBRARY_DOCUMENTS.map((document) => ({
        slug: document.slug,
        titleEn: document.titleEn,
        titleAr: document.titleAr,
        descriptionEn: document.descriptionEn,
        descriptionAr: document.descriptionAr,
        originalFileName: document.originalFileName,
        fileSizeBytes: document.fileSizeBytes,
        highlightTopicsEn: document.highlightTopicsEn,
        highlightTopicsAr: document.highlightTopicsAr,
        viewPath: buildFreeLibraryDocumentPath(document.slug, 'view'),
        downloadPath: buildFreeLibraryDocumentPath(document.slug, 'download'),
      }));

      return {
        documents,
        videos,
      };
    }),
  }),

  // =============================================
  // EVENTS (public + admin)
  // =============================================
  events: router({
    // Public: list published events
    list: publicProcedure.query(async () => {
      return db.getAllEvents(true);
    }),

    // Public: get single event
    byId: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        const event = await db.getEventById(input.id);
        if (!event) throw new TRPCError({ code: 'NOT_FOUND', message: 'Event not found' });
        return event;
      }),

    // Admin: list all events
    adminList: adminProcedure.query(async () => {
      return db.getAllEvents(false);
    }),

    // Admin: create event
    create: adminProcedure
      .input(z.object({
        titleEn: z.string().min(1),
        titleAr: z.string().min(1),
        descriptionEn: z.string().optional(),
        descriptionAr: z.string().optional(),
        eventType: z.enum(['live', 'competition', 'discount', 'webinar']).default('live'),
        eventDate: z.string(),
        eventEndDate: z.string().optional(),
        imageUrl: z.string().optional(),
        linkUrl: z.string().optional(),
        isPublished: z.union([z.boolean(), z.number().min(0).max(1)]).default(0),
      }))
      .mutation(async ({ input }) => {
        return db.createEvent({
          ...input,
          isPublished: Boolean(input.isPublished),
        });
      }),

    // Admin: update event
    update: adminProcedure
      .input(z.object({
        id: z.number(),
        titleEn: z.string().optional(),
        titleAr: z.string().optional(),
        descriptionEn: z.string().optional(),
        descriptionAr: z.string().optional(),
        eventType: z.string().optional(),
        eventDate: z.string().optional(),
        eventEndDate: z.string().optional(),
        imageUrl: z.string().optional(),
        linkUrl: z.string().optional(),
        isPublished: z.union([z.boolean(), z.number().min(0).max(1)]).optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        const updateData: Record<string, unknown> = { ...data };
        if (data.isPublished !== undefined) updateData.isPublished = Boolean(data.isPublished);
        return db.updateEvent(id, updateData);
      }),

    // Admin: delete event
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        return db.deleteEvent(input.id);
      }),
  }),

  // =============================================
  // ADMIN QUIZ MANAGEMENT
  // =============================================
  adminQuiz: router({
    // List all quizzes (admin or staff with view_quizzes)
    list: adminOrRoleProcedure(['view_quizzes']).query(async () => {
      return db.getAllQuizzes();
    }),

    // Get quiz with questions + options
    getById: adminOrRoleProcedure(['view_quizzes'])
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        return db.getQuizWithQuestionsAndOptions(input.id);
      }),

    // Get quiz stats
    stats: adminOrRoleProcedure(['view_quizzes'])
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        return db.getQuizStats(input.id);
      }),

    // Create quiz
    create: adminProcedure
      .input(z.object({
        level: z.number().min(1),
        title: z.string().min(1),
        description: z.string().optional(),
        passingScore: z.number().min(1).max(100).default(50),
      }))
      .mutation(async ({ input }) => {
        return db.createQuiz(input);
      }),

    // Update quiz
    update: adminProcedure
      .input(z.object({
        id: z.number(),
        title: z.string().optional(),
        description: z.string().optional(),
        passingScore: z.number().min(1).max(100).optional(),
        level: z.number().min(1).optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        return db.updateQuiz(id, data);
      }),

    // Delete quiz
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        return db.deleteQuiz(input.id);
      }),

    // Create question
    createQuestion: adminProcedure
      .input(z.object({
        quizId: z.number(),
        questionText: z.string().min(1),
        orderNum: z.number().min(1),
      }))
      .mutation(async ({ input }) => {
        return db.createQuizQuestion(input);
      }),

    // Update question
    updateQuestion: adminProcedure
      .input(z.object({
        id: z.number(),
        questionText: z.string().optional(),
        orderNum: z.number().optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        return db.updateQuizQuestion(id, data);
      }),

    // Delete question
    deleteQuestion: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        return db.deleteQuizQuestion(input.id);
      }),

    // Create option
    createOption: adminProcedure
      .input(z.object({
        questionId: z.number(),
        optionId: z.string().length(1),
        optionText: z.string().min(1),
        isCorrect: z.boolean().default(false),
      }))
      .mutation(async ({ input }) => {
        return db.createQuizOption(input);
      }),

    // Update option
    updateOption: adminProcedure
      .input(z.object({
        id: z.number(),
        optionText: z.string().optional(),
        isCorrect: z.boolean().optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        return db.updateQuizOption(id, data);
      }),

    // Delete option
    deleteOption: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        return db.deleteQuizOption(input.id);
      }),
  }),

  // =============================================
  // UPGRADE SERVICE
  // =============================================
  upgrade: router({
    // Student: check if eligible to upgrade
    checkEligibility: protectedProcedure
      .input(z.object({ targetPackageId: z.number().int().positive() }).optional())
      .query(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const q=await db.checkUpgradeEligibility(ctx.user.id, input?.targetPackageId);
        return q && new Date().toISOString()>=offerStart?{...q,currency:'ILS',upgradePrice:commercialQuote(true).amount,purchasePrice:commercialQuote(false).amount,renewalPrice:35000}:q;
      }),

    // Student: create an upgrade order
    createOrder: protectedProcedure
      .input(z.object({
        targetPackageId: z.number().int().positive(),
        paymentMethod: z.literal('bank_transfer'),
        notes: z.string().max(2000).optional(),
        checkoutIntentKey: checkoutIntentKeyInput,
        expectedQuote: z.object({ amountMinor: z.number().int().nonnegative(), currentPackageId: z.number().int().positive() }).optional(),
        termsAcceptedAt: z.string().optional(),
        termsAcceptedVersion: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        if (!input.termsAcceptedAt || !isAcceptedCheckoutTermsVersion(input.termsAcceptedVersion)) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Terms acceptance is required' });
        }
        await db.requireCurrentLegalDocumentRegistry();
        const intent = await checkoutIntentForUser(ctx.user.id, 'upgrade', input);
        const resumed = await checkoutOperation(() => db.getCheckoutIntentOrder(intent));
        if (resumed) return { ...resumed, checkoutIntentReused: true };
        const termsAcceptedAt = new Date().toISOString();
        const termsAcceptedIpAddress = getRequestIp(ctx.req) || null;
        const termsAcceptedUserAgent = getRequestUserAgent(ctx.req) || null;

        const eligibility = await db.checkUpgradeEligibility(ctx.user.id, input.targetPackageId);
        if (!eligibility || eligibility.isUpgrade === false) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not eligible for upgrade. Live Package customers can purchase Comprehensive from its checkout.' });
        if (eligibility.pendingOrderId) {
          const existingOrder = await db.getOrderById(eligibility.pendingOrderId);
          if (existingOrder) return { ...await checkoutOperation(() => db.registerCheckoutIntentOrder(intent, existingOrder.id)), checkoutIntentReused: true };
        }

        const current= commercialQuote(true);
        const useIls=current.now>=offerStart;
        const currency=useIls?'ILS' as const:'USD' as const;
        const upgradeAmount=useIls?current.amount:eligibility.upgradePrice;
        if(useIls&&!input.expectedQuote)throw new TRPCError({code:'CONFLICT',message:'Refresh your upgrade quote.'});
        const { grossSubtotalMinor, grossDiscountMinor, formatVersion, ...invoice } = getCheckoutInvoiceAmounts(upgradeAmount, 0);
        if (input.expectedQuote && (input.expectedQuote.amountMinor !== upgradeAmount || input.expectedQuote.currentPackageId !== eligibility.currentPackageId)) {
          throw new TRPCError({ code: 'CONFLICT', message: 'The upgrade quote changed. Refresh it and review the new price before submitting.' });
        }
        const { totalAmount } = invoice, now = new Date().toISOString();
        const saved = await checkoutOperation(() => db.createCheckoutOrder({ intent, order: {
          userId: ctx.user.id,
          status: 'pending',
          ...invoice,
          currency: currency,
          paymentMethod: input.paymentMethod,
          isGift: false,
          giftEmail: null,
          giftMessage: null,
          notes: input.notes?.trim() || `Upgrade from ${eligibility.currentPackageName} to ${eligibility.targetPackageName}`,
          isUpgrade: true,
          upgradeFromPackageId: eligibility.currentPackageId,
          transactionPurpose: 'upgrade',
          termsAcceptedAt,
          termsAcceptedVersion: CURRENT_TERMS_VERSION,
          termsAcceptedIpAddress,
          termsAcceptedUserAgent,
          createdAt: now,
          updatedAt: now,
        }, item: { itemType: 'package', packageId: input.targetPackageId, courseId: null, priceAtPurchase: totalAmount, currency, transactionPurpose: 'upgrade' } }));
        const order = saved.order;
        if (saved.idempotent) return { ...order, checkoutIntentReused: true };

        // In Workers, detached promises can be dropped before the provider call completes.
        const totalUsd = currency==='USD'?totalAmount/100:null;
        const totalIls = getOrderDisplayTotalIls({
          totalAmount,
          currency,
          packageSlug: 'comprehensive',
          isUpgrade: true,
        });
        const totalIlsEn = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'ILS' }).format(totalIls);
        const totalIlsAr = new Intl.NumberFormat('ar-IL', { style: 'currency', currency: 'ILS' }).format(totalIls);
        const [upgradeOrderEmailResult, upgradeAdminEmailResult] = await Promise.allSettled([
          sendOrderConfirmationEmail(ctx.user.email, {
            orderId: order.id, packageName: `Upgrade: ${eligibility.targetPackageName}`, comprehensive:true,
            totalIls, paymentMethod: input.paymentMethod,
          }),
          sendAdminNewOrderNotification({
            orderId: order.id, userEmail: ctx.user.email,
            packageName: `UPGRADE: ${eligibility.currentPackageName} → ${eligibility.targetPackageName}`,
            totalIls, paymentMethod: input.paymentMethod,
          }),
        ]);

        if (upgradeOrderEmailResult.status === 'rejected') {
          logger.warn('[ORDER_EMAIL] Failed to send upgrade order confirmation', {
            orderId: order.id,
            error: upgradeOrderEmailResult.reason instanceof Error ? upgradeOrderEmailResult.reason.message : String(upgradeOrderEmailResult.reason),
          });
        }
        if (upgradeAdminEmailResult.status === 'rejected') {
          logger.warn('[ORDER_EMAIL] Failed to send upgrade admin notification', {
            orderId: order.id,
            error: upgradeAdminEmailResult.reason instanceof Error ? upgradeAdminEmailResult.reason.message : String(upgradeAdminEmailResult.reason),
          });
        }

        // Notify admin/key_manager staff of upgrade order
        await db.notifyStaffByEvent('new_order', {
          titleEn: `Upgrade order #${order.id} — ${eligibility.currentPackageName} → ${eligibility.targetPackageName}`,
          titleAr: `طلب ترقية #${order.id} — ${eligibility.currentPackageName} → ${eligibility.targetPackageName}`,
          contentEn: `${ctx.user.email} requested an upgrade (${totalIlsEn}).`,
          contentAr: `${ctx.user.email} طلب ترقية (${totalIlsAr}).`,
          metadata: { orderId: order.id, userId: ctx.user.id, totalUsd, totalIls },
        }).catch((error) => logger.warn('[ORDER_NOTIFICATION] Upgrade order saved; staff notification failed', {
          orderId: order.id, error: error instanceof Error ? error.message : String(error),
        }));

        return { ...order, checkoutIntentReused: false };
      }),

    // Admin/Key Manager: process/approve an upgrade after payment confirmed
    process: adminOrRoleProcedure(['key_manager'])
      .input(z.object({ orderId: z.number() }))
      .mutation(async () => {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Approve upgrade payments from Order Management so key issuance, email delivery, and audit history stay atomic.',
        });
      }),
  }),

  // =============================================
  // ARTICLES (public + admin)
  // =============================================
  // ====== Coupons / Discount Codes ======
  coupons: router({
    // Public: validate a coupon code
    validate: publicProcedure
      .input(z.object({ code: z.string().min(1), subtotal: z.number(), packageId: z.number().optional() }))
      .query(async ({ input }) => {
        const coupon = await db.getCouponByCode(input.code);
        if (!coupon) throw new TRPCError({ code: 'NOT_FOUND', message: 'Coupon not found' });
        if(input.packageId && (await db.getPackageById(input.packageId))?.slug==='comprehensive')throw new TRPCError({code:'BAD_REQUEST',message:'Comprehensive is not eligible for coupons.'});
        const result = db.validateCoupon(coupon, input.subtotal, input.packageId);
        if (!result.valid) throw new TRPCError({ code: 'BAD_REQUEST', message: result.error || 'Invalid coupon' });
        const discount = db.calculateDiscount(coupon, input.subtotal);
        return { couponId: coupon.id, code: coupon.code, discountType: coupon.discountType, discountValue: coupon.discountValue, discount };
      }),

    // Admin: list all coupons
    adminList: adminProcedure.query(async () => {
      return db.getAllCoupons();
    }),

    // Admin: create coupon
    create: adminProcedure
      .input(z.object({
        code: z.string().min(1),
        discountType: z.enum(['percentage', 'fixed']),
        discountValue: z.number().min(1),
        maxUses: z.number().optional(),
        minOrderAmount: z.number().optional(),
        validFrom: z.string().optional(),
        validUntil: z.string().optional(),
        isActive: z.boolean().default(true),
        packageId: z.number().optional(),
      }))
      .mutation(async ({ input }) => {
        return db.createCoupon({ ...input, usedCount: 0 });
      }),

    // Admin: update coupon
    update: adminProcedure
      .input(z.object({
        id: z.number(),
        code: z.string().optional(),
        discountType: z.enum(['percentage', 'fixed']).optional(),
        discountValue: z.number().optional(),
        maxUses: z.number().nullable().optional(),
        minOrderAmount: z.number().nullable().optional(),
        validFrom: z.string().nullable().optional(),
        validUntil: z.string().nullable().optional(),
        isActive: z.boolean().optional(),
        packageId: z.number().nullable().optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        return db.updateCoupon(id, data);
      }),

    // Admin: delete coupon
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        return db.deleteCoupon(input.id);
      }),
  }),

  // ====== Testimonials ======
  testimonials: router({
    // Public: published testimonials
    list: publicProcedure.query(async () => {
      return db.getAllTestimonials(true);
    }),

    // Public: published testimonials filtered by package/course/service context
    listWithContext: publicProcedure
      .input(z.object({
        packageSlug: z.string().optional(),
        courseId: z.number().optional(),
        serviceKey: z.string().optional(),
        limit: z.number().min(1).max(30).optional(),
      }))
      .query(async ({ input }) => {
        return db.getTestimonialsByContext({
          publishedOnly: true,
          packageSlug: input.packageSlug,
          courseId: input.courseId,
          serviceKey: input.serviceKey,
          limit: input.limit,
        });
      }),

    // Public: proof-backed testimonials for specific surfaces
    listProofs: publicProcedure
      .input(z.object({
        surface: z.enum(['home', 'dashboard']),
        packageSlug: z.string().optional(),
        courseId: z.number().optional(),
        serviceKey: z.string().optional(),
        limit: z.number().min(1).max(30).optional(),
      }))
      .query(async ({ input }) => {
        return db.getTestimonialProofs({
          surface: input.surface,
          packageSlug: input.packageSlug,
          courseId: input.courseId,
          serviceKey: input.serviceKey,
          limit: input.limit,
        });
      }),

    // Admin: all testimonials
    adminList: adminProcedure.query(async () => {
      return db.getAllTestimonials(false);
    }),

    uploadProofImage: adminProcedure
      .input(z.object({
        fileName: z.string(),
        fileData: z.string(),
        contentType: z.string(),
      }))
      .mutation(async ({ input }) => {
        const env = getWorkerEnv();
        if (!env?.VIDEOS_BUCKET) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'R2 bucket not configured' });
        }

        if (!input.contentType.startsWith('image/')) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Only image uploads are allowed' });
        }

        const buffer = Buffer.from(input.fileData, 'base64');
        if (buffer.length > 5 * 1024 * 1024) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Image too large' });
        }

        const randomSuffix = Math.random().toString(36).substring(2, 10);
        const key = `testimonials/proofs/${Date.now()}-${randomSuffix}-${input.fileName}`;
        const result = await storagePutR2(env.VIDEOS_BUCKET, key, buffer, input.contentType);

        return { url: result.url, key: result.key, size: buffer.length };
      }),

    // Admin: create testimonial
    create: adminProcedure
      .input(z.object({
        nameEn: z.string().min(1),
        nameAr: z.string().min(1),
        titleEn: z.string().default(''),
        titleAr: z.string().default(''),
        textEn: z.string().min(1),
        textAr: z.string().min(1),
        avatarUrl: z.string().optional(),
        proofImageUrl: z.string().default(''),
        rating: z.number().min(1).max(5).default(5),
        packageSlug: z.string().optional(),
        courseId: z.number().optional(),
        serviceKey: z.string().optional(),
        displayOrder: z.number().default(0),
        showProofOnHome: z.boolean().default(false),
        showProofOnDashboard: z.boolean().default(false),
        isPublished: z.boolean().default(true),
      }))
      .mutation(async ({ input }) => {
        return db.createTestimonial(input);
      }),

    // Admin: update testimonial
    update: adminProcedure
      .input(z.object({
        id: z.number(),
        nameEn: z.string().optional(),
        nameAr: z.string().optional(),
        titleEn: z.string().optional(),
        titleAr: z.string().optional(),
        textEn: z.string().optional(),
        textAr: z.string().optional(),
        avatarUrl: z.string().optional(),
        proofImageUrl: z.string().optional(),
        rating: z.number().min(1).max(5).optional(),
        packageSlug: z.string().optional(),
        courseId: z.number().optional(),
        serviceKey: z.string().optional(),
        displayOrder: z.number().optional(),
        showProofOnHome: z.boolean().optional(),
        showProofOnDashboard: z.boolean().optional(),
        isPublished: z.boolean().optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        return db.updateTestimonial(id, data);
      }),

    // Admin: delete testimonial
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        return db.deleteTestimonial(input.id);
      }),
  }),

  articles: router({
    // Public: list published articles
    list: publicProcedure.query(async () => {
      const articles = await db.getAllArticles(true);
      return mergePublicArticles(articles);
    }),

    // Public: get article by slug
    bySlug: publicProcedure
      .input(z.object({ slug: z.string(), language: z.enum(["ar", "en"]).optional() }))
      .query(async ({ input }) => {
        const curatedArticle = getCuratedArticleBySlug(input.slug);
        if (curatedArticle) {
          if (input.language && !isArticleAvailableInLanguage(curatedArticle, input.language)) {
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Article not found' });
          }
          return curatedArticle;
        }

        const article = await db.getArticleBySlug(input.slug);
        if (!article || !article.isPublished || (input.language && !isArticleAvailableInLanguage(article, input.language))) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Article not found' });
        }
        return toPublicArticle(article);
      }),

    // Public: get article by id
    byId: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        const article = await db.getArticleById(input.id);
        if (!article) throw new TRPCError({ code: 'NOT_FOUND', message: 'Article not found' });
        return article;
      }),

    // Admin: list all articles
    adminList: adminProcedure.query(async () => {
      return db.getAllArticles(false);
    }),

    // Admin: report whether article changes can refresh prerendered SEO output.
    // Never expose the webhook URL or secret to the client.
    rebuildStatus: adminProcedure.query(() => ({
      configured: Boolean(process.env.SEO_REBUILD_WEBHOOK_URL?.trim()),
      authenticationConfigured: Boolean(process.env.SEO_REBUILD_WEBHOOK_SECRET?.trim()),
    })),

    // Admin: create article
    create: adminProcedure
      .input(z.object({
        slug: z.string().min(1),
        titleEn: z.string().min(1),
        titleAr: z.string().min(1),
        contentEn: z.string().optional(),
        contentAr: z.string().optional(),
        excerptEn: z.string().optional(),
        excerptAr: z.string().optional(),
        thumbnailUrl: z.string().optional(),
        seoTitleEn: z.string().optional(),
        seoTitleAr: z.string().optional(),
        seoDescriptionEn: z.string().optional(),
        seoDescriptionAr: z.string().optional(),
        socialImageUrl: z.string().optional(),
        authorNameEn: z.string().optional(),
        authorNameAr: z.string().optional(),
        reviewerNameEn: z.string().optional(),
        reviewerNameAr: z.string().optional(),
        sources: z.string().optional(),
        languageAvailability: z.enum(["both", "ar", "en"]).default("both"),
        authorId: z.number().optional(),
        isPublished: z.union([z.boolean(), z.number().min(0).max(1)]).default(0),
        publishedAt: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const article = await db.createArticle({
          ...input,
          isPublished: Boolean(input.isPublished),
        });
        await requestSeoRebuild();
        return article;
      }),

    // Admin: update article
    update: adminProcedure
      .input(z.object({
        id: z.number(),
        slug: z.string().optional(),
        titleEn: z.string().optional(),
        titleAr: z.string().optional(),
        contentEn: z.string().optional(),
        contentAr: z.string().optional(),
        excerptEn: z.string().optional(),
        excerptAr: z.string().optional(),
        thumbnailUrl: z.string().optional(),
        seoTitleEn: z.string().optional(),
        seoTitleAr: z.string().optional(),
        seoDescriptionEn: z.string().optional(),
        seoDescriptionAr: z.string().optional(),
        socialImageUrl: z.string().optional(),
        authorNameEn: z.string().optional(),
        authorNameAr: z.string().optional(),
        reviewerNameEn: z.string().optional(),
        reviewerNameAr: z.string().optional(),
        sources: z.string().optional(),
        languageAvailability: z.enum(["both", "ar", "en"]).optional(),
        authorId: z.number().optional(),
        isPublished: z.union([z.boolean(), z.number().min(0).max(1)]).optional(),
        publishedAt: z.string().optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        const updateData: Record<string, unknown> = { ...data };
        if (data.isPublished !== undefined) updateData.isPublished = Boolean(data.isPublished);
        const article = await db.updateArticle(id, updateData);
        await requestSeoRebuild();
        return article;
      }),

    // Admin: delete article
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        const result = await db.deleteArticle(input.id);
        await requestSeoRebuild();
        return result;
      }),
  }),

  // ============================================================================
  // Package Keys (consolidated key system — admin + key_manager role)
  // ============================================================================
  packageKeys: router({
    list: adminOrRoleProcedure(['key_manager']).input(z.object({keyId:z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),viewerId:z.number().int().optional()}).strict().optional()).query(async ({ctx,input}) => {
      if(input?.viewerId!==undefined&&input.viewerId!==ctx.user.id)throw new TRPCError({code:'FORBIDDEN',message:'The key-list viewer changed. Recheck access.'});
      const keys = input?.keyId ? await db.getAllPackageKeysEnriched(input.keyId) : await db.getAllPackageKeysEnriched();
      // Enrich with package info
      const allPackages = await db.getAllPackages();
      const pkgMap = new Map(allPackages.map(p => [p.id, p]));
      return keys.map(k => ({
        ...k,
        packageName: k.packageId ? (pkgMap.get(k.packageId)?.nameEn || pkgMap.get(k.packageId)?.nameAr || 'Unknown') : null,
        packageNameAr: k.packageId ? (pkgMap.get(k.packageId)?.nameAr || null) : null,
        packageSlug: k.packageId ? (pkgMap.get(k.packageId)?.slug || null) : null,
        packageIncludesLexai: k.packageId ? (pkgMap.get(k.packageId)?.includesLexai ?? null) : null,
        packageDurationDays: k.packageId ? (pkgMap.get(k.packageId)?.durationDays ?? null) : null,
        isUpgrade: k.isUpgrade ?? false,
        isRenewal: k.isRenewal ?? false,
        referredBy: k.referredBy ?? null,
      }));
    }),

    lexaiHolders: adminOrRoleProcedure(['key_manager', 'view_subscriptions']).query(async () => {
      const holders = await db.getComprehensivePackageHolders();
      const allPackages = await db.getAllPackages();
      const pkgMap = new Map(allPackages.map(p => [p.id, p]));
      return holders.map(h => ({
        ...h,
        packageName: h.packageId ? (pkgMap.get(h.packageId)?.nameEn ?? pkgMap.get(h.packageId)?.nameAr ?? 'Comprehensive') : 'Comprehensive',
        packageNameAr: h.packageId ? (pkgMap.get(h.packageId)?.nameAr ?? null) : null,
      }));
    }),

    stats: adminOrRoleProcedure(['key_manager']).input(z.object({viewerId:z.number().int()}).strict().optional()).query(async ({ctx,input}) => {
      if(input&&input.viewerId!==ctx.user.id)throw new TRPCError({code:'FORBIDDEN',message:'The key-statistics viewer changed. Recheck access.'});
      return db.getPackageKeyStatistics();
    }),

    generateKey: adminOrRoleProcedure(['key_manager'])
      .input(z.object({
        packageId: z.number(),
        email: z.string().trim().email().optional(),
        notes: z.string().optional(),
        price: z.number().optional(),
        currency: z.string().optional(),
        entitlementDays: z.number().int().min(1).max(3650).optional(),
        expiresAt: z.string().optional(),
        isUpgrade: z.boolean().optional(),
        isRenewal: z.boolean().optional(),
        keyKind: z.enum(PACKAGE_KEY_KINDS).optional(),
        purpose: z.enum(PACKAGE_KEY_ISSUANCE_PURPOSES).optional(),
        authorizationReason: z.string().trim().max(1000).optional(),
        referredBy: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const policy = getPackageKeyIssuancePolicy(input);
        const isFullAdmin = !!ctx.admin;
        if (policy.keyKind === 'renewal' && policy.purpose === 'commercial') {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Paid renewals must start from a renewal order and confirmed payment. Manual renewal keys are limited to explicit internal or compensation cases.',
          });
        }
        if (!isFullAdmin && (policy.keyKind !== 'renewal' || policy.purpose !== 'commercial')) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Staff Key Managers can issue renewal keys only. Use a full admin login for fresh, upgrade, internal, or compensation keys.',
          });
        }
        const authorizationReason = input.authorizationReason?.trim() || null;
        if (policy.purpose !== 'commercial' && (!authorizationReason || authorizationReason.length < 5)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Internal and compensation keys require a clear authorization reason.',
          });
        }
        const admin = ctx.admin ?? ctx.user;
        const actorType = ctx.admin ? 'admin' as const : 'staff' as const;
        const now = new Date().toISOString();
        const assignedEmail = input.email?.trim() || null;
        if (assignedEmail) {
          const existingKey = await db.getUnusedMatchingPackageKey({
            packageId: input.packageId,
            email: assignedEmail,
            isUpgrade: policy.isUpgrade,
            isRenewal: policy.isRenewal,
          });
          if (existingKey) {
            const expired = !!existingKey.expiresAt && Date.parse(existingKey.expiresAt) < Date.now();
            throw new TRPCError({
              code: 'CONFLICT',
              message: `يوجد مفتاح مطابق غير مستخدم #${existingKey.id}${existingKey.orderId ? ` مرتبط بالطلب #${existingKey.orderId}` : ''}. ${expired ? 'مدّدي آخر موعد لاستخدامه' : 'استخدميه'} أو عطّليه قبل إنشاء بديل. / An unused matching key already exists. ${expired ? 'Extend its redemption deadline' : 'Use it'} or deactivate it before issuing another.`,
            });
          }
        }
        const result = await db.createPackageKey({
          packageId: input.packageId,
          createdBy: admin?.id ?? 0,
          email: assignedEmail,
          notes: input.notes,
          price: input.price,
          currency: input.currency,
          entitlementDays: input.entitlementDays,
          expiresAt: input.expiresAt,
          isUpgrade: policy.isUpgrade,
          isRenewal: policy.isRenewal,
          referredBy: input.referredBy,
          issuanceType: 'manual',
          assignedAt: assignedEmail ? now : null,
          assignedByType: assignedEmail ? actorType : null,
          assignedById: assignedEmail ? (admin?.id ?? 0) : null,
          configurationUpdatedAt: input.entitlementDays || input.expiresAt ? now : null,
          configurationUpdatedByType: input.entitlementDays || input.expiresAt ? actorType : null,
          configurationUpdatedById: input.entitlementDays || input.expiresAt ? (admin?.id ?? 0) : null,
          issuancePurpose: policy.purpose,
          activationPolicy: policy.activationPolicy,
          authorizationReason: authorizationReason
            ?? (policy.activationPolicy === 'order_required' ? 'Awaiting matching completed order' : 'Manual commercial renewal'),
          authorizedByType: actorType,
          authorizedById: admin?.id ?? 0,
          authorizedAt: now,
          transactionPurpose: policy.purpose === 'commercial'
            ? (policy.isUpgrade ? 'upgrade' : policy.isRenewal ? 'renewal' : 'new_sale')
            : null,
        });
        return result;
      }),

    generateBulkKeys: adminOrRoleProcedure(['key_manager'])
      .input(z.object({
        packageId: z.number(),
        quantity: z.number().min(1).max(100),
        notes: z.string().optional(),
        price: z.number().optional(),
        currency: z.string().optional(),
        entitlementDays: z.number().int().min(1).max(3650).optional(),
        expiresAt: z.string().optional(),
        isUpgrade: z.boolean().optional(),
        isRenewal: z.boolean().optional(),
        keyKind: z.enum(PACKAGE_KEY_KINDS).optional(),
        referredBy: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const policy = getPackageKeyIssuancePolicy({ ...input, purpose: 'commercial' });
        if (policy.keyKind === 'renewal') {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Commercial renewal inventory is disabled. Prepare a paid renewal order instead.' });
        }
        if (!ctx.admin) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Bulk commercial key inventory requires a full admin login.',
          });
        }
        const admin = ctx.admin ?? ctx.user;
        const actorType = ctx.admin ? 'admin' as const : 'staff' as const;
        const now = new Date().toISOString();
        const keys = await db.createBulkPackageKeys({
          packageId: input.packageId,
          createdBy: admin?.id ?? 0,
          quantity: input.quantity,
          notes: input.notes,
          price: input.price,
          currency: input.currency,
          entitlementDays: input.entitlementDays,
          expiresAt: input.expiresAt,
          isUpgrade: policy.isUpgrade,
          isRenewal: policy.isRenewal,
          referredBy: input.referredBy,
          configurationUpdatedAt: input.entitlementDays || input.expiresAt ? now : null,
          configurationUpdatedByType: input.entitlementDays || input.expiresAt
            ? actorType
            : null,
          configurationUpdatedById: input.entitlementDays || input.expiresAt ? (admin?.id ?? 0) : null,
          issuancePurpose: 'commercial',
          activationPolicy: policy.activationPolicy,
          authorizationReason: policy.activationPolicy === 'order_required'
            ? 'Bulk commercial inventory awaiting assignment and matching order'
            : 'Bulk commercial renewal inventory',
          authorizedByType: actorType,
          authorizedById: admin?.id ?? 0,
          authorizedAt: now,
          transactionPurpose: policy.isUpgrade ? 'upgrade' : 'new_sale',
        });
        return { count: keys.length };
      }),

    deactivateKey: adminOrRoleProcedure(['key_manager'])
      .input(z.object({ id: z.number(), reason: z.string().optional() }))
      .mutation(async ({ input }) => {
        return db.deactivateRegistrationKey(input.id, input.reason);
      }),

    reactivateKey: adminOrRoleProcedure(['key_manager'])
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        return db.reactivateRegistrationKey(input.id);
      }),

    assignKey: adminOrRoleProcedure(['key_manager'])
      .input(z.object({ id: z.number(), email: z.string().email() }))
      .mutation(async ({ ctx, input }) => {
        try {
          return await db.assignPackageKey({
            keyId: input.id,
            email: input.email,
            assignedByType: ctx.admin ? 'admin' : 'staff',
            assignedById: ctx.admin?.id ?? ctx.user.id,
          });
        } catch (error) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: error instanceof Error ? error.message : 'Failed to assign key',
          });
        }
      }),

    updateUnusedKey: adminOrRoleProcedure(['key_manager'])
      .input(z.object({
        id: z.number().int().positive(),
        entitlementDays: z.number().int().min(1).max(3650),
        expiresAt: z.string().max(50).nullable().optional(),
        configurationNotes: z.string().max(1000).nullable().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        try {
          return await db.updateUnusedPackageKeyConfiguration({
            keyId: input.id,
            entitlementDays: input.entitlementDays,
            expiresAt: input.expiresAt,
            configurationNotes: input.configurationNotes,
            actorType: ctx.admin ? 'admin' : 'staff',
            actorId: ctx.admin?.id ?? ctx.user.id,
          });
        } catch (error) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: error instanceof Error ? error.message : 'Failed to update key configuration',
          });
        }
      }),

    configurationHistory: adminOrRoleProcedure(['key_manager'])
      .input(z.object({ id: z.number().int().positive(), limit: z.number().int().min(1).max(100).optional() }))
      .query(async ({ input }) => db.getPackageKeyConfigurationHistory(input.id, input.limit ?? 20)),

    freeze: adminOrRoleProcedure(['key_manager'])
      .input(z.object({ userId: z.number(), reason: z.string().optional(), frozenUntilDays: z.number().int().min(1).max(365).optional() }))
      .mutation(async ({ input }) => {
        const result = await db.freezeUserSubscriptions(input.userId, input.reason, input.frozenUntilDays);
        return { success: true, ...result };
      }),

    unfreeze: adminOrRoleProcedure(['key_manager'])
      .input(z.object({ userId: z.number() }))
      .mutation(async ({ input }) => {
        const result = await db.unfreezeUserSubscriptions(input.userId);
        return { success: true, ...result };
      }),

    // Authenticated preview only; do not expose key validity to anonymous probes.
    getKeyInfo: protectedProcedure
      .input(z.object({ keyCode: z.string() }))
      .query(async ({ input }) => {
        const key = await db.getRegistrationKeyByCode(input.keyCode);
        if (!key) return { exists: false, keyType: null };
        return {
          exists: true,
          isActive: key.isActive,
          activatedAt: key.activatedAt,
          keyType: key.packageId ? 'package' as const : (key.courseId > 0 ? 'course' as const : key.courseId === 0 ? 'lexai' as const : 'recommendation' as const),
          packageId: key.packageId,
          entitlementDays: key.entitlementDays,
        };
      }),

    // Public: activate a package key (requires email; will resolve user)
    activateKey: protectedProcedure
      .input(z.object({
        keyCode: z.string().min(1),
      }))
      .mutation(async ({ input, ctx }) => {
        const result = await db.activatePackageKey(input.keyCode, ctx.user.email, ctx.user.id, {
          ipAddress: getRequestIp(ctx.req),
          userAgent: getRequestUserAgent(ctx.req),
        });
        if (result.success) {
          if (!result.isRenewal && !result.isUpgrade) {
            try {
              if (await db.ensureStudentSupportWelcome(ctx.user.id)) deferSupportReplyEmailDrain(ctx);
            } catch (error) {
              // Keep the student's successful activation intact. Chat entry retries this.
              logger.error('[STUDENT WELCOME] Activation follow-up failed', { userId: ctx.user.id, error });
            }
          }
          // Auto-award referral points (if user was referred)
          try { await db.activateReferral(ctx.user.id); } catch {}
        }
        return result;
      }),

    // Upgrade leaderboard: monthly stats by referrer
    upgradeStats: adminOrRoleProcedure(['key_manager'])
      .input(z.object({ month: z.string().optional() }).optional())
      .query(async ({ input }) => {
        return db.getUpgradeStatistics(input?.month);
      }),
  }),

  clientProfiles: router({
    getProfile: adminOrRoleProcedure([
      'support',
      'lexai_support',
      'finance_manager',
      'finance_viewer',
      'key_manager',
      'plan_manager',
      'client_lookup',
      'view_progress',
      'view_recommendations',
      'view_subscriptions',
      'view_quizzes',
      'manage_client_notifications',
    ])
      .input(z.object({ userId: z.number() }))
      .query(async ({ ctx, input }) => {
        if (!ctx.user) {
          throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not authenticated' });
        }

        const canViewTimeline = !!ctx.admin || await db.hasAnyRole(ctx.user.id, ['view_progress']);
        const canManageAccountAccess = !!ctx.admin || await db.hasAnyRole(ctx.user.id, ['support']);
        const canManageClientNotifications = !!ctx.admin || await db.hasAnyRole(ctx.user.id, ['manage_client_notifications']);
        const financeActor = await db.resolveFinanceActor({ adminId: ctx.admin?.id ?? null, userId: ctx.user.id });
        const canRecordFinancialRefund = financeActor?.access === 'owner' || financeActor?.access === 'manager';
        const canViewClientPayments = !!ctx.admin || await db.hasAnyRole(ctx.user.id, CLIENT_PAYMENT_SUMMARY_ROLES);
        const profile = await db.getAdminClientProfile(input.userId, {
          includeTimeline: canViewTimeline, includePayments: canViewClientPayments,
        });

        return {
          ...profile,
          // Limited lookup roles retain access context but receive no monetary
          // evidence or legacy key-price totals in the payload.
          ...(!canViewClientPayments ? {
            paymentSummary: undefined,
            accountManagement: { ...profile.accountManagement, sales: [], refunds: [] },
          } : {}),
          permissions: {
            canViewClientPayments,
            canViewTimeline,
            canManageAccountAccess,
            canManageClientNotifications,
            canRecordFinancialRefund,
          },
        };
      }),
    blockAccess: adminOrRoleProcedure(['support'])
      .input(z.object({
        userId: z.number().int().positive(),
        reason: z.string().trim().min(5).max(1000),
        deactivateServices: z.boolean().default(false),
        refund: z.object({
          requestId: z.string().uuid(),
          registrationKeyId: z.number().int().positive(),
          amountIls: z.number().positive().max(1_000_000),
          method: z.enum(['bank_transfer', 'cash', 'other']),
          reference: z.string().trim().max(255).nullable().optional(),
          refundedAt: z.string().datetime(),
        }).nullable().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (input.refund) {
          const financeActor = await db.resolveFinanceActor({ adminId: ctx.admin?.id ?? null, userId: ctx.user.id });
          if (!financeActor || (financeActor.access !== 'owner' && financeActor.access !== 'manager')) {
            throw new TRPCError({ code: 'FORBIDDEN', message: 'Finance owner or manager authority is required to record a refund.' });
          }
        }
        const actor = ctx.admin
          ? { type: 'admin' as const, id: ctx.admin.id }
          : { type: 'support' as const, id: ctx.user.id };
        try {
          return await db.blockClientAccount({ ...input, actor });
        } catch (error) {
          const message = error instanceof Error ? error.message : '';
          const isSafeBusinessError = [
            /Only a client account/,
            /clear reason/,
            /Select an activated paid package sale/,
            /Refund amount/,
            /Refund date/,
            /financial period is locked/i,
          ].some((pattern) => pattern.test(message));
          if (!isSafeBusinessError) {
            logger.error('[ACCOUNT_ACCESS] Failed to restrict client account', {
              userId: input.userId,
              error: message || 'Unknown error',
            });
          }
          throw new TRPCError({
            code: isSafeBusinessError ? 'BAD_REQUEST' : 'INTERNAL_SERVER_ERROR',
            message: isSafeBusinessError ? message : 'The account decision could not be saved',
          });
        }
      }),
    setRecommendationNotifications: adminOrRoleProcedure(['manage_client_notifications'])
      .input(z.object({
        userId: z.number().int().positive(),
        disabled: z.boolean(),
        reason: z.string().trim().min(5).max(1000),
      }))
      .mutation(async ({ ctx, input }) => {
        const actor = ctx.admin
          ? { type: 'admin' as const, id: ctx.admin.id }
          : { type: 'support' as const, id: ctx.user.id };
        try {
          return await db.setClientRecommendationNotifications({ ...input, actor });
        } catch (error) {
          const message = error instanceof Error ? error.message : '';
          const isSafeBusinessError = [
            /Only a client account/,
            /clear reason/,
          ].some((pattern) => pattern.test(message));
          if (!isSafeBusinessError) {
            logger.error('[CLIENT_NOTIFICATIONS] Failed to update recommendation notifications', {
              userId: input.userId,
              error: message || 'Unknown error',
            });
          }
          throw new TRPCError({
            code: isSafeBusinessError ? 'BAD_REQUEST' : 'INTERNAL_SERVER_ERROR',
            message: isSafeBusinessError ? message : 'The notification decision could not be saved',
          });
        }
      }),
    restoreAccess: adminOrRoleProcedure(['support'])
      .input(z.object({
        userId: z.number().int().positive(),
        reason: z.string().trim().min(5).max(1000),
      }))
      .mutation(async ({ ctx, input }) => {
        const actor = ctx.admin
          ? { type: 'admin' as const, id: ctx.admin.id }
          : { type: 'support' as const, id: ctx.user.id };
        try {
          return await db.restoreClientAccountAccess({ ...input, actor });
        } catch (error) {
          const message = error instanceof Error ? error.message : '';
          const isSafeBusinessError = [
            /Only a client account/,
            /not currently blocked/,
            /clear reason/,
          ].some((pattern) => pattern.test(message));
          if (!isSafeBusinessError) {
            logger.error('[ACCOUNT_ACCESS] Failed to restore client account', {
              userId: input.userId,
              error: message || 'Unknown error',
            });
          }
          throw new TRPCError({
            code: isSafeBusinessError ? 'BAD_REQUEST' : 'INTERNAL_SERVER_ERROR',
            message: isSafeBusinessError ? message : 'The account decision could not be saved',
          });
        }
      }),
  }),

  // ============================================================================
  // Admin Reports
  // ============================================================================
  reports: router({
    customerAccess: adminOrRoleProcedure(CLIENT_REPORT_ROLES)
      .input(z.object({ viewerId: z.number().int() }).strict())
      .query(async ({ ctx, input }) => {
        if (input.viewerId !== ctx.user.id) throw new TRPCError({ code: 'FORBIDDEN' });
        const canViewClientPayments = !!ctx.admin || await db.hasAnyRole(ctx.user.id, CLIENT_PAYMENT_SUMMARY_ROLES);
        return { viewerId: ctx.user.id, canViewClientPayments, accessVersion: canViewClientPayments ? 'payments' : 'operations' };
      }),
    customers: adminOrRoleProcedure(CLIENT_REPORT_ROLES)
      .input(z.object({
        viewerId: z.number().int(), accessVersion: z.enum(['payments', 'operations']),
        search: z.string().trim().max(200).default(''), country: z.string().max(110).default(''),
        sort: z.enum(CUSTOMER_REPORT_SORTS).default('registered'), direction: z.enum(['asc', 'desc']).default('desc'),
        page: z.number().int().min(1).max(1_000_000).default(1), pageSize: z.union([z.literal(10), z.literal(20), z.literal(50)]).default(20),
        includePayments: z.boolean().default(false), exportAll: z.boolean().default(false),
      }).strict())
      .query(async ({ ctx, input }) => {
        if (input.viewerId !== ctx.user.id) throw new TRPCError({ code: 'FORBIDDEN' });
        const canViewClientPayments = !!ctx.admin || await db.hasAnyRole(ctx.user.id, CLIENT_PAYMENT_SUMMARY_ROLES);
        const accessVersion = canViewClientPayments ? 'payments' : 'operations';
        if (input.accessVersion !== accessVersion || (input.includePayments && !canViewClientPayments)) throw new TRPCError({ code: 'FORBIDDEN' });
        try {
          return await db.getCustomerReport({ viewerId: ctx.user.id, accessVersion, canViewClientPayments, paymentsEnabled: true }, input);
        } catch (error) {
          if (error instanceof CustomerReportError) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: error.message });
          throw error;
        }
      }),
    studentsPage: adminOrRoleProcedure(CLIENT_REPORT_ROLES)
      .input(z.object({viewerId:z.number().int(),accessVersion:z.enum(['payments','operations']),search:z.string().trim().max(200).default(''),country:z.string().max(110).default(''),packageFilter:z.enum(['all','active','none']).default('all'),sort:z.enum(['name','email','location','package','spent','renewals','registered','lastSignIn']).default('registered'),direction:z.enum(['asc','desc']).default('desc'),page:z.number().int().min(1).max(1_000_000).default(1),pageSize:z.union([z.literal(10),z.literal(25),z.literal(50)]).default(10),includePayments:z.boolean().default(false),exportAll:z.boolean().default(false)}).strict())
      .query(async({ctx,input})=>{
        const canViewClientPayments=!!ctx.admin||await db.hasAnyRole(ctx.user.id,CLIENT_PAYMENT_SUMMARY_ROLES),accessVersion=canViewClientPayments?'payments':'operations';
        if(input.viewerId!==ctx.user.id||input.accessVersion!==accessVersion||input.includePayments&&!canViewClientPayments)throw new TRPCError({code:'FORBIDDEN'});
        const specialSort=['package','lastSignIn','location'].includes(input.sort)?input.sort as 'package'|'lastSignIn'|'location':undefined;
        try{return await db.getStudentDirectory({viewerId:ctx.user.id,accessVersion,canViewClientPayments,paymentsEnabled:true},{...input,sort:specialSort?'registered':input.sort==='spent'?'paid':input.sort as 'name'|'email'|'renewals'|'registered',directory:{packageFilter:input.packageFilter,sort:specialSort,includePaymentTotal:!input.exportAll}});}
        catch(error){if(error instanceof CustomerReportError)throw new TRPCError({code:'PRECONDITION_FAILED',message:error.message});throw error;}
      }),
    subscribers: adminOrRoleProcedure(CLIENT_REPORT_ROLES).query(async ({ ctx }) => {
      const canViewClientPayments = !!ctx.admin || await db.hasAnyRole(ctx.user.id, CLIENT_PAYMENT_SUMMARY_ROLES);
      const rows = await db.getSubscribersReport({ includePayments: canViewClientPayments });
      // Legacy monetary fields remain available only to authorized client
      // support/admin readers; the corrected UI never treats them as cash.
      return rows.map(row => {
        if (canViewClientPayments) return { ...row, canViewClientPayments: true };
        const { paymentSummary, totalSpentIls, grossSpentIls, refundedIls, ...operational } = row;
        return { ...operational, canViewClientPayments: false };
      });
    }),

    recommendationAudience: supportStaffProcedure.query(async () => {
      return db.getRecommendationAudienceSummary();
    }),
    revenue: adminProcedure.query(async () => {
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'The activation-based revenue endpoint is retired. Use financialReports.dashboard for cash-basis revenue or reports.activationActivity for operational activation activity.',
      });
    }),
    activationActivity: adminProcedure.query(async () => {
      return db.getActivationActivityReport(500);
    }),
    expirations: adminProcedure.query(async () => {
      return db.getSubscriptionExpiryReport();
    }),
    learningProgress: adminOrRoleProcedure(['plan_manager'])
      .query(async () => {
        return db.getAdminLearningProgressReport();
      }),
  }),

  // ============================================================================
  // Jobs / Careers System
  // ============================================================================
  jobs: router({
    // Public: list active jobs
    list: publicProcedure.query(async () => {
      return db.getActiveJobs();
    }),

    // Public: get single job with questions
    getWithQuestions: publicProcedure
      .input(z.object({ jobId: z.number() }))
      .query(async ({ input }) => {
        const job = await db.getJobById(input.jobId);
        if (!job || !job.isActive) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Job not found' });
        }
        const questions = await db.getQuestionsForJob(input.jobId);
        return { job, questions };
      }),

    // Public: submit application with CV upload
    submitApplication: publicProcedure
      .input(z.object({
        jobId: z.number(),
        applicantName: z.string().min(2).max(200),
        email: z.string().email().max(320),
        phone: z.string().min(5).max(30),
        country: z.string().max(100).optional(),
        cvBase64: z.string().max(7_500_000).optional(), // ~5MB base64
        cvFileName: z.string().max(255).optional(),
        cvContentType: z.string().max(100).optional(),
        answers: z.array(z.object({
          questionId: z.number(),
          answer: z.string().min(1).max(5000),
        })),
      }))
      .mutation(async ({ input }) => {
        // Validate job exists and is active
        const job = await db.getJobById(input.jobId);
        if (!job || !job.isActive) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'الوظيفة غير موجودة أو غير مفعلة' });
        }

        // CV upload to R2
        let cvFileUrl: string | undefined;
        let cvFileKey: string | undefined;

        if (input.cvBase64 && input.cvFileName && input.cvContentType) {
          // Validate file type
          const allowedTypes = [
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          ];
          if (!allowedTypes.includes(input.cvContentType)) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'يُسمح فقط بملفات PDF أو DOC أو DOCX' });
          }

          // Validate file size (~5MB before base64 encoding)
          const sizeEstimate = (input.cvBase64.length * 3) / 4;
          if (sizeEstimate > 5 * 1024 * 1024) {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'يجب أن يكون حجم الملف أقل من 5 ميجابايت' });
          }

          // Sanitize filename
          const safeFileName = input.cvFileName.replace(/[^a-zA-Z0-9._-]/g, '_');
          const timestamp = Date.now();
          const key = `cvs/${timestamp}_${safeFileName}`;

          try {
            const workerEnv = getWorkerEnv();
            if (workerEnv?.VIDEOS_BUCKET) {
              const buffer = Uint8Array.from(atob(input.cvBase64), c => c.charCodeAt(0));
              const result = await storagePutR2(
                workerEnv.VIDEOS_BUCKET,
                key,
                buffer,
                input.cvContentType
              );
              cvFileUrl = result.url;
              cvFileKey = result.key;
            }
          } catch (err) {
            logger.error('CV upload failed', { error: err instanceof Error ? err.message : String(err) });
            throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'فشل رفع السيرة الذاتية' });
          }
        }

        // Create application
        const applicationId = await db.createJobApplication({
          jobId: input.jobId,
          applicantName: input.applicantName,
          email: input.email,
          phone: input.phone,
          country: input.country,
          cvFileUrl,
          cvFileKey,
        });

        // Save answers
        if (input.answers.length > 0) {
          await db.createJobApplicationAnswers(
            input.answers.map(a => ({
              applicationId,
              questionId: a.questionId,
              answer: a.answer,
            }))
          );
        }

        return { success: true, applicationId };
      }),

    // Admin: list all jobs (including inactive)
    adminList: adminOrRoleProcedure(['student_job_eligibility_manager']).query(async () => {
      return db.getAllJobs();
    }),

    // Admin: create job
    create: adminProcedure
      .input(z.object({
        titleAr: z.string().min(1),
        titleEn: z.string().min(1),
        descriptionAr: z.string().min(1),
        descriptionEn: z.string().optional(),
        sortOrder: z.number().optional(),
      }))
      .mutation(async ({ input }) => {
        const id = await db.createJob(input);
        return { id, isActive: false };
      }),

    // Admin: update job
    update: adminProcedure
      .input(z.object({
        id: z.number(),
        titleAr: z.string().optional(),
        titleEn: z.string().optional(),
        descriptionAr: z.string().optional(),
        descriptionEn: z.string().optional(),
        sortOrder: z.number().optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        const job = await db.updateJob(id, data);
        if (!job) throw new TRPCError({ code: 'NOT_FOUND', message: 'Job not found' });
        return job;
      }),

    setPublished: adminProcedure
      .input(z.object({ id: z.number().int().positive(), isActive: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        try {
          return await db.setJobPublished(input.id, input.isActive, ctx.user.id);
        } catch (error) {
          throwStudentJobEligibilityRouteError(error);
        }
      }),

    // Admin: list all questions
    listQuestions: adminProcedure.query(async () => {
      return db.getAllJobQuestions();
    }),

    // Admin: create question
    createQuestion: adminProcedure
      .input(z.object({
        jobId: z.number().nullable(),
        questionAr: z.string().min(1),
        questionEn: z.string().optional(),
        sortOrder: z.number().optional(),
      }))
      .mutation(async ({ input }) => {
        const id = await db.createJobQuestion(input);
        return { id };
      }),

    // Admin: update question
    updateQuestion: adminProcedure
      .input(z.object({
        id: z.number(),
        jobId: z.number().nullable().optional(),
        questionAr: z.string().optional(),
        questionEn: z.string().optional(),
        sortOrder: z.number().optional(),
        isActive: z.boolean().optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        await db.updateJobQuestion(id, data);
        return { success: true };
      }),

    // Admin: delete question
    deleteQuestion: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        await db.deleteJobQuestion(input.id);
        return { success: true };
      }),

    // Admin: list applications with optional filters
    listApplications: adminProcedure
      .input(z.object({
        jobId: z.number().optional(),
        status: z.string().optional(),
      }).optional())
      .query(async ({ input }) => {
        const apps = await db.getJobApplications(input ?? undefined);
        // Attach job title for display
        const allJobs = await db.getAllJobs();
        const jobMap = new Map(allJobs.map(j => [j.id, j]));
        return apps.map(a => ({ ...a, jobTitle: jobMap.get(a.jobId)?.titleAr || '—' }));
      }),

    // Admin: get single application details with answers
    getApplication: adminProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        const app = await db.getJobApplicationById(input.id);
        if (!app) throw new TRPCError({ code: 'NOT_FOUND', message: 'Application not found' });
        const answers = await db.getJobApplicationAnswers(input.id);
        const questions = await db.getAllJobQuestions();
        const questionMap = new Map(questions.map(q => [q.id, q]));
        return {
          ...app,
          answers: answers.map(a => ({
            ...a,
            questionText: questionMap.get(a.questionId)?.questionAr || '—',
          })),
        };
      }),

    // Admin: update application status
    updateStatus: adminProcedure
      .input(z.object({
        id: z.number(),
        status: z.enum(['new', 'reviewed', 'shortlisted', 'rejected']),
      }))
      .mutation(async ({ input }) => {
        await db.updateJobApplicationStatus(input.id, input.status);
        return { success: true };
      }),

    // Admin: stats
    stats: adminProcedure.query(async () => {
      return db.getJobApplicationStats();
    }),

    // Admin: AI screening – send applicant answers to LLM for evaluation
    aiScreen: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        const app = await db.getJobApplicationById(input.id);
        if (!app) throw new TRPCError({ code: 'NOT_FOUND', message: 'Application not found' });

        const answers = await db.getJobApplicationAnswers(input.id);
        const questions = await db.getAllJobQuestions();
        const questionMap = new Map(questions.map(q => [q.id, q]));
        const job = await db.getJobById(app.jobId);

        // Build Q&A text
        const qaText = answers.map(a => {
          const q = questionMap.get(a.questionId);
          return `السؤال: ${q?.questionAr || '—'}\nالإجابة: ${a.answer}`;
        }).join('\n\n');

        const systemPrompt = `أنت خبير موارد بشرية ومتخصص في تقييم المرشحين للوظائف. مهمتك تقييم إجابات المتقدم على أسئلة التقديم وإعطاء توصية واضحة.

قيّم المتقدم من 1 إلى 10 بناءً على:
1. جودة الإجابات ومدى تفصيلها
2. الخبرة والمؤهلات المذكورة
3. مدى ملاءمة المتقدم للوظيفة
4. مهارات التواصل الظاهرة من الإجابات

أجب بالعربية فقط بالشكل التالي:
### التقييم: X/10

### نقاط القوة:
- ...

### نقاط الضعف:
- ...

### التوصية:
(مرشح بشدة / مرشح / يحتاج مقابلة / غير مناسب)

### ملاحظات إضافية:
- ...`;

        const userMessage = `الوظيفة: ${job?.titleAr || '—'}
الوصف: ${job?.descriptionAr || '—'}

المتقدم: ${app.applicantName}
البريد: ${app.email}
الهاتف: ${app.phone}
الدولة: ${app.country || '—'}

--- الإجابات ---
${qaText}`;

        if (!ENV.openaiApiKey) {
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'مفتاح OpenAI غير مُعد' });
        }

        let data: any;
        try {
          data = await invokeOpenAiChatCompletion({
            usage: {
              endpoint: 'jobs.aiScreen',
              featureName: 'jobs',
              flowType: 'job_application',
              flowId: `job-application-${app.id}`,
              actionType: 'screen_application',
              requestMode: 'text',
              metadata: JSON.stringify({ jobId: app.jobId, applicationId: app.id }),
            },
            body: {
            model: ACADEMY_AI_MODEL,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userMessage },
            ],
            max_tokens: 1000,
            temperature: 0.3,
            },
          });
        } catch (error) {
          logger.error('AI screening failed', {
            applicationId: app.id,
            error: error instanceof Error ? error.message : String(error),
          });
          throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'فشل تقييم الذكاء الاصطناعي' });
        }

        const recommendation = data.choices?.[0]?.message?.content || 'لا توجد نتيجة';

        return { recommendation };
      }),

    // Admin: send interview invitation email to a single applicant
    sendInterviewInvite: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const app = await db.getJobApplicationById(input.id);
        if (!app) throw new TRPCError({ code: 'NOT_FOUND', message: 'Application not found' });

        try {
          await sendJobInterviewInviteEmail(app.email, app.applicantName);
          await db.markInterviewInviteSent(input.id);
          await db.createJobInviteLog({
            jobId: app.jobId,
            applicationId: app.id,
            recipientEmail: app.email,
            recipientName: app.applicantName,
            sendType: 'single',
            success: true,
            sentByAdminId: ctx.admin?.id ?? null,
          });
          return { success: true, sentTo: app.email };
        } catch (error) {
          await db.createJobInviteLog({
            jobId: app.jobId,
            applicationId: app.id,
            recipientEmail: app.email,
            recipientName: app.applicantName,
            sendType: 'single',
            success: false,
            errorMessage: error instanceof Error ? error.message : String(error),
            sentByAdminId: ctx.admin?.id ?? null,
          });
          throw error;
        }
      }),

    // Admin: send the same interview invite to a test inbox without touching applicant records
    sendInterviewInviteTest: adminProcedure
      .input(z.object({
        email: z.string().email(),
        applicantName: z.string().min(1).max(120).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const applicantName = input.applicantName || "مرشح تجريبي";
        try {
          await sendJobInterviewInviteEmail(input.email, applicantName);
          await db.createJobInviteLog({
            recipientEmail: input.email,
            recipientName: applicantName,
            sendType: 'test',
            success: true,
            sentByAdminId: ctx.admin?.id ?? null,
          });
          return { success: true, sentTo: input.email, replyToMailbox: ENV.emailFrom || "support@xflexacademy.com" };
        } catch (error) {
          await db.createJobInviteLog({
            recipientEmail: input.email,
            recipientName: applicantName,
            sendType: 'test',
            success: false,
            errorMessage: error instanceof Error ? error.message : String(error),
            sentByAdminId: ctx.admin?.id ?? null,
          });
          throw error;
        }
      }),

    // Admin: send interview invitation to shortlisted applicants.
    // If jobId is provided, only shortlisted candidates for that job are targeted.
    sendInterviewInviteBulk: adminProcedure
      .input(z.object({ jobId: z.number().optional() }).optional())
      .mutation(async ({ ctx, input }) => {
        const shortlisted = await db.getShortlistedApplicationsFiltered(input?.jobId);
        const pending = shortlisted.filter(a => !a.interviewInviteSentAt);

        const results: { id: number; email: string; success: boolean; error?: string }[] = [];
        for (const app of pending) {
          try {
            await sendJobInterviewInviteEmail(app.email, app.applicantName);
            await db.markInterviewInviteSent(app.id);
            await db.createJobInviteLog({
              jobId: app.jobId,
              applicationId: app.id,
              recipientEmail: app.email,
              recipientName: app.applicantName,
              sendType: 'bulk',
              success: true,
              sentByAdminId: ctx.admin?.id ?? null,
            });
            results.push({ id: app.id, email: app.email, success: true });
          } catch (e) {
            await db.createJobInviteLog({
              jobId: app.jobId,
              applicationId: app.id,
              recipientEmail: app.email,
              recipientName: app.applicantName,
              sendType: 'bulk',
              success: false,
              errorMessage: e instanceof Error ? e.message : String(e),
              sentByAdminId: ctx.admin?.id ?? null,
            });
            results.push({ id: app.id, email: app.email, success: false, error: e instanceof Error ? e.message : String(e) });
          }
        }

        const sent = results.filter(r => r.success).length;
        const failed = results.filter(r => !r.success).length;
        return { sent, failed, results, scopeJobId: input?.jobId ?? null };
      }),

    inviteHistory: adminProcedure
      .input(z.object({ limit: z.number().min(1).max(200).optional(), jobId: z.number().optional() }).optional())
      .query(async ({ input }) => {
        const logs = await db.getJobInviteLogs({ limit: input?.limit, jobId: input?.jobId });
        const allJobs = await db.getAllJobs();
        const jobMap = new Map(allJobs.map(j => [j.id, j.titleAr]));
        return logs.map(log => ({
          ...log,
          jobTitle: log.jobId ? (jobMap.get(log.jobId) || '—') : (log.sendType === 'test' ? 'اختبار' : 'كل الوظائف'),
        }));
      }),
  }),

  // ============================================================================
  // Student Job Eligibility (Phase 5)
  // ============================================================================
  studentJobEligibility: router({
    availability: protectedProcedure.query(async () => {
      const flag = await db.getAdminSetting(STUDENT_JOB_ELIGIBILITY_FEATURE_FLAG);
      return { enabled: isStudentJobEligibilityEnabled(flag) };
    }),

    myProfile: protectedProcedure.query(async ({ ctx }) => {
      await requireStudentJobEligibilityEnabled();
      return db.getStudentJobProfile(ctx.user.id);
    }),

    updateMyProfile: protectedProcedure
      .input(z.object({
        headline: shortStudentJobText.optional(),
        skills: longStudentJobText.optional(),
        experienceSummary: longStudentJobText.optional(),
        portfolioUrl: z.string().trim().url().max(500).or(z.literal("")).optional(),
        cvUrl: z.string().trim().url().max(500).or(z.literal("")).optional(),
        preferredRole: shortStudentJobText.optional(),
        availability: shortStudentJobText.optional(),
      }).refine((value) => Object.values(value).some((field) => field !== undefined), {
        message: "Provide at least one profile field to update",
      }))
      .mutation(async ({ ctx, input }) => {
        await requireStudentJobEligibilityEnabled();
        return db.upsertStudentJobProfile({
          userId: ctx.user.id,
          ...input,
        });
      }),

    myOpportunities: protectedProcedure.query(async ({ ctx }) => {
      await requireStudentJobEligibilityEnabled();
      return db.getStudentJobOpportunities(ctx.user.id);
    }),

    submitReview: protectedProcedure
      .input(z.object({
        jobId: z.number().int().positive(),
        studentNote: longStudentJobText.optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        await requireStudentJobEligibilityEnabled();
        let review;
        try {
          review = await db.submitStudentJobEligibilityReview({
            userId: ctx.user.id,
            jobId: input.jobId,
            studentNote: input.studentNote,
          });
        } catch (error) {
          throwStudentJobEligibilityRouteError(error);
        }
        await db.notifyStaffByEvent('job_eligibility_review_requested', {
          titleEn: `Job eligibility review requested by ${ctx.user.name || ctx.user.email}`,
          titleAr: `طلب مراجعة أهلية وظيفية من ${ctx.user.name || ctx.user.email}`,
          metadata: { userId: ctx.user.id, jobId: input.jobId, reviewId: review.id },
        }).catch(() => {});
        return review;
      }),

    adminJobs: adminOrRoleProcedure(["student_job_eligibility_manager"]).query(
      async () => {
        const jobs = await db.getAllJobs();
        return jobs.map(job => ({
          id: job.id,
          titleAr: job.titleAr,
          titleEn: job.titleEn,
          isActive: job.isActive,
        }));
      }
    ),

    adminRules: adminOrRoleProcedure(['student_job_eligibility_manager']).query(async () => {
      return db.listStudentJobEligibilityRules();
    }),

    adminUpsertRule: adminOrRoleProcedure(['student_job_eligibility_manager'])
      .input(z.object({
        jobId: z.number().int().positive(),
        minCompletedEpisodes: z.number().int().min(0).max(10000).optional(),
        minPassedQuizzes: z.number().int().min(0).max(10000).optional(),
        minPointsBalance: z.number().int().min(0).max(1000000).optional(),
        requireActiveSubscription: z.boolean().optional(),
        requireProfile: z.boolean().optional(),
        requireAdminReview: z.boolean().optional(),
        isEnabled: z.boolean().optional(),
        instructions: longStudentJobText.optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const job = await db.getJobById(input.jobId);
        if (!job) throw new TRPCError({ code: "NOT_FOUND", message: "Job not found" });
        if (job.isActive && input.isEnabled === false) {
          throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Unpublish the job before disabling its eligibility rule" });
        }
        return db.upsertStudentJobEligibilityRule({ ...input, actorUserId: ctx.user.id });
      }),

    adminReviews: adminOrRoleProcedure(['student_job_eligibility_manager'])
      .input(z.object({
        status: studentJobReviewStatusSchema.optional(),
        jobId: z.number().int().positive().optional(),
        limit: z.number().int().min(1).max(200).optional(),
      }).optional())
      .query(async ({ input }) => {
        return db.listStudentJobEligibilityReviews(input);
      }),

    adminReviewDecision: adminOrRoleProcedure(['student_job_eligibility_manager'])
      .input(
        z.object({
          reviewId: z.number().int().positive(),
          status: studentJobDecisionStatusSchema,
          adminNote: longStudentJobText.optional(),
        }).superRefine((input, ctx) => {
          if (
            (input.status === "returned" || input.status === "ineligible") &&
            !input.adminNote?.trim()
          ) {
            ctx.addIssue({
              code: "custom",
              path: ["adminNote"],
              message:
                "An admin note is required for returned or ineligible decisions",
            });
          }
        }),
      )
      .mutation(async ({ ctx, input }) => {
        try {
          return await db.reviewStudentJobEligibility({
            reviewId: input.reviewId,
            status: input.status,
            adminNote: input.adminNote,
            actorUserId: ctx.user.id,
          });
        } catch (error) {
          throwStudentJobEligibilityRouteError(error);
        }
      }),

    adminAuditLog: adminOrRoleProcedure(['student_job_eligibility_manager'])
      .input(z.object({
        userId: z.number().int().positive().optional(),
        jobId: z.number().int().positive().optional(),
        limit: z.number().int().min(1).max(200).optional(),
      }).optional())
      .query(async ({ input }) => {
        return db.listStudentJobEligibilityAuditLogs(input);
      }),
  }),

  // ============================================================================
  // Global Search (Phase 3)
  // ============================================================================
  search: router({
    public: publicProcedure
      .input(z.object({ query: z.string().min(1).max(200) }))
      .query(async ({ input }) => {
        return db.globalSearch(input.query);
      }),
    admin: adminProcedure
      .input(z.object({ query: z.string().min(1).max(200) }))
      .query(async ({ input }) => {
        return db.adminGlobalSearch(input.query);
      }),
  }),

  // ============================================================================
  // Course Reviews / Star Ratings (Phase 4)
  // ============================================================================
  reviews: router({
    // Public: get approved reviews for a course
    byCourse: publicProcedure
      .input(z.object({ courseId: z.number() }))
      .query(async ({ input }) => {
        return db.getCourseReviews(input.courseId, true);
      }),

    // Public: get average rating for a course
    averageRating: publicProcedure
      .input(z.object({ courseId: z.number() }))
      .query(async ({ input }) => {
        return db.getCourseAverageRating(input.courseId);
      }),

    // Student: submit a review
    submit: protectedProcedure
      .input(z.object({
        courseId: z.number(),
        rating: z.number().min(1).max(5),
        comment: z.string().max(2000).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const review = await db.createCourseReview({
          userId: ctx.user.id, courseId: input.courseId,
          rating: input.rating, comment: input.comment,
        });
        // Auto-award points for review
        try { await db.autoAwardPoints(ctx.user.id, 'review', { referenceId: input.courseId, referenceType: 'review' }); } catch {}
        return review;
      }),

    // Admin: list all reviews with filters
    listAll: adminProcedure
      .input(z.object({
        courseId: z.number().optional(),
        isApproved: z.boolean().optional(),
      }).optional())
      .query(async ({ input }) => {
        return db.getAllReviews(input ?? undefined);
      }),

    // Admin: approve/reject a review
    moderate: adminProcedure
      .input(z.object({ reviewId: z.number(), isApproved: z.boolean() }))
      .mutation(async ({ input }) => {
        await db.updateReviewApproval(input.reviewId, input.isApproved);
        return { success: true };
      }),

    // Admin: delete a review
    delete: adminProcedure
      .input(z.object({ reviewId: z.number() }))
      .mutation(async ({ input }) => {
        await db.deleteReview(input.reviewId);
        return { success: true };
      }),
  }),

  // ============================================================================
  // User Notifications (Phase 4)
  // ============================================================================
  notifications: router({
    // Student: get my notifications
    list: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      return db.getUserNotifications(ctx.user.id);
    }),

    // Student: unread count
    unreadCount: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) return { count: 0 };
      return { count: await db.getUnreadNotificationCount(ctx.user.id) };
    }),

    // Student: mark one as read
    markRead: protectedProcedure
      .input(z.object({ notificationId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        await db.markNotificationRead(input.notificationId, ctx.user.id);
        return { success: true };
      }),

    // Student: mark all as read
    markAllRead: protectedProcedure.mutation(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      await db.markAllNotificationsRead(ctx.user.id);
      return { success: true };
    }),

    // Admin: send notification to specific users (+ optional email)
    send: adminProcedure
      .input(z.object({
        userIds: z.array(z.number()).min(1).max(1000),
        type: z.string().optional(),
        titleEn: z.string().max(200).optional(),
        titleAr: z.string().min(1).max(200),
        contentEn: z.string().max(2000).optional(),
        contentAr: z.string().max(2000).optional(),
        actionUrl: z.string().max(500).optional(),
        sendEmail: z.boolean().optional(),
        featureId: z.enum(ADMIN_FEATURE_IDS).optional(),
      }))
      .mutation(async ({ input }) => {
        // Fallback: if English title is empty, use Arabic
        const titleEn = input.titleEn?.trim() || input.titleAr;
        const contentEn = input.contentEn?.trim() || input.contentAr;
        const batchId = `batch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const userIds = [...new Set(input.userIds)];

        // Send branded email immediately. For one recipient the student is the
        // To address; for multiple recipients, support is To and students are
        // hidden in BCC so a bulk announcement does not spend hours draining one
        // recipient per outbox row.
        let emailPreparation: {
          recipients: Array<{ userId: number; email: string }>;
          rendered: ReturnType<typeof buildAnnouncementEmail>;
        } | null = null;
        if (input.sendEmail) {
          const users = await db.getAllUsers();
          const userMap = new Map(users.map((u: any) => [u.id, u.email]));
          const recipients = userIds
            .map((userId) => ({ userId, email: userMap.get(userId) }))
            .filter(
              (recipient): recipient is { userId: number; email: string } =>
                !!recipient.email,
            );
          preflightAdminNotificationEmail({ recipients });
          emailPreparation = {
            recipients,
            rendered: buildAnnouncementEmail({
              subject: input.titleAr,
              titleAr: input.titleAr,
              contentAr: input.contentAr || '',
              titleEn: input.titleEn?.trim() || undefined,
              contentEn: input.contentEn?.trim() || undefined,
              actionUrl: input.actionUrl || undefined,
            }),
          };
        }

        await db.sendBulkNotification({
          ...input,
          userIds,
          titleEn,
          contentEn,
          batchId,
        });

        const emailsQueued = 0;
        let emailsSent = 0;
        let emailsSkipped = 0;
        let emailDeliveryMode: "single_to" | "bcc_batch" | "none" = "none";
        let emailFailed = false;
        let emailError: string | null = null;

        if (emailPreparation) {
          try {
            const emailResult = await sendAdminNotificationEmail({
              recipients: emailPreparation.recipients,
              eventType: getAdminFeatureNotificationEventType(
                input.featureId,
                "campaign",
              ),
              templateId: 'announcement',
              subject: emailPreparation.rendered.subject,
              text: emailPreparation.rendered.text,
              html: emailPreparation.rendered.html,
              providerBatchKey: batchId,
              metadata: {
                notificationType: input.type || 'info',
                actionUrl: input.actionUrl || null,
                featureId: input.featureId || null,
              },
            });
            emailsSent = emailResult.sentUserIds.length;
            emailsSkipped = emailResult.skippedUserIds.length;
            emailDeliveryMode = emailResult.deliveryMode;
            await db.markNotificationEmailsSent(batchId, emailResult.sentUserIds);
          } catch (error) {
            emailFailed = true;
            emailError = error instanceof Error ? error.message : "Email delivery failed";
            logger.error("[ADMIN NOTIFICATIONS] In-app campaign saved but email delivery failed", {
              batchId,
              recipientCount: userIds.length,
              error: emailError,
            });
          }
        }

        return {
          success: true,
          count: userIds.length,
          emailsQueued,
          emailsSent,
          emailsSkipped,
          emailDeliveryMode,
          emailFailed,
          emailError,
        };
      }),

    // Admin: deliver a branded test only to the signed-in admin. This does not
    // create student notifications, recipient batches, or campaign history.
    sendTestEmail: adminProcedure
      .input(
        z.object({
          titleEn: z.string().max(200).optional(),
          titleAr: z.string().min(1).max(200),
          contentEn: z.string().max(2000).optional(),
          contentAr: z.string().max(2000).optional(),
          actionUrl: z.string().max(500).optional(),
          featureId: z.enum(ADMIN_FEATURE_IDS).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const adminEmail = ctx.user.email?.trim();
        if (!adminEmail) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "The signed-in admin account has no email address.",
          });
        }

        const rendered = buildAnnouncementEmail({
          subject: `[TEST] ${input.titleAr}`,
          titleAr: input.titleAr,
          contentAr: input.contentAr || "",
          titleEn: input.titleEn?.trim() || undefined,
          contentEn: input.contentEn?.trim() || undefined,
          actionUrl: input.actionUrl || undefined,
        });
        const result = await sendAdminNotificationEmail({
          recipients: [{ userId: ctx.user.id, email: adminEmail }],
          eventType: getAdminFeatureNotificationEventType(
            input.featureId,
            "test"
          ),
          templateId: "announcement_test",
          subject: rendered.subject,
          text: rendered.text,
          html: rendered.html,
          providerBatchKey: `admin_notification_test:${ctx.admin.id}:${Date.now()}`,
          metadata: {
            previewOnly: true,
            actionUrl: input.actionUrl || null,
            featureId: input.featureId || null,
          },
        });
        await db.logAdminAction(
          ctx.admin.id,
          ctx.admin.id,
          "send_admin_notification_test",
          {
            deliveryMode: result.deliveryMode,
            sent: result.sentUserIds.length,
            skipped: result.skippedUserIds.length,
          }
        );
        return {
          success: result.sentUserIds.length === 1,
          skipped: result.skippedUserIds.length === 1,
        };
      }),

    // Admin: get students grouped by active/inactive for targeting
    targetStudents: adminProcedure.query(async () => {
      return db.getStudentsForNotification();
    }),

    // Admin: sent notification history
    sentHistory: adminProcedure.query(async () => {
      return db.getRecentSentNotifications();
    }),

    // Admin: get recipients for a specific sent batch
    sentRecipients: adminProcedure
      .input(z.object({ batchId: z.string() }))
      .query(async ({ input }) => {
        return db.getNotificationRecipients(input.batchId);
      }),
  }),

  // ============================================================================
  // Loyalty Points (Phase 4)
  // ============================================================================
  points: router({
    rewardsAvailability: protectedProcedure.query(async () => {
      const flag = await db.getAdminSetting(LOYALTY_REWARDS_FEATURE_FLAG);
      return { enabled: isLoyaltyRewardsEnabled(flag) };
    }),

    // Student: get my balance and history
    myBalance: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) return { balance: 0 };
      return { balance: await db.getPointsBalance(ctx.user.id) };
    }),

    myHistory: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      return db.getPointsHistory(ctx.user.id);
    }),

    // Student: get my referral code (generates one if missing)
    myReferralCode: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      const code = await db.getOrCreateReferralCode(ctx.user.id);
      return { code };
    }),

    // Student: get my referrals list
    myReferrals: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      return db.getMyReferrals(ctx.user.id);
    }),

    // Student: get points earning rules
    rules: protectedProcedure.query(async () => {
      return db.getPointsRules();
    }),

    rewardCatalog: protectedProcedure.query(async () => {
      await requireLoyaltyRewardsEnabled();
      return db.listLoyaltyRewardItemsForStudent();
    }),

    myRewardRedemptions: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
      await requireLoyaltyRewardsEnabled();
      return db.listMyLoyaltyRewardRedemptions(ctx.user.id);
    }),

    redeemReward: protectedProcedure
      .input(z.object({ rewardItemId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        await requireLoyaltyRewardsEnabled();
        const result = await db.requestLoyaltyRewardRedemption({
          rewardItemId: input.rewardItemId,
          userId: ctx.user.id,
        });
        if (result.status === "not_available") {
          throw new TRPCError({ code: "NOT_FOUND", message: "Reward is not available" });
        }
        if (result.status === "out_of_stock") {
          throw new TRPCError({ code: "CONFLICT", message: "Reward is out of stock" });
        }
        if (result.status === "insufficient_points") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Insufficient points balance" });
        }
        if (result.status === "already_pending") {
          throw new TRPCError({ code: "CONFLICT", message: "A request for this reward is already pending" });
        }
        await db.notifyStaffByEvent('loyalty_reward_requested', {
          titleEn: `Reward requested by ${ctx.user.name || ctx.user.email}`,
          titleAr: `تم طلب مكافأة من ${ctx.user.name || ctx.user.email}`,
          metadata: {
            userId: ctx.user.id,
            rewardItemId: input.rewardItemId,
            redemptionId: result.redemption.id,
          },
        }).catch(() => {});
        return result.redemption;
      }),

    // Public: register a referral (when new user signs up via referral code)
    registerReferral: publicProcedure
      .input(z.object({ referralCode: z.string().min(4).max(10) }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user) throw new TRPCError({ code: 'UNAUTHORIZED' });
        const referrer = await db.getUserByReferralCode(input.referralCode);
        if (!referrer) throw new TRPCError({ code: 'NOT_FOUND', message: 'Invalid referral code' });
        const result = await db.createReferral(referrer.id, ctx.user.id);
        if (!result) throw new TRPCError({ code: 'CONFLICT', message: 'Referral already registered' });
        return { success: true };
      }),

    // Admin: add points to a user
    award: adminOrRoleProcedure(['loyalty_rewards_manager'])
      .input(z.object({
        userId: z.number().int().positive(),
        amount: z.number().int().min(1).max(100000),
        reasonEn: z.string().trim().min(1).max(200),
        reasonAr: z.string().trim().min(1).max(200),
      }))
      .mutation(async ({ ctx, input }) => {
        const student = await db.getLoyaltyPointStudent(input.userId);
        if (!student) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Student points account not found",
          });
        }
        const result = await db.adjustStudentPointsAtomic({
          userId: input.userId,
          amount: input.amount,
          reasonEn: input.reasonEn,
          reasonAr: input.reasonAr,
          direction: "award",
          actorUserId: ctx.user.id,
        });
        if (!result) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "Student points account changed; refresh and try again",
          });
        }
        return result;
      }),

    // Admin: deduct points
    deduct: adminOrRoleProcedure(['loyalty_rewards_manager'])
      .input(z.object({
        userId: z.number().int().positive(),
        amount: z.number().int().min(1).max(100000),
        reasonEn: z.string().trim().min(1).max(200),
        reasonAr: z.string().trim().min(1).max(200),
      }))
      .mutation(async ({ ctx, input }) => {
        const student = await db.getLoyaltyPointStudent(input.userId);
        if (!student) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Student points account not found",
          });
        }
        const result = await db.adjustStudentPointsAtomic({
          userId: input.userId,
          amount: input.amount,
          reasonEn: input.reasonEn,
          reasonAr: input.reasonAr,
          direction: "deduct",
          actorUserId: ctx.user.id,
        });
        if (!result) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Insufficient points balance' });
        return result;
      }),

    // Admin: leaderboard
    leaderboard: adminOrRoleProcedure(['loyalty_rewards_manager']).query(async () => {
      return db.getTopPointsUsers();
    }),

    // Admin: bounded student picker for points operators
    searchStudents: adminOrRoleProcedure(["loyalty_rewards_manager"])
      .input(
        z.object({
          query: z.string().trim().min(2).max(120),
          limit: z.number().int().min(1).max(20).default(12),
        })
      )
      .query(({ input }) =>
        db.searchLoyaltyPointStudents(input.query, input.limit)
      ),

    // Admin: referral stats
    referralStats: adminOrRoleProcedure(['loyalty_rewards_manager']).query(async () => {
      return db.getReferralStats();
    }),

    // Admin: list/update points rules
    adminRules: adminOrRoleProcedure(['loyalty_rewards_manager']).query(async () => {
      return db.getPointsRules();
    }),

    updateRule: adminOrRoleProcedure(['loyalty_rewards_manager'])
      .input(z.object({
        id: z.number(),
        points: z.number().min(0).optional(),
        isActive: z.boolean().optional(),
        maxPerDay: z.number().min(1).nullable().optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...data } = input;
        return db.updatePointsRule(id, data);
      }),

    adminRewardItems: adminOrRoleProcedure(['loyalty_rewards_manager']).query(() => db.listLoyaltyRewardItemsForAdmin()),

    createRewardItem: adminOrRoleProcedure(['loyalty_rewards_manager'])
      .input(z.object({
        titleEn: shortRewardText,
        titleAr: shortRewardText,
        descriptionEn: longRewardText.nullish(),
        descriptionAr: longRewardText.nullish(),
        pointsCost: z.number().int().min(1).max(1_000_000),
        stockQuantity: z.number().int().min(0).nullable().optional(),
        isActive: z.boolean().default(false),
        sortOrder: z.number().int().min(0).max(10_000).default(0),
      }))
      .mutation(async ({ ctx, input }) => {
        const flag = await db.getAdminSetting(LOYALTY_REWARDS_FEATURE_FLAG);
        if (input.isActive && !isLoyaltyRewardsEnabled(flag)) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Enable Loyalty Rewards before publishing a reward",
          });
        }
        return db.createLoyaltyRewardItem({
          ...input,
          actorUserId: ctx.user.id,
        });
      }),

    updateRewardItem: adminOrRoleProcedure(['loyalty_rewards_manager'])
      .input(z.object({
        id: z.number().int().positive(),
        titleEn: shortRewardText.optional(),
        titleAr: shortRewardText.optional(),
        descriptionEn: longRewardText.nullish(),
        descriptionAr: longRewardText.nullish(),
        pointsCost: z.number().int().min(1).max(1_000_000).optional(),
        stockQuantity: z.number().int().min(0).nullable().optional(),
        isActive: z.boolean().optional(),
        sortOrder: z.number().int().min(0).max(10_000).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const flag = await db.getAdminSetting(LOYALTY_REWARDS_FEATURE_FLAG);
        if (input.isActive === true && !isLoyaltyRewardsEnabled(flag)) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Enable Loyalty Rewards before publishing a reward",
          });
        }
        const item = await db.updateLoyaltyRewardItem({
          ...input,
          actorUserId: ctx.user.id,
        });
        if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "Reward item not found" });
        return item;
      }),

    adminRewardRedemptions: adminOrRoleProcedure(['loyalty_rewards_manager'])
      .input(z.object({
        status: loyaltyRewardStatusSchema.optional(),
        limit: z.number().int().min(1).max(200).default(100),
      }).optional())
      .query(async ({ input }) => {
        await requireLoyaltyRewardsEnabled();
        return db.listLoyaltyRewardRedemptionsForAdmin({
          status: input?.status,
          limit: input?.limit ?? 100,
        });
      }),

    reviewRewardRedemption: adminOrRoleProcedure(['loyalty_rewards_manager'])
      .input(z.object({
        id: z.number().int().positive(),
        decision: z.enum(["approved", "rejected"]),
        adminNote: longRewardText.nullish(),
      }))
      .mutation(async ({ ctx, input }) => {
        await requireLoyaltyRewardsEnabled();
        if (input.decision === "rejected" && !input.adminNote?.trim()) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "A rejection reason is required",
          });
        }
        const result = await db.reviewLoyaltyRewardRedemption({
          ...input,
          actorUserId: ctx.user.id,
        });
        if (!result) throw new TRPCError({ code: "NOT_FOUND", message: "Reward redemption not found" });
        if (result.status === "invalid_status") {
          throw new TRPCError({ code: "CONFLICT", message: "Reward redemption is not pending" });
        }
        return result.redemption;
      }),

    fulfillRewardRedemption: adminOrRoleProcedure(['loyalty_rewards_manager'])
      .input(z.object({
        id: z.number().int().positive(),
        adminNote: longRewardText.nullish(),
      }))
      .mutation(async ({ ctx, input }) => {
        await requireLoyaltyRewardsEnabled();
        const result = await db.fulfillLoyaltyRewardRedemption({
          ...input,
          actorUserId: ctx.user.id,
        });
        if (!result) throw new TRPCError({ code: "NOT_FOUND", message: "Reward redemption not found" });
        if (result.status === "invalid_status") {
          throw new TRPCError({ code: "CONFLICT", message: "Reward redemption must be approved before fulfillment" });
        }
        return result.redemption;
      }),
  }),

  // ============================================================================
  // Student Community (Phase 4)
  // ============================================================================
  community: router({
    availability: protectedProcedure.query(async ({ ctx }) => {
      const flag = await db.getAdminSetting(STUDENT_COMMUNITY_FEATURE_FLAG);
      const access = await db.getStudentCommunityAccess(ctx.user.id);
      return {
        enabled: isStudentCommunityEnabled(flag),
        ...access,
      };
    }),

    listPosts: protectedProcedure
      .input(z.object({
        limit: z.number().int().min(1).max(100).default(50),
      }).optional())
      .query(async ({ ctx, input }) => {
        await requireStudentCommunityMemberAccess(ctx.user.id);
        const posts = await db.listStudentCommunityPosts({ limit: input?.limit ?? 50 });
        return posts.map(toPublicCommunityAuthor);
      }),

    getPost: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        await requireStudentCommunityMemberAccess(ctx.user.id);
        const post = await db.getStudentCommunityPost({ id: input.id });
        if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "Community post not found" });
        return {
          ...toPublicCommunityAuthor(post),
          comments: post.comments.map(toPublicCommunityAuthor),
        };
      }),

    createPost: protectedProcedure
      .input(z.object({
        title: shortCommunityText,
        body: longCommunityText,
      }))
      .mutation(async ({ ctx, input }) => {
        requireCommunityMutationRequest(ctx.req);
        await requireStudentCommunityMemberAccess(ctx.user.id);
        const moderationDecisionId = await requireStudentCommunityContentApproval({
          userId: ctx.user.id,
          contentType: "post",
          content: `Title:\n${input.title}\n\nBody:\n${input.body}`,
        });
        const post = await db.createStudentCommunityPost({
          userId: ctx.user.id,
          title: input.title,
          body: input.body,
        });
        await db.attachStudentCommunityModerationDecision({
          decisionId: moderationDecisionId,
          entityId: post.id,
        }).catch(error => {
          logger.error("[COMMUNITY] Failed to link moderation decision to post", {
            decisionId: moderationDecisionId,
            postId: post.id,
            error: error instanceof Error ? error.message : String(error),
          });
        });
        await notifyCommunityStaff("community_post_created", {
          titleEn: `New community post by Student #${ctx.user.id}`,
          titleAr: `منشور مجتمعي جديد من الطالب #${ctx.user.id}`,
          contentEn: `Approved post #${post.id} was published. Open the community moderation page to review it.`,
          contentAr: `تم نشر المنشور المقبول #${post.id}. افتح صفحة إشراف المجتمع لمراجعته.`,
          actionUrl: `/admin/community?postId=${post.id}`,
          metadata: {
            userId: ctx.user.id,
            contentType: "post",
            postId: post.id,
          },
        });
        try {
          const recipients = await db.listStudentCommunityPostEmailRecipients({
            excludeUserId: ctx.user.id,
          });
          for (const language of ["ar", "en"] as const) {
            const languageRecipients = recipients.filter((recipient) => recipient.language === language);
            if (!languageRecipients.length) continue;
            const email = buildStudentCommunityPostAnnouncementEmail({
              postId: post.id,
              language,
            });
            await db.createEmailOutboxCampaign({
              batchId: `student-community-post:${post.id}:${language}`,
              recipients: languageRecipients,
              eventType: "student_community_post_published",
              templateId: `student_community_post_published_${language}`,
              emailCategory: "marketing",
              subject: email.subject,
              bodyText: email.text,
              bodyHtml: email.html,
              metadata: {
                postId: post.id,
                language,
                actionUrl: email.actionUrl,
              },
            });
          }
        } catch (error) {
          logger.error("[COMMUNITY] Failed to queue post announcement campaign", {
            postId: post.id,
            error: error instanceof Error ? error.message : String(error),
          });
        }
        return post;
      }),

    createComment: protectedProcedure
      .input(z.object({
        postId: z.number().int().positive(),
        body: longCommunityText,
      }))
      .mutation(async ({ ctx, input }) => {
        requireCommunityMutationRequest(ctx.req);
        await requireStudentCommunityMemberAccess(ctx.user.id);
        const moderationDecisionId = await requireStudentCommunityContentApproval({
          userId: ctx.user.id,
          contentType: "comment",
          content: input.body,
        });
        const comment = await db.createStudentCommunityComment({
          postId: input.postId,
          userId: ctx.user.id,
          body: input.body,
        });
        if (!comment) throw new TRPCError({ code: "NOT_FOUND", message: "Community post not found" });
        await db.attachStudentCommunityModerationDecision({
          decisionId: moderationDecisionId,
          entityId: comment.id,
        }).catch(error => {
          logger.error("[COMMUNITY] Failed to link moderation decision to comment", {
            decisionId: moderationDecisionId,
            commentId: comment.id,
            error: error instanceof Error ? error.message : String(error),
          });
        });
        await notifyCommunityStaff("community_comment_created", {
          titleEn: `New community comment by Student #${ctx.user.id}`,
          titleAr: `تعليق مجتمعي جديد من الطالب #${ctx.user.id}`,
          contentEn: `Approved comment #${comment.id} was added to post #${input.postId}. Open the community moderation page to review it.`,
          contentAr: `تمت إضافة التعليق المقبول #${comment.id} إلى المنشور #${input.postId}. افتح صفحة إشراف المجتمع لمراجعته.`,
          actionUrl: `/admin/community?postId=${input.postId}`,
          metadata: {
            userId: ctx.user.id,
            contentType: "comment",
            postId: input.postId,
            commentId: comment.id,
          },
        });
        const post = await db.getStudentCommunityPost({
          id: input.postId,
          includeHidden: false,
        });
        if (post && post.userId !== ctx.user.id) {
          await notifyCommunityClient({
            dedupeKey: `community_reply:${comment.id}:${post.userId}`,
            eventType: "community_client_reply",
            recipient: {
              userId: post.userId,
              email: post.authorEmail,
              name: post.authorName,
            },
            kind: "reply",
            postId: input.postId,
            notificationType: "action",
            metadata: {
              postId: input.postId,
              commentId: comment.id,
              commenterUserId: ctx.user.id,
            },
          });
        }
        return comment;
      }),

    reportContent: protectedProcedure
      .input(z.object({
        targetType: communityTargetTypeSchema,
        targetId: z.number().int().positive(),
        reason: z.string().trim().min(1).max(100),
        details: z.string().trim().max(2000).nullish(),
      }))
      .mutation(async ({ ctx, input }) => {
        requireCommunityMutationRequest(ctx.req);
        await requireStudentCommunityMemberAccess(ctx.user.id);
        const result = await db.reportStudentCommunityContent({
          ...input,
          details: input.details || null,
          reporterUserId: ctx.user.id,
        });
        if (result.status === "not_found") {
          throw new TRPCError({ code: "NOT_FOUND", message: "Community content not found" });
        }
        if (result.status === "duplicate") {
          throw new TRPCError({ code: "CONFLICT", message: "You already reported this content" });
        }
        await notifyCommunityStaff('community_content_reported', {
          titleEn: `Community content reported by Student #${ctx.user.id}`,
          titleAr: `تم الإبلاغ عن محتوى مجتمعي من الطالب #${ctx.user.id}`,
          contentEn: `Report #${result.report.id} was submitted for ${input.targetType} #${input.targetId}. Open the moderation page to review it.`,
          contentAr: `تم إرسال البلاغ #${result.report.id} بشأن ${input.targetType === "post" ? "المنشور" : "التعليق"} #${input.targetId}. افتح صفحة الإشراف لمراجعته.`,
          actionUrl: `/admin/community?reportId=${result.report.id}`,
          metadata: {
            userId: ctx.user.id,
            targetType: input.targetType,
            targetId: input.targetId,
            reportId: result.report.id,
          },
        });
        return result.report;
      }),

    adminSafetyConfig: adminOrRoleProcedure(['student_community_moderator'])
      .query(async () => {
        const terms = await db.listStudentCommunityPolicyTerms();
        const activeCompetitorTermCount = terms.filter(
          term => term.isActive && term.category === "competitor",
        ).length;
        const activeProhibitedLanguageTermCount = terms.filter(
          term => term.isActive && term.category === "prohibited_language",
        ).length;
        const openAiConfigured = Boolean(ENV.openaiApiKey);
        return {
          model: STUDENT_COMMUNITY_MODERATION_MODEL,
          openAiConfigured,
          activeCompetitorTermCount,
          activeProhibitedLanguageTermCount,
          readyForLimitedActivation: openAiConfigured
            && activeCompetitorTermCount > 0
            && activeProhibitedLanguageTermCount > 0,
          failureMode: "fail_closed" as const,
        };
      }),

    adminPolicyTerms: adminOrRoleProcedure(['student_community_moderator'])
      .query(() => db.listStudentCommunityPolicyTerms()),

    addPolicyTerm: adminOrRoleProcedure(['student_community_moderator'])
      .input(z.object({
        term: z.string().trim().min(2).max(100),
        category: z.enum(["competitor", "prohibited_language"]),
      }))
      .mutation(async ({ ctx, input }) => {
        requireCommunityMutationRequest(ctx.req);
        const normalizedTerm = normalizeCommunityPolicyText(input.term);
        if (normalizedTerm.length < 2) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Policy term must contain at least two letters or numbers",
          });
        }
        const result = await db.addStudentCommunityPolicyTerm({
          term: input.term,
          normalizedTerm,
          category: input.category,
          actorUserId: ctx.user.id,
        });
        if (result.status === "duplicate") {
          throw new TRPCError({
            code: "CONFLICT",
            message: "This policy term already exists in the selected category",
          });
        }
        return result.term;
      }),

    setPolicyTermActive: adminOrRoleProcedure(['student_community_moderator'])
      .input(z.object({
        id: z.number().int().positive(),
        isActive: z.boolean(),
      }))
      .mutation(async ({ ctx, input }) => {
        requireCommunityMutationRequest(ctx.req);
        const term = await db.setStudentCommunityPolicyTermActive(input);
        if (!term) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Community policy term not found",
          });
        }
        return term;
      }),

    adminModerationDecisions: adminOrRoleProcedure(['student_community_moderator'])
      .input(z.object({
        outcome: communityModerationOutcomeSchema.default("all"),
        limit: z.number().int().min(1).max(200).default(50),
      }).optional())
      .query(({ input }) => db.listStudentCommunityModerationDecisions({
        outcome: input?.outcome ?? "all",
        limit: input?.limit ?? 50,
      })),

    adminMembers: adminOrRoleProcedure(['student_community_moderator'])
      .input(z.object({
        search: z.string().trim().max(200).nullish(),
        status: communityAccessStatusSchema.default("all"),
        limit: z.number().int().min(1).max(100).default(25),
        offset: z.number().int().min(0).default(0),
      }).optional())
      .query(({ input }) => db.listStudentCommunityMembers({
        search: input?.search,
        status: input?.status ?? "all",
        limit: input?.limit ?? 25,
        offset: input?.offset ?? 0,
      })),

    banMember: adminOrRoleProcedure(['student_community_moderator'])
      .input(z.object({
        userId: z.number().int().positive(),
        reason: communityBanReasonSchema,
        expiresAt: communityBanExpirySchema.nullish(),
      }))
      .mutation(async ({ ctx, input }) => {
        requireCommunityMutationRequest(ctx.req);
        if (ctx.user.id > 0 && ctx.user.id === input.userId) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "You cannot suspend your own community access",
          });
        }
        const updated = await db.banStudentCommunityMember({
          ...input,
          expiresAt: input.expiresAt ?? null,
          actorUserId: ctx.user.id,
        });
        if (!updated) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Community member not found" });
        }
        const member = await db.getUserById(input.userId);
        if (member) {
          await notifyCommunityClient({
            dedupeKey: updated.notificationDedupeKey,
            eventType: "community_access_suspended",
            recipient: {
              userId: member.id,
              email: member.email,
              name: member.name,
            },
            kind: "access_suspended",
            reason: input.reason,
            expiresAt: input.expiresAt ?? null,
            notificationType: "warning",
            metadata: {
              userId: input.userId,
              expiresAt: input.expiresAt ?? null,
            },
          });
        }
        const { notificationDedupeKey: _, ...response } = updated;
        return response;
      }),

    restoreMember: adminOrRoleProcedure(['student_community_moderator'])
      .input(z.object({
        userId: z.number().int().positive(),
        note: z.string().trim().max(500).nullish(),
      }))
      .mutation(async ({ ctx, input }) => {
        requireCommunityMutationRequest(ctx.req);
        const updated = await db.restoreStudentCommunityMember({
          userId: input.userId,
          actorUserId: ctx.user.id,
          note: input.note ?? null,
        });
        if (!updated) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Community member not found" });
        }
        const member = await db.getUserById(input.userId);
        if (member) {
          await notifyCommunityClient({
            dedupeKey: updated.notificationDedupeKey,
            eventType: "community_access_restored",
            recipient: {
              userId: member.id,
              email: member.email,
              name: member.name,
            },
            kind: "access_restored",
            notificationType: "success",
            metadata: { userId: input.userId },
          });
        }
        const { notificationDedupeKey: _, ...response } = updated;
        return response;
      }),

    memberAccessAudit: adminOrRoleProcedure(['student_community_moderator'])
      .input(z.object({
        userId: z.number().int().positive(),
        limit: z.number().int().min(1).max(200).default(50),
      }))
      .query(({ input }) => db.listStudentCommunityAccessAuditLogs(input)),

    adminListPosts: adminOrRoleProcedure(['student_community_moderator'])
      .input(z.object({
        limit: z.number().int().min(1).max(100).default(50),
      }).optional())
      .query(async ({ input }) => {
        await requireStudentCommunityEnabled();
        return db.listStudentCommunityPosts({ includeHidden: true, limit: input?.limit ?? 50 });
      }),

    adminGetPost: adminOrRoleProcedure(['student_community_moderator'])
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ input }) => {
        await requireStudentCommunityEnabled();
        const post = await db.getStudentCommunityPost({ id: input.id, includeHidden: true });
        if (!post) throw new TRPCError({ code: "NOT_FOUND", message: "Community post not found" });
        return post;
      }),

    adminReports: adminOrRoleProcedure(['student_community_moderator'])
      .input(z.object({
        status: communityReportStatusSchema.optional(),
        limit: z.number().int().min(1).max(200).default(100),
      }).optional())
      .query(async ({ input }) => {
        await requireStudentCommunityEnabled();
        return db.listStudentCommunityReportsForAdmin({
          status: input?.status,
          limit: input?.limit ?? 100,
        });
      }),

    moderateContent: adminOrRoleProcedure(['student_community_moderator'])
      .input(
        z.object({
          targetType: communityTargetTypeSchema,
          targetId: z.number().int().positive(),
          action: z.enum(["hide", "restore", "delete"]),
          note: z.string().trim().max(2000).nullish(),
        }).superRefine((input, ctx) => {
          if (
            input.action === "delete" &&
            (!input.note || input.note.length < 3)
          ) {
            ctx.addIssue({
              code: "custom",
              path: ["note"],
              message: "A deletion reason of at least 3 characters is required",
            });
          }
        }),
      )
      .mutation(async ({ ctx, input }) => {
        requireCommunityMutationRequest(ctx.req);
        await requireStudentCommunityEnabled();
        const [contentContext, reportContexts] = await Promise.all([
          db.getStudentCommunityContentNotificationContext(input),
          db.listOpenStudentCommunityReportNotificationContexts(input),
        ]);
        const updated = await db.moderateStudentCommunityContent({
          ...input,
          note: input.note || null,
          actorUserId: ctx.user.id,
        });
        if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Community content not found" });
        if (contentContext && contentContext.status !== updated.status) {
          const kind = updated.status === "visible"
            ? "content_restored"
            : updated.status === "deleted"
              ? "content_deleted"
              : "content_hidden";
          await notifyCommunityClient({
            dedupeKey: `community_content:${input.targetType}:${input.targetId}:${updated.status}:${updated.updatedAt}`,
            eventType: `community_client_${kind}`,
            recipient: {
              userId: contentContext.userId,
              email: contentContext.userEmail,
              name: contentContext.userName,
            },
            kind,
            contentType: input.targetType,
            postId: contentContext.postId,
            notificationType: updated.status === "visible" ? "success" : "warning",
            metadata: {
              targetType: input.targetType,
              targetId: input.targetId,
              postId: contentContext.postId,
              status: updated.status,
            },
          });

          const reportKind = updated.status === "visible"
            ? "report_dismissed"
            : "report_action_taken";
          for (const report of reportContexts) {
            await notifyCommunityClient({
              dedupeKey: `community_report:${report.reportId}:${reportKind}`,
              eventType: `community_client_${reportKind}`,
              recipient: {
                userId: report.reporterUserId,
                email: report.reporterEmail,
                name: report.reporterName,
              },
              kind: reportKind,
              postId: report.postId,
              notificationType: reportKind === "report_action_taken" ? "success" : "info",
              metadata: {
                reportId: report.reportId,
                targetType: report.targetType,
                targetId: report.targetId,
                postId: report.postId,
              },
            });
          }
        }
        return updated;
      }),

    dismissReport: adminOrRoleProcedure(['student_community_moderator'])
      .input(z.object({
        reportId: z.number().int().positive(),
        note: z.string().trim().max(2000).nullish(),
      }))
      .mutation(async ({ ctx, input }) => {
        requireCommunityMutationRequest(ctx.req);
        await requireStudentCommunityEnabled();
        const reportContext = await db.getStudentCommunityReportNotificationContext(
          input.reportId,
        );
        const updated = await db.reviewStudentCommunityReport({
          reportId: input.reportId,
          action: "dismiss",
          actorUserId: ctx.user.id,
          note: input.note || null,
        });
        if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Community report not found" });
        if (reportContext?.status === "open") {
          await notifyCommunityClient({
            dedupeKey: `community_report:${reportContext.reportId}:report_dismissed`,
            eventType: "community_client_report_dismissed",
            recipient: {
              userId: reportContext.reporterUserId,
              email: reportContext.reporterEmail,
              name: reportContext.reporterName,
            },
            kind: "report_dismissed",
            postId: reportContext.postId,
            notificationType: "info",
            metadata: {
              reportId: reportContext.reportId,
              targetType: reportContext.targetType,
              targetId: reportContext.targetId,
              postId: reportContext.postId,
            },
          });
        }
        return updated;
      }),

    auditLog: adminOrRoleProcedure(['student_community_moderator'])
      .input(z.object({
        entityType: z.enum(["post", "comment", "report"]),
        entityId: z.number().int().positive(),
        limit: z.number().int().min(1).max(200).default(50),
      }))
      .query(async ({ input }) => {
        await requireStudentCommunityEnabled();
        return db.listStudentCommunityAuditLogs(input);
      }),
  }),

  // ============================================================================
  // Engagement Tracking (Phase 4)
  // ============================================================================
  engagement: router({
    // Student: track an event
    track: protectedProcedure
      .input(z.object({
        eventType: z.string().min(1).max(50),
        entityType: z.string().max(30).optional(),
        entityId: z.number().optional(),
        metadata: z.string().max(2000).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user) return { success: false };
        await db.trackEngagement({
          userId: ctx.user.id, eventType: input.eventType,
          entityType: input.entityType, entityId: input.entityId,
          metadata: input.metadata,
        });
        return { success: true };
      }),

    // Admin: engagement summary
    summary: adminProcedure
      .input(z.object({ days: z.number().min(1).max(365).optional() }).optional())
      .query(async ({ input }) => {
        return db.getEngagementSummary(input?.days ?? 30);
      }),

    // Admin: engagement by entity
    byEntity: adminProcedure
      .input(z.object({
        entityType: z.string(),
        days: z.number().min(1).max(365).optional(),
      }))
      .query(async ({ input }) => {
        return db.getEngagementByEntity(input.entityType, input.days ?? 30);
      }),

    // Admin: recent events for drill-down details
    recentEvents: adminProcedure
      .input(z.object({
        days: z.number().min(1).max(365).optional(),
        eventType: z.string().min(1).max(50).optional(),
        limit: z.number().min(1).max(100).optional(),
        offset: z.number().min(0).max(100000).optional(),
      }).optional())
      .query(async ({ input }) => {
        return db.getRecentEngagementEvents({
          days: input?.days ?? 30,
          eventType: input?.eventType,
          limit: input?.limit ?? 20,
          offset: input?.offset ?? 0,
        });
      }),

    // Admin: students who performed a selected event type
    eventUsers: adminProcedure
      .input(z.object({
        days: z.number().min(1).max(365).optional(),
        eventType: z.string().min(1).max(50).optional(),
        search: z.string().max(120).optional(),
        limit: z.number().min(1).max(100).optional(),
        offset: z.number().min(0).max(100000).optional(),
      }).optional())
      .query(async ({ input }) => {
        return db.getEngagementEventUsers({
          days: input?.days ?? 30,
          eventType: input?.eventType,
          search: input?.search,
          limit: input?.limit ?? 20,
          offset: input?.offset ?? 0,
        });
      }),

    // Admin: user timeline
    userTimeline: adminProcedure
      .input(z.object({ userId: z.number() }))
      .query(async ({ input }) => {
        return db.getUserEngagementTimeline(input.userId);
      }),
  }),

  // ====== Brokers ======
  brokers: router({
    // Public: active brokers for students
    listActive: publicProcedure.query(async () => {
      return db.getActiveBrokers();
    }),

    // Admin: all brokers
    list: adminProcedure.query(async () => {
      return db.getAllBrokers();
    }),

    // Admin: get single broker
    get: adminProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        return db.getBrokerById(input.id);
      }),

    // Admin: create broker
    create: adminProcedure
      .input(z.object({
        nameEn: z.string().min(1),
        nameAr: z.string().min(1),
        descriptionEn: z.string().optional(),
        descriptionAr: z.string().optional(),
        logoUrl: z.string().optional(),
        affiliateUrl: z.string().url(),
        supportWhatsapp: z.string().optional(),
        minDeposit: z.number().min(0).default(0),
        minDepositCurrency: z.string().regex(/^[A-Za-z]{3}$/, 'Currency must be a 3-letter ISO code').default("USD"),
        featuresEn: z.string().optional(),
        featuresAr: z.string().optional(),
        offerSummaryEn: z.string().optional(),
        offerSummaryAr: z.string().optional(),
        supportHoursEn: z.string().optional(),
        supportHoursAr: z.string().optional(),
        fundingMethodsEn: z.string().optional(),
        fundingMethodsAr: z.string().optional(),
        accountRequirementsEn: z.string().optional(),
        accountRequirementsAr: z.string().optional(),
        videoOpenAccount: z.string().url().optional(),
        videoVerify: z.string().url().optional(),
        videoDeposit: z.string().url().optional(),
        isActive: z.boolean().default(true),
        displayOrder: z.number().default(0),
      }))
      .mutation(async ({ input }) => {
        const normalized = {
          ...input,
          minDepositCurrency: input.minDepositCurrency.toUpperCase(),
        };
        const conflict = await db.findBrokerConflict({
          nameEn: normalized.nameEn,
          affiliateUrl: normalized.affiliateUrl,
        });
        if (conflict) {
          throw new TRPCError({ code: 'CONFLICT', message: 'A broker with the same English name or affiliate URL already exists.' });
        }
        return db.createBroker(normalized);
      }),

    // Admin: update broker
    update: adminProcedure
      .input(z.object({
        id: z.number(),
        nameEn: z.string().min(1).optional(),
        nameAr: z.string().min(1).optional(),
        descriptionEn: z.string().optional(),
        descriptionAr: z.string().optional(),
        logoUrl: z.string().optional(),
        affiliateUrl: z.string().url().optional(),
        supportWhatsapp: z.string().optional(),
        minDeposit: z.number().min(0).optional(),
        minDepositCurrency: z.string().regex(/^[A-Za-z]{3}$/, 'Currency must be a 3-letter ISO code').optional(),
        featuresEn: z.string().optional(),
        featuresAr: z.string().optional(),
        offerSummaryEn: z.string().optional(),
        offerSummaryAr: z.string().optional(),
        supportHoursEn: z.string().optional(),
        supportHoursAr: z.string().optional(),
        fundingMethodsEn: z.string().optional(),
        fundingMethodsAr: z.string().optional(),
        accountRequirementsEn: z.string().optional(),
        accountRequirementsAr: z.string().optional(),
        videoOpenAccount: z.string().url().optional(),
        videoVerify: z.string().url().optional(),
        videoDeposit: z.string().url().optional(),
        isActive: z.boolean().optional(),
        displayOrder: z.number().optional(),
      }))
      .mutation(async ({ input }) => {
        const { id, ...rest } = input;
        const data = {
          ...rest,
          ...(rest.minDepositCurrency ? { minDepositCurrency: rest.minDepositCurrency.toUpperCase() } : {}),
        };
        const current = await db.getBrokerById(id);
        if (!current) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Broker not found.' });
        }

        const conflict = await db.findBrokerConflict({
          nameEn: data.nameEn ?? current.nameEn,
          affiliateUrl: data.affiliateUrl ?? current.affiliateUrl,
          excludeId: id,
        });
        if (conflict) {
          throw new TRPCError({ code: 'CONFLICT', message: 'A broker with the same English name or affiliate URL already exists.' });
        }

        return db.updateBroker(id, data);
      }),

    // Admin: delete broker
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        return db.deleteBroker(input.id);
      }),
  }),

  // ====== Broker Onboarding ======
  onboarding: router({
    // Student: get my onboarding status
    getStatus: protectedProcedure.query(async ({ ctx }) => {
      const userId = ctx.user?.id;
      if (!userId) throw new Error('Not authenticated');
      return db.getUserOnboardingStatus(userId);
    }),

    // Student: check if onboarding is complete (for gating)
    isComplete: protectedProcedure.query(async ({ ctx }) => {
      const userId = ctx.user?.id;
      if (!userId) throw new Error('Not authenticated');
      const complete = await db.isUserBrokerOnboardingComplete(userId);
      return { complete };
    }),

    // Student: select a broker (step 1)
    selectBroker: protectedProcedure
      .input(z.object({ brokerId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const userId = ctx.user?.id;
        if (!userId) throw new Error('Not authenticated');
        return db.selectBrokerForOnboarding(userId, input.brokerId);
      }),

    // Student: submit proof for a step
    submitProof: protectedProcedure
      .input(z.object({
        step: z.string(),
        proofUrl: z.string().min(1),
        proofType: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const userId = ctx.user?.id;
        if (!userId) throw new Error('Not authenticated');
        const result = await db.submitOnboardingProof(userId, input.step, input.proofUrl, input.proofType);

        // Notify admin/support of new proof submission
        await db.notifyStaffByEvent('broker_proof_submitted', {
          titleEn: `Broker proof submitted: ${ctx.user.name || ctx.user.email} (${input.step})`,
          titleAr: `تم رفع إثبات الوسيط: ${ctx.user.name || ctx.user.email} (${input.step})`,
          contentEn: `Student uploaded proof for step "${input.step}".`,
          contentAr: `الطالب رفع إثبات لخطوة "${input.step}".`,
          metadata: { userId, step: input.step },
        });

        // Run AI verification synchronously (Workers kill detached promises after response)
        if (result.stepId && ENV.openaiApiKey) {
          try {
            await verifyOnboardingProofWithAI(result.stepId, input.step, input.proofUrl, result.brokerId);
          } catch (err) {
            logger.error('[Onboarding AI] Verification failed', { stepId: result.stepId, error: String(err) });
          }
        }

        return result;
      }),

    // Admin: get pending proofs for review
    pendingProofs: adminProcedure.query(async () => {
      return db.getPendingOnboardingProofs();
    }),

    // Admin: get all onboarding records
    allRecords: adminProcedure
      .input(z.object({
        status: z.string().optional(),
        step: z.string().optional(),
      }).optional())
      .query(async ({ input }) => {
        return db.getAllOnboardingRecords(input ?? undefined);
      }),

    recordsPage: adminProcedure
      .input(z.object({
        status: onboardingStatusSchema.optional(),
        step: onboardingStepSchema.optional(),
        brokerId: z.number().optional(),
        search: z.string().max(200).optional(),
        fromDate: z.string().optional(),
        toDate: z.string().optional(),
        limit: z.number().min(1).max(100).optional(),
        offset: z.number().min(0).optional(),
      }).optional())
      .query(async ({ input }) => {
        return db.getOnboardingRecordsPage(input ?? undefined);
      }),

    report: adminProcedure
      .input(z.object({
        search: z.string().max(200).optional(),
        brokerStatus: z.enum(['all', 'active', 'inactive']).optional(),
        fromDate: z.string().optional(),
        toDate: z.string().optional(),
        limit: z.number().min(1).max(100).optional(),
        offset: z.number().min(0).optional(),
        sort: brokerReportSortSchema.optional(),
        sortDir: z.enum(['asc', 'desc']).optional(),
      }).optional())
      .query(async ({ input }) => {
        return db.getBrokerOnboardingReport(input ?? undefined);
      }),

    // Admin: approve a step
    approve: adminProcedure
      .input(z.object({
        stepId: z.number(),
        adminNote: z.string().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        const adminId = ctx.admin?.id ?? ctx.user?.id;
        if (!adminId) throw new Error('Not authenticated');
        return db.approveOnboardingStep(input.stepId, adminId, input.adminNote);
      }),

    // Admin: reject a step
    reject: adminProcedure
      .input(z.object({
        stepId: z.number(),
        rejectionReason: z.string().min(1),
      }))
      .mutation(async ({ ctx, input }) => {
        const adminId = ctx.admin?.id ?? ctx.user?.id;
        if (!adminId) throw new Error('Not authenticated');
        return db.rejectOnboardingStep(input.stepId, adminId, input.rejectionReason);
      }),

    // Admin: save AI result on a proof
    saveAiResult: adminProcedure
      .input(z.object({
        stepId: z.number(),
        aiConfidence: z.number().min(0).max(1),
        aiResult: z.string(),
      }))
      .mutation(async ({ input }) => {
        return db.saveOnboardingAiResult(input.stepId, input.aiConfidence, input.aiResult);
      }),
  }),

  // ====== Offer Agreements ======
  offers: router({
    // Public: submit agreement (from standalone offer page)
    submitAgreement: publicProcedure
      .input(z.object({
        fullName: z.string().min(2).max(100),
        email: z.string().email().max(320),
        phone: z.string().max(20).optional(),
        offerSlug: z.string().min(1).max(50),
      }))
      .mutation(async ({ input, ctx }) => {
        const ip = getReqHeader(ctx.req, 'cf-connecting-ip') || getReqHeader(ctx.req, 'x-forwarded-for') || '';
        const result = await db.submitOfferAgreement({ ...input, ipAddress: ip });

        // Notify admin of new offer agreement (only if not duplicate)
        if (!result.duplicate) {
          await db.notifyStaffByEvent('offer_agreement', {
            titleEn: `Offer agreement signed: ${input.fullName}`,
            titleAr: `تم توقيع اتفاقية عرض: ${input.fullName}`,
            contentEn: `${input.email} signed the ${input.offerSlug} agreement.`,
            contentAr: `${input.email} وقّع على اتفاقية ${input.offerSlug}.`,
            metadata: { email: input.email, offerSlug: input.offerSlug },
          });
        }

        return result;
      }),

    // Admin: list agreements
    listAgreements: adminProcedure
      .input(z.object({ offerSlug: z.string().optional() }).optional())
      .query(async ({ input }) => {
        return db.listOfferAgreements(input?.offerSlug);
      }),

    // Admin: delete agreement
    deleteAgreement: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        return db.deleteOfferAgreement(input.id);
      }),
  }),

  // ====== Foundation Plan Progress (10-Day Program) ======
  plan: router({
    // Public: lookup plan progress by email only (returning users)
    lookup: publicProcedure
      .input(z.object({ email: z.string().email().max(320) }))
      .mutation(async ({ input }) => {
        return db.lookupPlanProgress(input.email);
      }),

    // Public: get or create plan progress (student identifies by email)
    getProgress: publicProcedure
      .input(z.object({
        email: z.string().email().max(320),
        fullName: z.string().min(2).max(100),
        phone: z.string().max(20).optional(),
      }))
      .mutation(async ({ input }) => {
        return db.getOrCreatePlanProgress(input);
      }),

    // Public: update task checkbox (enforces phase lock)
    updateTask: publicProcedure
      .input(z.object({
        email: z.string().email().max(320),
        taskId: z.string().min(1).max(100),
        completed: z.boolean(),
      }))
      .mutation(async ({ input }) => {
        // Extract phase number from taskId (e.g. "p1_open_demo" → 1)
        const phaseMatch = input.taskId.match(/^p(\d+)_/);
        if (phaseMatch) {
          const phaseNum = parseInt(phaseMatch[1]);
          const record = await db.getOrCreatePlanProgress({ email: input.email, fullName: '' });
          if (record) {
            const approvals = JSON.parse(record.phaseApprovals || '{}');
            const currentPhase = record.currentPhase || 1;
            const isAccessible = !!approvals[String(phaseNum)] || phaseNum === currentPhase;
            if (!isAccessible) {
              throw new TRPCError({ code: 'FORBIDDEN', message: 'هذه المرحلة مقفلة — تحتاج موافقة الدعم الفني' });
            }
          }
        }
        return db.updatePlanTaskProgress(input.email, input.taskId, input.completed);
      }),

    // Public: update phase answer text (enforces phase lock)
    updateAnswer: publicProcedure
      .input(z.object({
        email: z.string().email().max(320),
        phaseKey: z.string().min(1).max(50),
        answer: z.string().max(5000),
      }))
      .mutation(async ({ input }) => {
        // Extract phase number from phaseKey (e.g. "phase2" → 2)
        const phaseMatch = input.phaseKey.match(/^phase(\d+)$/);
        if (phaseMatch) {
          const phaseNum = parseInt(phaseMatch[1]);
          const record = await db.getOrCreatePlanProgress({ email: input.email, fullName: '' });
          if (record) {
            const approvals = JSON.parse(record.phaseApprovals || '{}');
            const currentPhase = record.currentPhase || 1;
            const isAccessible = !!approvals[String(phaseNum)] || phaseNum === currentPhase;
            if (!isAccessible) {
              throw new TRPCError({ code: 'FORBIDDEN', message: 'هذه المرحلة مقفلة — تحتاج موافقة الدعم الفني' });
            }
          }
        }
        const answerResult = await db.updatePlanAnswer(input.email, input.phaseKey, input.answer);

        // Notify admin/plan_manager of plan answer submission
        await db.notifyStaffByEvent('plan_progress_update', {
          titleEn: `Plan answer submitted: ${input.email} (${input.phaseKey})`,
          titleAr: `تم إرسال إجابة الخطة: ${input.email} (${input.phaseKey})`,
          contentEn: `Student ${input.email} submitted an answer for ${input.phaseKey}.`,
          contentAr: `الطالب ${input.email} أرسل إجابة لـ ${input.phaseKey}.`,
          metadata: { email: input.email, phaseKey: input.phaseKey },
        });

        return answerResult;
      }),

    // Admin: list all student progress
    listAll: adminOrRoleProcedure(['plan_manager', 'support'])
      .query(async () => {
        return db.listPlanProgress();
      }),

    // Admin: approve a phase
    approvePhase: adminOrRoleProcedure(['plan_manager', 'support'])
      .input(z.object({ studentId: z.number(), phase: z.number().min(1).max(6) }))
      .mutation(async ({ input }) => {
        return db.approvePlanPhase(input.studentId, input.phase);
      }),

    // Admin: revoke phase approval
    revokePhase: adminOrRoleProcedure(['plan_manager', 'support'])
      .input(z.object({ studentId: z.number(), phase: z.number().min(1).max(6) }))
      .mutation(async ({ input }) => {
        return db.revokePlanPhase(input.studentId, input.phase);
      }),

    // Admin: update notes
    updateNotes: adminOrRoleProcedure(['plan_manager', 'support'])
      .input(z.object({ studentId: z.number(), notes: z.string().max(2000) }))
      .mutation(async ({ input }) => {
        return db.updatePlanAdminNotes(input.studentId, input.notes);
      }),
  }),

  // ============================================================================
  // Staff Notifications (Admin/Staff inbox)
  // ============================================================================
  staffNotifications: router({
    list: notificationStaffProcedure.query(async ({ ctx }) => {
      return db.getStaffNotifications(ctx.user.id);
    }),

    archive: notificationStaffProcedure
      .input(z.object({
        limit: z.number().int().min(1).max(50).default(25),
        offset: z.number().int().min(0).max(100_000).default(0),
      }))
      .query(async ({ ctx, input }) => {
        return db.getArchivedStaffNotifications(ctx.user.id, input.limit, input.offset);
      }),

    unreadCount: notificationStaffProcedure.query(async ({ ctx }) => {
      return { count: await db.getUnreadStaffNotificationCount(ctx.user.id) };
    }),

    countByRoute: notificationStaffProcedure.query(async ({ ctx }) => {
      return db.getUnreadStaffNotificationCountByRoute(ctx.user.id);
    }),

    badgeCounts: notificationStaffProcedure.query(async ({ ctx }) => {
      return db.getUnreadStaffNotificationBadges(ctx.user.id);
    }),

    markRead: notificationStaffProcedure
      .input(z.object({ notificationId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await db.markStaffNotificationRead(input.notificationId, ctx.user.id);
        return { success: true };
      }),

    markReadByRoute: notificationStaffProcedure
      .input(z.object({ actionUrl: z.string() }))
      .mutation(async ({ ctx, input }) => {
        await db.markStaffNotificationsReadByRoute(ctx.user.id, input.actionUrl);
        return { success: true };
      }),

    markAllRead: notificationStaffProcedure.mutation(async ({ ctx }) => {
      await db.markAllStaffNotificationsRead(ctx.user.id);
      return { success: true };
    }),
  }),

  studentSurveys: router({
    availability: protectedProcedure.query(async ({ ctx }) => {
      const flag = await db.getAdminSetting(STUDENT_SURVEYS_FEATURE_FLAG);
      const enabled = isStudentSurveysEnabled(flag);
      const admin = ctx.user?.email ? await db.getAdminByEmail(ctx.user.email) : null;
      const hasSurveyManagerRole = !admin && ctx.user?.id
        ? await db.hasAnyRole(ctx.user.id, ["student_surveys_manager"])
        : false;
      const access = admin || hasSurveyManagerRole
        ? ("admin" as const)
        : ("student" as const);

      if (!enabled) {
        const blockingFlag = access === "admin"
          ? await db.getAdminSetting(STUDENT_SURVEYS_BLOCKING_FEATURE_FLAG)
          : null;
        return {
          enabled: false,
          blockingEnabled:
            access === "admin" && isStudentSurveyBlockingEnabled(blockingFlag),
          access: access === "admin" ? access : null,
          accessState: "clear" as const,
          outstandingCount: 0,
          nearestDueAt: null as string | null,
        };
      }

      const blockingFlag = await db.getAdminSetting(
        STUDENT_SURVEYS_BLOCKING_FEATURE_FLAG
      );
      const blockingAssignments = ctx.user?.id
        ? await db.listStudentSurveyBlockingAssignmentsForUser(ctx.user.id)
        : [];
      const accessState = getStudentSurveyBlockingAccessState(blockingAssignments);
      const outstanding = access === "student" && ctx.user?.id
        ? await db.getStudentSurveyOutstandingSummaryForUser(ctx.user.id)
        : { outstandingCount: 0, nearestDueAt: null };

      return {
        enabled: true,
        blockingEnabled: isStudentSurveyBlockingEnabled(blockingFlag),
        access,
        accessState,
        ...outstanding,
      };
    }),

    featureInfo: studentSurveyProcedure.query(({ ctx }) => ({
      enabled: ctx.surveyEnabled,
      access: ctx.surveyAccess,
    })),

    listSurveys: studentSurveyProcedure
      .input(z.object({ limit: z.number().int().min(1).max(200).default(50) }))
      .query(async ({ ctx, input }) => {
        requireStudentSurveyAdmin(ctx.surveyAccess);
        return db.listStudentSurveys(input.limit);
      }),

    createSurvey: studentSurveyProcedure
      .input(z.object({
        code: z.string().trim().min(2).max(80).regex(/^[a-z0-9_-]+$/),
        title: shortSurveyText,
        description: longSurveyText.nullish(),
        isActive: z.literal(false).default(false),
        isRequired: z.boolean().default(true),
        maxPostponements: z.number().int().min(0).max(30).default(2),
        postponeHours: z.number().int().min(1).max(720).default(24),
        blockAfterHours: z.number().int().min(1).max(2160).default(72),
      }))
      .mutation(async ({ ctx, input }) => {
        requireStudentSurveyAdmin(ctx.surveyAccess);
        try {
          return await db.createStudentSurvey({
            ...input,
            actorUserId: ctx.user.id,
          });
        } catch (error) {
          throwStudentSurveyPersistenceError(error);
        }
      }),

    updateSurvey: studentSurveyProcedure
      .input(z.object({
        id: z.number().int().positive(),
        title: shortSurveyText.optional(),
        description: longSurveyText.nullish(),
        isRequired: z.boolean().optional(),
        maxPostponements: z.number().int().min(0).max(30).optional(),
        postponeHours: z.number().int().min(1).max(720).optional(),
        blockAfterHours: z.number().int().min(1).max(2160).optional(),
      }).refine((value) => Object.keys(value).some((key) => key !== "id"), {
        message: "Choose at least one survey setting to update",
      }))
      .mutation(async ({ ctx, input }) => {
        requireStudentSurveyAdmin(ctx.surveyAccess);
        const updated = await db.updateStudentSurvey({
          ...input,
          actorUserId: ctx.user.id,
        });
        if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Survey not found" });
        return updated;
      }),

    setSurveyActive: studentSurveyProcedure
      .input(z.object({ id: z.number().int().positive(), isActive: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        requireStudentSurveyAdmin(ctx.surveyAccess);
        const survey = await db.getStudentSurvey(input.id);
        if (!survey) throw new TRPCError({ code: "NOT_FOUND", message: "Survey not found" });
        if (input.isActive && survey.questions.length === 0) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Add at least one question before activating this survey",
          });
        }
        if (survey.isActive === input.isActive) return survey;
        const updated = await db.setStudentSurveyActive({
          ...input,
          actorUserId: ctx.user.id,
        });
        if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "Survey not found" });
        return updated;
      }),

    getSurvey: studentSurveyProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        requireStudentSurveyAdmin(ctx.surveyAccess);
        const survey = await db.getStudentSurvey(input.id);
        if (!survey) throw new TRPCError({ code: "NOT_FOUND", message: "Survey not found" });
        return survey;
      }),

    createQuestion: studentSurveyProcedure
      .input(z.object({
        surveyId: z.number().int().positive(),
        questionText: shortSurveyText,
        questionType: studentSurveyQuestionTypeSchema,
        isRequired: z.boolean().default(true),
        options: z.array(z.string().trim().max(200)).max(MAX_STUDENT_SURVEY_CHOICE_OPTIONS).optional(),
        sortOrder: z.number().int().min(0).max(1000).default(0),
      }))
      .mutation(async ({ ctx, input }) => {
        requireStudentSurveyAdmin(ctx.surveyAccess);
        const survey = await db.getStudentSurvey(input.surveyId);
        if (!survey) throw new TRPCError({ code: "NOT_FOUND", message: "Survey not found" });
        const choiceOptions = isStudentSurveyChoiceQuestionType(input.questionType)
          ? validateStudentSurveyChoiceOptions(input.options ?? [])
          : null;
        if (choiceOptions && !choiceOptions.valid) {
          const message = choiceOptions.error === "duplicate"
            ? "Choice options must be unique"
            : choiceOptions.error === "too_many"
              ? `Choice questions support up to ${MAX_STUDENT_SURVEY_CHOICE_OPTIONS} options`
              : "Choice questions require at least two complete options";
          throw new TRPCError({ code: "BAD_REQUEST", message });
        }
        return db.createStudentSurveyQuestion({
          surveyId: input.surveyId,
          questionText: input.questionText,
          questionType: input.questionType,
          isRequired: input.isRequired,
          optionsJson: choiceOptions?.valid ? JSON.stringify(choiceOptions.options) : null,
          sortOrder: input.sortOrder,
          actorUserId: ctx.user.id,
        });
      }),

    assignSurvey: studentSurveyProcedure
      .input(
        z.object({
          surveyId: z.number().int().positive(),
          userId: z.number().int().positive(),
          dueAt: surveyDateTimeSchema,
          blockAt: surveyDateTimeSchema,
        }).refine(
          (value) => new Date(value.blockAt).getTime() > new Date(value.dueAt).getTime(),
          { message: "Blocking time must be after the due time", path: ["blockAt"] },
        ),
      )
      .mutation(async ({ ctx }) => {
        requireStudentSurveyAdmin(ctx.surveyAccess);
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message:
            "Preview the student audience and use the confirmed distribution workflow",
        });
      }),

    listAudienceStudents: studentSurveyProcedure.query(async ({ ctx }) => {
      requireStudentSurveyAdmin(ctx.surveyAccess);
      return db.getStudentsForNotification();
    }),

    previewAudience: studentSurveyProcedure
      .input(
        z.object({
          surveyId: z.number().int().positive(),
          audience: studentSurveyAudienceSchema,
        })
      )
      .query(async ({ ctx, input }) => {
        requireStudentSurveyAdmin(ctx.surveyAccess);
        const { audience } = await getStudentSurveyAudienceSnapshot({
          surveyId: input.surveyId,
          mode: input.audience.mode,
          userIds: input.audience.userIds,
        });
        return {
          matchedCount: audience.matchedStudents.length,
          recipientCount: audience.recipients.length,
          alreadyAssignedCount: audience.alreadyAssigned.length,
          invalidRequestedCount: audience.invalidRequestedIds.length,
          exceedsSafeLimit: audience.exceedsSafeLimit,
          exceedsBatchLimit: audience.exceedsBatchLimit,
          exceedsTotalLimit: audience.exceedsTotalLimit,
          currentAssignmentCount: audience.currentAssignmentCount,
          remainingAssignmentCapacity: audience.remainingAssignmentCapacity,
          maxBatchRecipients: MAX_STUDENT_SURVEY_BULK_RECIPIENTS,
          maxAssignmentsPerSurvey: MAX_STUDENT_SURVEY_ASSIGNMENTS_PER_SURVEY,
          snapshotStudentIds: audience.exceedsSafeLimit
            ? []
            : audience.matchedStudents.map((student) => student.id),
          recipientIds: audience.exceedsSafeLimit
            ? []
            : audience.recipients.map((student) => student.id),
          students: audience.matchedStudents
            .slice(0, MAX_STUDENT_SURVEY_BULK_RECIPIENTS)
            .map((student) => ({
              ...student,
              alreadyAssigned: audience.alreadyAssigned.some(
                (item) => item.id === student.id,
              ),
            })),
        };
      }),

    assignAudience: studentSurveyProcedure
      .input(
        z
          .object({
            surveyId: z.number().int().positive(),
            audience: studentSurveyAudienceSchema,
            dueAt: surveyDateTimeSchema,
            blockAt: surveyDateTimeSchema,
            expectedRecipientIds: z
              .array(z.number().int().positive())
              .max(MAX_STUDENT_SURVEY_BULK_RECIPIENTS),
            expectedMatchedStudentIds: z
              .array(z.number().int().positive())
              .max(MAX_STUDENT_SURVEY_ASSIGNMENTS_PER_SURVEY),
            confirmed: z.literal(true),
          })
          .refine(
            (value) =>
              new Date(value.blockAt).getTime() >
              new Date(value.dueAt).getTime(),
            {
              message: "Blocking time must be after the due time",
              path: ["blockAt"],
            },
          )
          .refine((value) => new Date(value.dueAt).getTime() > Date.now(), {
            message: "The response due time must be in the future",
            path: ["dueAt"],
          }),
      )
      .mutation(async ({ ctx, input }) => {
        requireStudentSurveyAdmin(ctx.surveyAccess);
        const { survey, audience } = await getStudentSurveyAudienceSnapshot({
          surveyId: input.surveyId,
          mode: input.audience.mode,
          userIds: input.audience.userIds,
        });
        if (survey.questions.length === 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Add at least one question before distributing this survey",
          });
        }
        if (audience.invalidRequestedIds.length > 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "One or more selected students are no longer available",
          });
        }
        if (audience.exceedsSafeLimit) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: audience.exceedsTotalLimit
              ? `A survey may have at most ${MAX_STUDENT_SURVEY_ASSIGNMENTS_PER_SURVEY} assigned students`
              : `Choose a reviewed batch of ${MAX_STUDENT_SURVEY_BULK_RECIPIENTS} new students or fewer`,
          });
        }

        const actualMatchedStudentIds = audience.matchedStudents.map(
          (student) => student.id,
        );
        const actualRecipientIds = audience.recipients.map(
          (student) => student.id,
        );
        const previewIsCurrent = haveSameStudentSurveyRecipientIds(
          actualMatchedStudentIds,
          input.expectedMatchedStudentIds,
        );
        const expectedRecipientsBelongToPreview =
          areStudentSurveyRecipientIdsSubset(
            input.expectedRecipientIds,
            input.expectedMatchedStudentIds,
          );
        const remainingRecipientsMatchPreview =
          areStudentSurveyRecipientIdsSubset(
            actualRecipientIds,
            input.expectedRecipientIds,
          );
        if (
          !previewIsCurrent ||
          !expectedRecipientsBelongToPreview ||
          !remainingRecipientsMatchPreview
        ) {
          throw new TRPCError({
            code: "CONFLICT",
            message:
              "The recipient preview changed. Review the updated count before confirming again.",
          });
        }
        if (!survey.isActive) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Activate this survey before distributing it",
          });
        }

        const result =
          actualRecipientIds.length > 0
            ? await db.assignStudentSurveyAudience({
                surveyId: input.surveyId,
                userIds: actualRecipientIds,
                dueAt: input.dueAt,
                blockAt: input.blockAt,
                actorUserId: ctx.user.id,
              })
            : {
                assignments: [],
                duplicateUserIds: [],
                capacityExceeded: false,
              };
        if (result.capacityExceeded) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `The survey reached its ${MAX_STUDENT_SURVEY_ASSIGNMENTS_PER_SURVEY}-student limit. Preview the audience again.`,
          });
        }
        const notificationResult = result.assignments.length > 0
          ? await db.materializeDueStudentSurveyNotifications({
              assignmentIds: result.assignments.map((assignment) => assignment.id),
              limit: result.assignments.length,
            }).catch(() => ({ processed: 0, dashboardCreated: 0, emailsQueued: 0 }))
          : { processed: 0, dashboardCreated: 0, emailsQueued: 0 };
        return {
          success: true,
          assignedCount: result.assignments.length,
          alreadyAssignedCount:
            audience.alreadyAssigned.length + result.duplicateUserIds.length,
          replayedAssignmentCount:
            input.expectedRecipientIds.length - actualRecipientIds.length,
          matchedCount: audience.matchedStudents.length,
          notificationsSent: notificationResult.dashboardCreated,
          emailsQueued: notificationResult.emailsQueued,
        };
      }),

    listAssignments: studentSurveyProcedure
      .input(z.object({
        surveyId: z.number().int().positive().optional(),
        status: studentSurveyAssignmentStatusSchema.optional(),
        limit: z.number().int().min(1).max(500).default(100),
      }).optional())
      .query(async ({ ctx, input }) => {
        requireStudentSurveyAdmin(ctx.surveyAccess);
        return db.listStudentSurveyAssignmentsForAdmin({
          surveyId: input?.surveyId,
          status: input?.status,
          limit: input?.limit ?? 100,
        });
      }),

    myAssignments: studentSurveyProcedure
      .input(z.object({ limit: z.number().int().min(1).max(100).default(20) }).optional())
      .query(async ({ ctx, input }) => {
        return db.listStudentSurveyAssignmentsForUser(ctx.user.id, input?.limit ?? 20);
      }),

    getMyAssignment: studentSurveyProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        const assignment = await db.getStudentSurveyAssignment(input.id);
        if (!assignment) throw new TRPCError({ code: "NOT_FOUND", message: "Survey assignment not found" });
        if (assignment.userId !== ctx.user.id && ctx.surveyAccess !== "admin") {
          throw new TRPCError({ code: "FORBIDDEN", message: "You may only access your own survey assignments" });
        }
        if (ctx.surveyAccess !== "admin" && !assignment.surveyIsActive) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Survey assignment not found" });
        }
        return assignment;
      }),

    sendAssignmentReminder: studentSurveyProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        requireStudentSurveyAdmin(ctx.surveyAccess);
        if (!ctx.surveyEnabled) {
          throw new TRPCError({
            code: "PRECONDITION_FAILED",
            message: "Enable Student Surveys before sending a reminder",
          });
        }
        const assignment = await db.getStudentSurveyAssignment(input.id);
        if (!assignment) throw new TRPCError({ code: "NOT_FOUND", message: "Survey assignment not found" });
        if (!assignment.surveyIsActive) {
          throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Activate this survey before sending reminders" });
        }
        if (assignment.status === "submitted") {
          throw new TRPCError({
            code: "CONFLICT",
            message: "Submitted survey assignments do not need reminders",
          });
        }
        try {
          const notification = await db.sendStudentSurveyAssignmentReminder({
            assignmentId: input.id,
            actorUserId: ctx.user.id,
          });
          if (!notification) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Survey assignment not found",
            });
          }
          return { success: true, notificationId: notification.id };
        } catch (error) {
          if (
            error instanceof Error &&
            error.message === "STUDENT_SURVEY_REMINDER_CONFLICT"
          ) {
            throw new TRPCError({
              code: "CONFLICT",
              message:
                "The survey was submitted before the reminder could be sent",
            });
          }
          throw error;
        }
      }),

    postpone: studentSurveyProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const assignment = await db.getStudentSurveyAssignment(input.id);
        if (!assignment) throw new TRPCError({ code: "NOT_FOUND", message: "Survey assignment not found" });
        if (assignment.userId !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "You may only postpone your own survey assignments" });
        }
        if (!assignment.surveyIsActive) {
          throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This survey is not currently active" });
        }
        if (!canPostponeStudentSurvey({
          status: assignment.status as StudentSurveyAssignmentStatus,
          postponementsUsed: assignment.postponementsUsed,
          maxPostponements: assignment.maxPostponements,
          blockAt: assignment.blockAt,
        })) {
          throw new TRPCError({ code: "CONFLICT", message: "This survey can no longer be postponed" });
        }
        const updated = await db.postponeStudentSurveyAssignment({
          id: input.id,
          userId: ctx.user.id,
          postponeHours: assignment.postponeHours,
        });
        if (!updated) throw new TRPCError({ code: "CONFLICT", message: "Survey assignment changed. Refresh and try again." });
        return updated;
      }),

    submit: studentSurveyProcedure
      .input(z.object({
        id: z.number().int().positive(),
        answers: z.array(z.object({
          questionId: z.number().int().positive(),
          answerText: longSurveyText.nullish(),
          answerJson: z.string().trim().max(5000).nullish(),
        })).max(100),
      }))
      .mutation(async ({ ctx, input }) => {
        const assignment = await db.getStudentSurveyAssignment(input.id);
        if (!assignment) throw new TRPCError({ code: "NOT_FOUND", message: "Survey assignment not found" });
        if (assignment.userId !== ctx.user.id) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You may only submit your own survey assignments",
          });
        }
        if (!assignment.surveyIsActive) {
          throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This survey is not currently active" });
        }
        const normalizedAnswers = validateStudentSurveyAnswers({
          questions: assignment.questions,
          answers: input.answers,
        });
        if (assignment.status === "submitted") {
          if (haveSameStudentSurveyAnswers(assignment.answers, normalizedAnswers)) {
            return assignment;
          }
          throw new TRPCError({
            code: "CONFLICT",
            message: "This survey was already submitted with different answers",
          });
        }
        try {
          const result = await db.submitStudentSurveyAssignment({
            id: input.id,
            userId: ctx.user.id,
            answers: normalizedAnswers,
          });
          if (!result) {
            throw new TRPCError({
              code: "CONFLICT",
              message: "Survey assignment changed. Refresh and try again.",
            });
          }
          if (result.submittedNow) {
            await db.notifyStaffByEvent('student_survey_submitted', {
              titleEn: `Survey submitted by ${ctx.user.name || ctx.user.email}`,
              titleAr: `تم إرسال استبيان من ${ctx.user.name || ctx.user.email}`,
              metadata: {
                userId: ctx.user.id,
                assignmentId: input.id,
                surveyId: assignment.surveyId,
              },
            }).catch(() => {});
          }
          return result.assignment;
        } catch (error) {
          if (
            error instanceof Error &&
            error.message ===
              "STUDENT_SURVEY_ALREADY_SUBMITTED_DIFFERENT_ANSWERS"
          ) {
            throw new TRPCError({
              code: "CONFLICT",
              message:
                "This survey was already submitted with different answers",
            });
          }
          throw error;
        }
      }),

    auditLog: studentSurveyProcedure
      .input(z.object({
        entityType: z.enum(["survey", "question", "assignment", "answer"]),
        entityId: z.number().int().positive(),
        limit: z.number().int().min(1).max(200).default(50),
      }))
      .query(async ({ ctx, input }) => {
        requireStudentSurveyAdmin(ctx.surveyAccess);
        return db.listStudentSurveyAuditLogs(input);
      }),
  }),

  staffPerformance: router({
    availability: protectedProcedure.query(async ({ ctx }) => {
      const flag = await db.getAdminSetting(STAFF_PERFORMANCE_FEATURE_FLAG);
      const enabled = isStaffPerformanceEnabled(flag);
      const admin = ctx.user.email ? await db.getAdminByEmail(ctx.user.email) : null;
      if (admin) return { enabled, access: "manager" as const };

      const roles = await db.getUserRoles(ctx.user.id);
      const roleNames = new Set(roles.map((row) => row.role));
      const access = roleNames.has("staff_performance_manager")
        ? "manager" as const
        : roleNames.has("staff_performance_employee")
          ? "employee" as const
          : null;
      return { enabled, access };
    }),

    featureInfo: staffPerformanceProcedure.query(({ ctx }) => ({
      enabled: ctx.performanceEnabled,
      access: ctx.performanceAccess,
    })),

    listStaffOptions: staffPerformanceProcedure.query(async ({ ctx }) => {
      requirePerformanceManager(ctx.performanceAccess);
      const staff = await db.getStaffMembers();
      return staff.map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        roles: row.roles,
      }));
    }),

    listMonthlyPlans: staffPerformanceProcedure
      .input(z.object({
        staffUserId: z.number().int().positive().optional(),
        limit: z.number().int().min(1).max(60).default(24),
      }))
      .query(async ({ ctx, input }) => {
        const staffUserId = input.staffUserId ?? ctx.user.id;
        requirePerformanceOwnerOrManager(ctx.performanceAccess, ctx.user.id, staffUserId);
        return db.listStaffPerformanceMonthlyPlans(staffUserId, input.limit);
      }),

    getMonthlyPlan: staffPerformanceProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        const plan = await db.getStaffPerformanceMonthlyPlan(input.id);
        if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "Monthly plan not found" });
        requirePerformanceOwnerOrManager(ctx.performanceAccess, ctx.user.id, plan.staffUserId);
        return plan;
      }),

    createMonthlyPlan: staffPerformanceProcedure
      .input(z.object({
        staffUserId: z.number().int().positive(),
        month: performanceMonthSchema,
        title: shortPerformanceText,
        summary: longPerformanceText.nullish(),
        expectedOutcomes: longPerformanceText.nullish(),
      }))
      .mutation(async ({ ctx, input }) => {
        requirePerformanceManager(ctx.performanceAccess);
        const staff = await db.getUserById(input.staffUserId);
        if (!staff || !staff.isStaff) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Performance plans require an active staff member" });
        }
        const staffRoles = await db.getUserRoles(input.staffUserId);
        if (!staffRoles.some((row) => row.role === "staff_performance_employee")) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Assign the staff performance employee role before creating a plan",
          });
        }
        try {
          return await db.createStaffPerformanceMonthlyPlan({
            ...input,
            actorUserId: ctx.user.id,
          });
        } catch (error) {
          throwStaffPerformancePersistenceError(error);
        }
      }),

    updateMonthlyPlan: staffPerformanceProcedure
      .input(z.object({
        id: z.number().int().positive(),
        version: z.number().int().positive(),
        title: shortPerformanceText,
        summary: longPerformanceText.nullish(),
        expectedOutcomes: longPerformanceText.nullish(),
      }))
      .mutation(async ({ ctx, input }) => {
        requirePerformanceManager(ctx.performanceAccess);
        const plan = await db.getStaffPerformanceMonthlyPlan(input.id);
        if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "Monthly plan not found" });
        requireEditablePerformanceRecord(plan.status);
        try {
          return await db.updateStaffPerformanceMonthlyPlan({
            ...input,
            staffUserId: plan.staffUserId,
            actorUserId: ctx.user.id,
          });
        } catch (error) {
          throwStaffPerformancePersistenceError(error);
        }
      }),

    transitionMonthlyPlan: staffPerformanceProcedure
      .input(z.object({
        id: z.number().int().positive(),
        version: z.number().int().positive(),
        toStatus: staffPerformanceStatusSchema,
      }))
      .mutation(async ({ ctx, input }) => {
        requirePerformanceManager(ctx.performanceAccess);
        const plan = await db.getStaffPerformanceMonthlyPlan(input.id);
        if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "Monthly plan not found" });
        const fromStatus = plan.status as StaffPerformanceStatus;
        requirePerformanceTransition("manager", fromStatus, input.toStatus);
        if (input.toStatus === "submitted") {
          const totalWeight = plan.goals.reduce((sum, goal) => sum + goal.weight, 0);
          if (plan.goals.length === 0 || totalWeight !== 100) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "A submitted monthly plan must have goals totaling exactly 100% weight",
            });
          }
        }
        try {
          return await db.transitionStaffPerformanceMonthlyPlan({
            id: input.id,
            version: input.version,
            fromStatus,
            toStatus: input.toStatus,
            staffUserId: plan.staffUserId,
            actorUserId: ctx.user.id,
          });
        } catch (error) {
          throwStaffPerformancePersistenceError(error);
        }
      }),

    createGoal: staffPerformanceProcedure
      .input(z.object({
        planId: z.number().int().positive(),
        title: shortPerformanceText,
        description: longPerformanceText.nullish(),
        expectedResult: z.string().trim().min(1).max(2000),
        weight: z.number().int().min(0).max(100),
        sortOrder: z.number().int().min(0).max(1000).default(0),
      }))
      .mutation(async ({ ctx, input }) => {
        requirePerformanceManager(ctx.performanceAccess);
        const plan = await db.getStaffPerformanceMonthlyPlan(input.planId);
        if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "Monthly plan not found" });
        requireEditablePerformanceRecord(plan.status);
        const totalWeight = plan.goals.reduce((sum, goal) => sum + goal.weight, 0) + input.weight;
        if (totalWeight > 100) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Monthly goal weights cannot exceed 100%" });
        }
        return db.createStaffPerformanceGoal({
          ...input,
          staffUserId: plan.staffUserId,
          actorUserId: ctx.user.id,
        });
      }),

    updateGoal: staffPerformanceProcedure
      .input(z.object({
        id: z.number().int().positive(),
        title: shortPerformanceText,
        description: longPerformanceText.nullish(),
        expectedResult: z.string().trim().min(1).max(2000),
        weight: z.number().int().min(0).max(100),
        sortOrder: z.number().int().min(0).max(1000),
      }))
      .mutation(async ({ ctx, input }) => {
        requirePerformanceManager(ctx.performanceAccess);
        const goal = await db.getStaffPerformanceGoal(input.id);
        if (!goal) throw new TRPCError({ code: "NOT_FOUND", message: "Goal not found" });
        requireEditablePerformanceRecord(goal.planStatus);
        const plan = await db.getStaffPerformanceMonthlyPlan(goal.planId);
        if (!plan) throw new TRPCError({ code: "NOT_FOUND", message: "Monthly plan not found" });
        const totalWeight = plan.goals
          .filter((row) => row.id !== input.id)
          .reduce((sum, row) => sum + row.weight, 0) + input.weight;
        if (totalWeight > 100) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Monthly goal weights cannot exceed 100%" });
        }
        return db.updateStaffPerformanceGoal({
          ...input,
          staffUserId: goal.staffUserId,
          actorUserId: ctx.user.id,
        });
      }),

    deleteGoal: staffPerformanceProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        requirePerformanceManager(ctx.performanceAccess);
        const goal = await db.getStaffPerformanceGoal(input.id);
        if (!goal) throw new TRPCError({ code: "NOT_FOUND", message: "Goal not found" });
        requireEditablePerformanceRecord(goal.planStatus);
        await db.deleteStaffPerformanceGoal({
          id: input.id,
          planId: goal.planId,
          staffUserId: goal.staffUserId,
          actorUserId: ctx.user.id,
        });
        return { success: true };
      }),

    listDailyLogs: staffPerformanceProcedure
      .input(z.object({
        staffUserId: z.number().int().positive().optional(),
        limit: z.number().int().min(1).max(90).default(31),
      }))
      .query(async ({ ctx, input }) => {
        const staffUserId = input.staffUserId ?? ctx.user.id;
        requirePerformanceOwnerOrManager(ctx.performanceAccess, ctx.user.id, staffUserId);
        return db.listStaffPerformanceDailyLogs(staffUserId, input.limit);
      }),

    getDailyLog: staffPerformanceProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        const log = await db.getStaffPerformanceDailyLog(input.id);
        if (!log) throw new TRPCError({ code: "NOT_FOUND", message: "Daily log not found" });
        requirePerformanceOwnerOrManager(ctx.performanceAccess, ctx.user.id, log.staffUserId);
        return log;
      }),

    createDailyLog: staffPerformanceProcedure
      .input(z.object({
        localDate: performanceDateSchema,
        timezone: performanceTimezoneSchema.default("Asia/Amman"),
      }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.performanceAccess !== "employee") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only employees can create their daily logs" });
        }
        try {
          return await db.createStaffPerformanceDailyLog({
            ...input,
            staffUserId: ctx.user.id,
            actorUserId: ctx.user.id,
          });
        } catch (error) {
          throwStaffPerformancePersistenceError(error);
        }
      }),

    updateDailyLog: staffPerformanceProcedure
      .input(z.object({
        id: z.number().int().positive(),
        version: z.number().int().positive(),
        endSummary: longPerformanceText.nullish(),
        employeeNotes: longPerformanceText.nullish(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.performanceAccess !== "employee") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only employees can update daily work details" });
        }
        const log = await db.getStaffPerformanceDailyLog(input.id);
        if (!log) throw new TRPCError({ code: "NOT_FOUND", message: "Daily log not found" });
        requirePerformanceOwnerOrManager("employee", ctx.user.id, log.staffUserId);
        requireEditablePerformanceRecord(log.status);
        try {
          return await db.updateStaffPerformanceDailyLog({
            ...input,
            staffUserId: log.staffUserId,
            actorUserId: ctx.user.id,
          });
        } catch (error) {
          throwStaffPerformancePersistenceError(error);
        }
      }),

    createDailyTask: staffPerformanceProcedure
      .input(z.object({
        dailyLogId: z.number().int().positive(),
        monthlyGoalId: z.number().int().positive().nullish(),
        title: shortPerformanceText,
        expectedOutput: z.string().trim().min(1).max(2000),
        actualOutput: longPerformanceText.nullish(),
        completed: z.boolean().default(false),
        notes: longPerformanceText.nullish(),
        sortOrder: z.number().int().min(0).max(1000).default(0),
      }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.performanceAccess !== "employee") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only employees can manage daily tasks" });
        }
        const log = await db.getStaffPerformanceDailyLog(input.dailyLogId);
        if (!log) throw new TRPCError({ code: "NOT_FOUND", message: "Daily log not found" });
        requirePerformanceOwnerOrManager("employee", ctx.user.id, log.staffUserId);
        requireEditablePerformanceRecord(log.status);
        if (input.monthlyGoalId) {
          const goal = await db.getStaffPerformanceGoal(input.monthlyGoalId);
          if (!goal || goal.staffUserId !== log.staffUserId || goal.planMonth !== log.localDate.slice(0, 7)) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "The selected goal does not belong to this employee and month" });
          }
        }
        return db.createStaffPerformanceDailyTask({
          ...input,
          staffUserId: log.staffUserId,
          actorUserId: ctx.user.id,
        });
      }),

    updateDailyTask: staffPerformanceProcedure
      .input(z.object({
        id: z.number().int().positive(),
        monthlyGoalId: z.number().int().positive().nullish(),
        title: shortPerformanceText,
        expectedOutput: z.string().trim().min(1).max(2000),
        actualOutput: longPerformanceText.nullish(),
        completed: z.boolean(),
        notes: longPerformanceText.nullish(),
        sortOrder: z.number().int().min(0).max(1000),
      }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.performanceAccess !== "employee") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only employees can manage daily tasks" });
        }
        const task = await db.getStaffPerformanceDailyTask(input.id);
        if (!task) throw new TRPCError({ code: "NOT_FOUND", message: "Daily task not found" });
        requirePerformanceOwnerOrManager("employee", ctx.user.id, task.staffUserId);
        requireEditablePerformanceRecord(task.logStatus);
        if (input.monthlyGoalId) {
          const [goal, log] = await Promise.all([
            db.getStaffPerformanceGoal(input.monthlyGoalId),
            db.getStaffPerformanceDailyLog(task.dailyLogId),
          ]);
          if (!goal || !log || goal.staffUserId !== task.staffUserId || goal.planMonth !== log.localDate.slice(0, 7)) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "The selected goal does not belong to this employee and month" });
          }
        }
        return db.updateStaffPerformanceDailyTask({
          ...input,
          staffUserId: task.staffUserId,
          actorUserId: ctx.user.id,
        });
      }),

    deleteDailyTask: staffPerformanceProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.performanceAccess !== "employee") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only employees can manage daily tasks" });
        }
        const task = await db.getStaffPerformanceDailyTask(input.id);
        if (!task) throw new TRPCError({ code: "NOT_FOUND", message: "Daily task not found" });
        requirePerformanceOwnerOrManager("employee", ctx.user.id, task.staffUserId);
        requireEditablePerformanceRecord(task.logStatus);
        await db.deleteStaffPerformanceDailyTask({
          id: input.id,
          dailyLogId: task.dailyLogId,
          staffUserId: task.staffUserId,
          actorUserId: ctx.user.id,
        });
        return { success: true };
      }),

    transitionDailyLog: staffPerformanceProcedure
      .input(z.object({
        id: z.number().int().positive(),
        version: z.number().int().positive(),
        toStatus: staffPerformanceStatusSchema,
        managerFeedback: longPerformanceText.nullish(),
      }))
      .mutation(async ({ ctx, input }) => {
        const log = await db.getStaffPerformanceDailyLog(input.id);
        if (!log) throw new TRPCError({ code: "NOT_FOUND", message: "Daily log not found" });
        requirePerformanceOwnerOrManager(ctx.performanceAccess, ctx.user.id, log.staffUserId);
        const actor: StaffPerformanceActor = ctx.performanceAccess;
        const fromStatus = log.status as StaffPerformanceStatus;
        requirePerformanceTransition(actor, fromStatus, input.toStatus);
        if (actor === "employee" && input.managerFeedback !== undefined) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Employees cannot add manager feedback" });
        }
        requireManagerFeedbackForReturn(
          actor,
          input.toStatus,
          input.managerFeedback,
          "daily log"
        );
        if (input.toStatus === "submitted" && (log.tasks.length === 0 || !log.endSummary?.trim())) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "A daily log requires at least one task and an end-of-day summary before submission",
          });
        }
        try {
          const updated = await db.transitionStaffPerformanceDailyLog({
            id: input.id,
            version: input.version,
            fromStatus,
            toStatus: input.toStatus,
            managerFeedback: actor === "manager" ? input.managerFeedback : undefined,
            staffUserId: log.staffUserId,
            actorUserId: ctx.user.id,
          });
          if (input.toStatus === "submitted") {
            await db.notifyStaffByEvent('staff_performance_submitted', {
              titleEn: `Daily work submitted by ${ctx.user.name || ctx.user.email}`,
              titleAr: `تم إرسال العمل اليومي من ${ctx.user.name || ctx.user.email}`,
              metadata: { staffUserId: log.staffUserId, dailyLogId: input.id },
            }).catch(() => {});
          }
          return updated;
        } catch (error) {
          throwStaffPerformancePersistenceError(error);
        }
      }),

    listWeeklyReports: staffPerformanceProcedure
      .input(z.object({
        staffUserId: z.number().int().positive().optional(),
        limit: z.number().int().min(1).max(104).default(26),
      }))
      .query(async ({ ctx, input }) => {
        const staffUserId = input.staffUserId ?? ctx.user.id;
        requirePerformanceOwnerOrManager(ctx.performanceAccess, ctx.user.id, staffUserId);
        return db.listStaffPerformanceWeeklyReports(staffUserId, input.limit);
      }),

    getWeeklyReport: staffPerformanceProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        const report = await db.getStaffPerformanceWeeklyReport(input.id);
        if (!report) throw new TRPCError({ code: "NOT_FOUND", message: "Weekly report not found" });
        requirePerformanceOwnerOrManager(ctx.performanceAccess, ctx.user.id, report.staffUserId);
        return report;
      }),

    createWeeklyReport: staffPerformanceProcedure
      .input(z.object({
        weekStart: performanceDateSchema,
        weekEnd: performanceDateSchema,
        timezone: performanceTimezoneSchema.default("Asia/Amman"),
      }).refine(
        (value) => isValidPerformanceWeek(value.weekStart, value.weekEnd),
        { message: "Weekly reports must run from Monday through Sunday", path: ["weekEnd"] },
      ))
      .mutation(async ({ ctx, input }) => {
        if (ctx.performanceAccess !== "employee") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only employees can create weekly reports" });
        }
        try {
          return await db.createStaffPerformanceWeeklyReport({
            ...input,
            staffUserId: ctx.user.id,
            actorUserId: ctx.user.id,
          });
        } catch (error) {
          throwStaffPerformancePersistenceError(error);
        }
      }),

    updateWeeklyReport: staffPerformanceProcedure
      .input(z.object({
        id: z.number().int().positive(),
        version: z.number().int().positive(),
        outputs: longPerformanceText.nullish(),
        achievementPercent: z.number().int().min(0).max(100).nullish(),
        complaints: longPerformanceText.nullish(),
        suggestions: longPerformanceText.nullish(),
        blockers: longPerformanceText.nullish(),
        trainingNeeds: longPerformanceText.nullish(),
        toolNeeds: longPerformanceText.nullish(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (ctx.performanceAccess !== "employee") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only employees can update weekly results" });
        }
        const report = await db.getStaffPerformanceWeeklyReport(input.id);
        if (!report) throw new TRPCError({ code: "NOT_FOUND", message: "Weekly report not found" });
        requirePerformanceOwnerOrManager("employee", ctx.user.id, report.staffUserId);
        requireEditablePerformanceRecord(report.status);
        try {
          return await db.updateStaffPerformanceWeeklyReport({
            ...input,
            staffUserId: report.staffUserId,
            actorUserId: ctx.user.id,
          });
        } catch (error) {
          throwStaffPerformancePersistenceError(error);
        }
      }),

    transitionWeeklyReport: staffPerformanceProcedure
      .input(z.object({
        id: z.number().int().positive(),
        version: z.number().int().positive(),
        toStatus: staffPerformanceStatusSchema,
        managerFeedback: longPerformanceText.nullish(),
      }))
      .mutation(async ({ ctx, input }) => {
        const report = await db.getStaffPerformanceWeeklyReport(input.id);
        if (!report) throw new TRPCError({ code: "NOT_FOUND", message: "Weekly report not found" });
        requirePerformanceOwnerOrManager(ctx.performanceAccess, ctx.user.id, report.staffUserId);
        const actor: StaffPerformanceActor = ctx.performanceAccess;
        const fromStatus = report.status as StaffPerformanceStatus;
        requirePerformanceTransition(actor, fromStatus, input.toStatus);
        if (actor === "employee" && input.managerFeedback !== undefined) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Employees cannot add manager feedback" });
        }
        requireManagerFeedbackForReturn(
          actor,
          input.toStatus,
          input.managerFeedback,
          "weekly report"
        );
        if (
          input.toStatus === "submitted"
          && (!report.outputs?.trim() || report.achievementPercent === null)
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Weekly outputs and achievement percentage are required before submission",
          });
        }
        try {
          return await db.transitionStaffPerformanceWeeklyReport({
            id: input.id,
            version: input.version,
            fromStatus,
            toStatus: input.toStatus,
            managerFeedback: actor === "manager" ? input.managerFeedback : undefined,
            staffUserId: report.staffUserId,
            actorUserId: ctx.user.id,
          });
        } catch (error) {
          throwStaffPerformancePersistenceError(error);
        }
      }),

    auditLog: staffPerformanceProcedure
      .input(z.object({
        entityType: z.enum(["monthly_plan", "goal", "daily_log", "daily_task", "weekly_report"]),
        entityId: z.number().int().positive(),
        limit: z.number().int().min(1).max(200).default(50),
      }))
      .query(async ({ ctx, input }) => {
        const rows = await db.listStaffPerformanceAuditLogs(input);
        if (rows.length === 0) return [];
        requirePerformanceOwnerOrManager(ctx.performanceAccess, ctx.user.id, rows[0].staffUserId);
        return rows;
      }),
  }),

  monitoring: router({
    summary: adminProcedure
      .input(z.object({ days: z.number().min(1).max(90).optional() }).optional())
      .query(async ({ input }) => {
        return db.getStaffMonitoringSummary(input?.days ?? 14);
      }),

    actions: adminProcedure
      .input(z.object({
        days: z.number().min(1).max(90).optional(),
        staffUserId: z.number().optional(),
        limit: z.number().min(1).max(200).optional(),
      }).optional())
      .query(async ({ input }) => {
        return db.listStaffActionLogs({
          days: input?.days,
          staffUserId: input?.staffUserId,
          limit: input?.limit,
        });
      }),

    sessions: adminProcedure
      .input(z.object({
        days: z.number().min(1).max(90).optional(),
        staffUserId: z.number().optional(),
        limit: z.number().min(1).max(200).optional(),
        status: z.enum(['all', 'active', 'closed']).optional(),
      }).optional())
      .query(async ({ input }) => {
        return db.listStaffSessions({
          days: input?.days,
          staffUserId: input?.staffUserId,
          limit: input?.limit,
          status: input?.status,
        });
      }),

    actionsPage: adminProcedure
      .input(z.object({
        staffUserId: z.number().optional(),
        from: z.string().datetime().optional(),
        to: z.string().datetime().optional(),
        actionType: z.string().max(120).optional(),
        limit: z.number().min(1).max(199).default(50),
        offset: z.number().min(0).default(0),
      }))
      .query(async ({ input }) => {
        const rows = await db.listStaffActionLogs({
          staffUserId: input.staffUserId,
          from: input.from ? new Date(input.from) : undefined,
          to: input.to ? new Date(input.to) : undefined,
          actionType: input.actionType,
          limit: input.limit + 1,
          offset: input.offset,
        });
        return { rows: rows.slice(0, input.limit), hasMore: rows.length > input.limit };
      }),

    sessionsPage: adminProcedure
      .input(z.object({
        staffUserId: z.number().optional(),
        from: z.string().datetime().optional(),
        to: z.string().datetime().optional(),
        status: z.enum(["all", "active", "closed"]).default("all"),
        limit: z.number().min(1).max(199).default(50),
        offset: z.number().min(0).default(0),
      }))
      .query(async ({ input }) => {
        const rows = await db.listStaffSessions({
          staffUserId: input.staffUserId,
          from: input.from ? new Date(input.from) : undefined,
          to: input.to ? new Date(input.to) : undefined,
          status: input.status,
          limit: input.limit + 1,
          offset: input.offset,
        });
        return { rows: rows.slice(0, input.limit), hasMore: rows.length > input.limit };
      }),

    dailyReport: adminProcedure
      .input(z.object({
        staffUserId: z.number(),
        localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        timezone: z.string().min(1).max(100),
        from: z.string().datetime(),
        to: z.string().datetime(),
        revealNetwork: z.boolean().optional(),
      }))
      .query(async ({ ctx, input }) => {
        const from = new Date(input.from);
        const to = new Date(input.to);
        const rangeMs = to.getTime() - from.getTime();
        if (rangeMs <= 0 || rangeMs > 36 * 60 * 60 * 1000) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Daily report range must be between 0 and 36 hours." });
        }
        const report = await db.getStaffDailyReport({
          staffUserId: input.staffUserId,
          localDate: input.localDate,
          timezone: input.timezone,
          from,
          to,
          revealNetwork: Boolean(input.revealNetwork),
        });
        if (!report) throw new TRPCError({ code: "NOT_FOUND", message: "Staff member not found." });
        await db.logAdminAction(ctx.admin.id, input.staffUserId, "view_staff_daily_report", {
          localDate: input.localDate,
          timezone: input.timezone,
          revealNetwork: Boolean(input.revealNetwork),
        });
        return report;
      }),

    schedule: adminProcedure
      .input(z.object({ staffUserId: z.number() }))
      .query(({ input }) => db.getStaffWorkSchedule(input.staffUserId)),

    updateSchedule: adminProcedure
      .input(z.object({
        staffUserId: z.number(),
        timezone: z.string().min(1).max(100),
        workDays: z.array(z.number().int().min(0).max(6)).max(7),
        startTime: z.string().regex(/^\d{2}:\d{2}$/),
        endTime: z.string().regex(/^\d{2}:\d{2}$/),
        graceMinutes: z.number().int().min(0).max(120),
        enabled: z.boolean(),
      }))
      .mutation(async ({ ctx, input }) => {
        const schedule = await db.upsertStaffWorkSchedule(input);
        await db.logAdminAction(ctx.admin.id, input.staffUserId, "update_staff_work_schedule", {
          timezone: input.timezone,
          workDays: input.workDays,
          startTime: input.startTime,
          endTime: input.endTime,
          graceMinutes: input.graceMinutes,
          enabled: input.enabled,
        });
        return schedule;
      }),

    terminateSession: adminProcedure
      .input(z.object({ sessionRecordId: z.number().int().positive(), staffUserId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const result = await db.terminateStaffSession(input.sessionRecordId);
        await db.logAdminAction(ctx.admin.id, input.staffUserId, "terminate_staff_session", {
          sessionRecordId: input.sessionRecordId,
          terminated: result.terminated,
        });
        return result;
      }),
  }),

  // ============================================================================
  // Organic search business-owner intake (full admins only)
  // ============================================================================
  seoOwnerIntake: router({
    get: adminProcedure.query(async () => db.getSeoOwnerIntake()),

    save: adminProcedure
      .input(z.object({
        answers: z.record(z.string().max(64), z.string().max(5000)),
      }))
      .mutation(async ({ ctx, input }) => {
        const invalidQuestionIds = Object.keys(input.answers).filter(
          questionId => !SEO_OWNER_INTAKE_QUESTION_IDS.has(questionId),
        );
        if (invalidQuestionIds.length > 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Unknown intake questions: ${invalidQuestionIds.join(", ")}`,
          });
        }
        if (Object.keys(input.answers).length === 0) {
          return { savedAt: new Date().toISOString(), savedCount: 0 };
        }
        return db.saveSeoOwnerIntakeAnswers(input.answers, ctx.admin.id);
      }),

    submit: adminProcedure
      .input(z.object({
        answers: z.record(z.string().max(64), z.string().max(5000)),
      }))
      .mutation(async ({ ctx, input }) => {
        const invalidQuestionIds = Object.keys(input.answers).filter(
          questionId => !SEO_OWNER_INTAKE_QUESTION_IDS.has(questionId),
        );
        if (invalidQuestionIds.length > 0) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Unknown intake question." });
        }
        const missingQuestionIds = SEO_OWNER_INTAKE_REQUIRED_IDS.filter(
          questionId => !input.answers[questionId]?.trim(),
        );
        if (missingQuestionIds.length > 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Complete the required first-article answers: ${missingQuestionIds.join(", ")}`,
          });
        }
        await db.saveSeoOwnerIntakeAnswers(input.answers, ctx.admin.id);
        const result = await db.submitSeoOwnerIntake(ctx.admin.id);
        await db.logAdminAction(ctx.admin.id, ctx.admin.id, "submit_seo_owner_intake", {
          answeredCount: Object.values(input.answers).filter(value => value.trim()).length,
        });
        return result;
      }),
  }),

  livePackageOwnerReview: router({
    get: adminProcedure.query(async () => db.getLivePackageOwnerReview()),
    save: adminProcedure
      .input(z.object({ answers: z.record(z.string().max(64), z.string().max(5000)) }))
      .mutation(async ({ ctx, input }) => {
        const invalidIds = Object.keys(input.answers).filter(id => !LIVE_PACKAGE_OWNER_REVIEW_QUESTION_IDS.has(id));
        if (invalidIds.length) throw new TRPCError({ code: "BAD_REQUEST", message: `Unknown review questions: ${invalidIds.join(", ")}` });
        if (!Object.keys(input.answers).length) return { savedAt: new Date().toISOString(), savedCount: 0 };
        return db.saveLivePackageOwnerAnswers(input.answers, ctx.admin.id);
      }),
    submit: adminProcedure
      .input(z.object({ answers: z.record(z.string().max(64), z.string().max(5000)) }))
      .mutation(async ({ ctx, input }) => {
        const invalidIds = Object.keys(input.answers).filter(id => !LIVE_PACKAGE_OWNER_REVIEW_QUESTION_IDS.has(id));
        if (invalidIds.length) throw new TRPCError({ code: "BAD_REQUEST", message: "Unknown review question." });
        const missingIds = LIVE_PACKAGE_OWNER_REVIEW_REQUIRED_IDS.filter(id => !input.answers[id]?.trim());
        if (missingIds.length) throw new TRPCError({ code: "BAD_REQUEST", message: `Complete all required answers: ${missingIds.join(", ")}` });
        await db.saveLivePackageOwnerAnswers(input.answers, ctx.admin.id);
        const result = await db.submitLivePackageOwnerReview(ctx.admin.id);
        await db.logAdminAction(ctx.admin.id, ctx.admin.id, "submit_live_package_owner_review", {
          answeredCount: Object.values(input.answers).filter(value => value.trim()).length,
        });
        return result;
      }),
  }),

  // ============================================================================
  // Admin Settings (site-wide config)
  // ============================================================================
  adminSettings: router({
    getAll: adminProcedure.query(async () => {
      return db.getAllAdminSettings();
    }),

    featureOverview: adminProcedure.query(async () => {
      return db.getAdminFeatureOverview();
    }),

    update: adminProcedure
      .input(z.object({ key: z.string().min(1).max(100), value: z.string().max(5000) }))
      .mutation(async ({ input }) => {
        await db.setAdminSetting(input.key, input.value);
        return { success: true };
      }),

    updateFeatureFlag: adminProcedure
      .input(z.object({
        key: z.enum(ADMIN_FEATURE_FLAG_KEYS),
        enabled: z.boolean(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (input.key === "student_surveys_blocking_enabled" && input.enabled) {
          const surveysEnabled = await db.getAdminSetting("student_surveys_enabled");
          if (surveysEnabled !== "true") {
            throw new TRPCError({
              code: "PRECONDITION_FAILED",
              message: "Enable student surveys before enabling gradual survey blocking.",
            });
          }
        }

        if (input.key === "student_community_enabled" && input.enabled) {
          const terms = await db.listStudentCommunityPolicyTerms({
            activeOnly: true,
          });
          const hasCompetitorTerm = terms.some(
            term => term.category === "competitor",
          );
          const hasProhibitedLanguageTerm = terms.some(
            term => term.category === "prohibited_language",
          );
          const missingRequirements = [
            !ENV.openaiApiKey ? "automated content checks are not connected"
              : null,
            !hasCompetitorTerm ? "at least one active competitor term" : null,
            !hasProhibitedLanguageTerm
              ? "at least one active prohibited-language term"
              : null,
          ].filter(Boolean);
          if (missingRequirements.length > 0) {
            throw new TRPCError({
              code: "PRECONDITION_FAILED",
              message: `Community activation blocked. Missing: ${missingRequirements.join(", ")}.`,
            });
          }
        }

        const updates = getAdminFeatureFlagUpdates(input.key, input.enabled);
        for (const update of updates) {
          await db.setAdminSetting(update.key, String(update.enabled));
        }
        await db.logAdminAction(ctx.admin.id, ctx.admin.id, "update_feature_flag", {
          requestedKey: input.key,
          requestedEnabled: input.enabled,
          updates,
        });
        return { success: true, updates };
      }),

    // Per-staff or admin: update own notification email preferences
    updateNotificationPrefs: notificationStaffProcedure
      .input(z.object({ prefs: z.record(z.string(), z.boolean()) }))
      .mutation(async ({ ctx, input }) => {
        await db.updateStaffNotificationPrefs(ctx.user.id, input.prefs);
        return { success: true };
      }),

    getNotificationPrefs: notificationStaffProcedure.query(async ({ ctx }) => {
      return db.getStaffNotificationPrefs(ctx.user.id);
    }),
  }),

  // Temporary admin utility: send a one-off email via the configured email provider.
  adminEmail: router({
    deliveryLogs: adminOrRoleProcedure(['email_logs_viewer'])
      .input(z.object({
        limit: z.number().min(1).max(500).optional(),
        offset: z.number().min(0).optional(),
        recipientQuery: z.string().optional(),
        recipientUserId: z.number().optional(),
        eventType: z.string().optional(),
        eventCategory: z.enum(EMAIL_DELIVERY_EVENT_CATEGORIES).optional(),
        status: z.enum(['sent', 'deferred', 'delivered', 'bounced_soft', 'bounced_hard', 'rejected', 'complained', 'failed', 'skipped_unsubscribed', 'skipped_suppressed', 'skipped_deduped', 'skipped_renewed']).optional(),
        fromDate: z.string().optional(),
        toDate: z.string().optional(),
      }).optional())
      .query(async ({ input }) => {
        return db.getEmailDeliveryLogs({
          limit: input?.limit,
          offset: input?.offset,
          recipientQuery: input?.recipientQuery,
          recipientUserId: input?.recipientUserId,
          eventType: input?.eventType,
          eventCategory: input?.eventCategory,
          status: input?.status,
          fromDate: input?.fromDate,
          toDate: input?.toDate,
        });
      }),
    deliveryLogSummary: adminOrRoleProcedure(['email_logs_viewer'])
      .input(z.object({
        recipientQuery: z.string().optional(),
        recipientUserId: z.number().optional(),
        eventType: z.string().optional(),
        eventCategory: z.enum(EMAIL_DELIVERY_EVENT_CATEGORIES).optional(),
        status: z.enum(['sent', 'deferred', 'delivered', 'bounced_soft', 'bounced_hard', 'rejected', 'complained', 'failed', 'skipped_unsubscribed', 'skipped_suppressed', 'skipped_deduped', 'skipped_renewed']).optional(),
        fromDate: z.string().optional(),
        toDate: z.string().optional(),
      }).optional())
      .query(async ({ input }) => {
        return db.getEmailDeliveryLogSummary({
          recipientQuery: input?.recipientQuery,
          recipientUserId: input?.recipientUserId,
          eventType: input?.eventType,
          eventCategory: input?.eventCategory,
          status: input?.status,
          fromDate: input?.fromDate,
          toDate: input?.toDate,
        });
      }),
    outboxHealth: adminProcedure.query(async () => {
      const [health, bulkDeliveryControl, supportStaff] = await Promise.all([
        db.getEmailOutboxHealth(5),
        db.getEmailBulkDeliveryControl(),
        db.getSupportStaffEmailHealth(),
      ]);
      return { ...health, bulkDeliveryControl, supportStaff };
    }),
    setBulkDeliveryPaused: adminProcedure
      .input(z.object({ paused: z.boolean() }))
      .mutation(async ({ ctx, input }) => {
        const state = await db.setEmailBulkDeliveryManualPause({
          paused: input.paused,
          adminId: ctx.admin.id,
        });
        await db.logAdminAction(
          ctx.admin.id,
          ctx.admin.id,
          input.paused ? "pause_bulk_email_delivery" : "resume_automatic_bulk_email_delivery",
          { state },
        );
        return state;
      }),
    drainDueOutbox: adminProcedure
      .mutation(async ({ ctx }) => {
        const result = await drainDueEmailOutbox();
        await db.logAdminAction(ctx.admin.id, ctx.admin.id, "drain_due_email_outbox", result);
        return result;
      }),
    sendOne: adminProcedure
      .input(z.object({
        to: z.string().email(),
        subject: z.string().min(1),
        html: z.string().min(1),
        text: z.string().min(1),
      }))
      .mutation(async ({ input }) => {
        await sendEmail({
          to: input.to,
          subject: input.subject,
          html: input.html,
          text: input.text,
          audit: {
            eventType: 'admin_manual',
            templateId: 'admin_manual',
          },
        });
        return { success: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;
