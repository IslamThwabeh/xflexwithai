import { index, int, sqliteTable, text, integer, unique, uniqueIndex, real, primaryKey, check } from "drizzle-orm/sqlite-core";
import { relations, sql } from "drizzle-orm";

/**
 * Core user table backing auth flow.
 */
export const users = sqliteTable("users", {
  id: int("id").primaryKey({ autoIncrement: true }),
  email: text("email", { length: 320 }).notNull().unique(),
  passwordHash: text("passwordHash", { length: 255 }).notNull(),
  loginSecurityMode: text("loginSecurityMode", { length: 30 }).default("password_or_otp").notNull(),
  name: text("name"),
  publicSupportName: text("publicSupportName", { length: 80 }),
  phone: text("phone", { length: 20 }),
  city: text("city", { length: 100 }),
  country: text("country", { length: 100 }),
  emailVerified: integer("emailVerified", { mode: 'boolean' }).default(false).notNull(),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
  lastSignedIn: text("lastSignedIn").default(sql`(datetime('now'))`).notNull(),
  lastActiveAt: text("lastActiveAt"),
  lastInteractiveAt: text("lastInteractiveAt"),
  notificationPrefs: text("notificationPrefs").default("{}"),
  telegram_user_id: text("telegram_user_id").unique(),
  user_type: text("user_type", { length: 20 }).default("web"),
  pointsBalance: integer("points_balance").default(0).notNull(),
  referralCode: text("referralCode"),
  isStaff: integer("isStaff", { mode: 'boolean' }).default(false).notNull(),
  brokerOnboardingComplete: integer("brokerOnboardingComplete", { mode: 'boolean' }).default(false).notNull(),
  firstPackageActivatedAt: text("firstPackageActivatedAt"),
  staffNotificationPrefs: text("staffNotificationPrefs").default("{}"),
  loginBlockedAt: text("login_blocked_at"),
  loginBlockedReason: text("login_blocked_reason"),
  loginBlockedByType: text("login_blocked_by_type"), // admin | support
  loginBlockedById: integer("login_blocked_by_id"),
}, table => ({
  customerRegisteredIndex: index('idx_users_customer_registered').on(table.isStaff, sql`julianday(${table.createdAt})`, table.id),
  customerCountryIndex: index('idx_users_customer_country').on(table.isStaff, table.country),
}));

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Email OTPs for passwordless sign-in.
 * Store only hashed codes + salt.
 */
export const authEmailOtps = sqliteTable("authEmailOtps", {
  id: int("id").primaryKey({ autoIncrement: true }),
  email: text("email", { length: 320 }).notNull(),
  purpose: text("purpose", { length: 20 }).default("login").notNull(),
  codeHash: text("codeHash", { length: 128 }).notNull(),
  salt: text("salt", { length: 64 }).notNull(),
  ipHash: text("ipHash", { length: 128 }),
  userAgentHash: text("userAgentHash", { length: 128 }),
  sentAtMs: integer("sentAtMs").notNull(),
  expiresAtMs: integer("expiresAtMs").notNull(),
  attempts: integer("attempts").default(0).notNull(),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
});

export type AuthEmailOtp = typeof authEmailOtps.$inferSelect;
export type InsertAuthEmailOtp = typeof authEmailOtps.$inferInsert;

/**
 * Admins table - separate from regular users
 */
export const admins = sqliteTable("admins", {
  id: int("id").primaryKey({ autoIncrement: true }),
  email: text("email", { length: 320 }).notNull().unique(),
  passwordHash: text("passwordHash", { length: 255 }).notNull(),
  name: text("name"),
  passwordChangedAt: text("passwordChangedAt"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
  lastSignedIn: text("lastSignedIn").default(sql`(datetime('now'))`).notNull(),
});

export type Admin = typeof admins.$inferSelect;
export type InsertAdmin = typeof admins.$inferInsert;

export const interfaceAnnouncementStates = sqliteTable("interface_announcement_states", {
  announcementId: text("announcement_id").notNull(),
  accountId: integer("account_id").notNull(),
  dismissedAt: text("dismissed_at"),
  deferredLogin: text("deferred_login"),
  updatedAt: text("updated_at").notNull(),
}, table => [
  primaryKey({ columns: [table.announcementId, table.accountId] }),
  check("interface_announcement_account_nonzero", sql`${table.accountId} <> 0`),
]);

/**
 * Shared SEO/business-owner intake. Full admins collaborate on one response set;
 * per-question rows keep autosave updates isolated and auditable.
 */
export const seoOwnerIntake = sqliteTable("seo_owner_intake", {
  id: integer("id").primaryKey().default(1),
  status: text("status").notNull().default("draft"),
  submittedByAdminId: integer("submitted_by_admin_id").references(() => admins.id, { onDelete: "set null" }),
  submittedAt: text("submitted_at"),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
});

export type SeoOwnerIntake = typeof seoOwnerIntake.$inferSelect;

export const seoOwnerIntakeAnswers = sqliteTable("seo_owner_intake_answers", {
  questionId: text("question_id").primaryKey(),
  answerText: text("answer_text").notNull().default(""),
  updatedByAdminId: integer("updated_by_admin_id").references(() => admins.id, { onDelete: "set null" }),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
});

export type SeoOwnerIntakeAnswer = typeof seoOwnerIntakeAnswers.$inferSelect;

export const livePackageOwnerReview = sqliteTable("live_package_owner_review", {
  id: integer("id").primaryKey().default(1),
  status: text("status").notNull().default("draft"),
  submittedByAdminId: integer("submitted_by_admin_id").references(() => admins.id, { onDelete: "set null" }),
  submittedAt: text("submitted_at"),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
});

export const livePackageOwnerAnswers = sqliteTable("live_package_owner_answers", {
  questionId: text("question_id").primaryKey(),
  answerText: text("answer_text").notNull().default(""),
  updatedByAdminId: integer("updated_by_admin_id").references(() => admins.id, { onDelete: "set null" }),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
});

export const livePackageOwnerAnswerHistory = sqliteTable("live_package_owner_answer_history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  questionId: text("question_id").notNull(),
  answerText: text("answer_text").notNull(),
  updatedByAdminId: integer("updated_by_admin_id"),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
});

/**
 * Courses table - stores trading course information
 */
export const courses = sqliteTable("courses", {
  id: int("id").primaryKey({ autoIncrement: true }),
  titleEn: text("titleEn", { length: 255 }).notNull(),
  titleAr: text("titleAr", { length: 255 }).notNull(),
  descriptionEn: text("descriptionEn").notNull(),
  descriptionAr: text("descriptionAr").notNull(),
  thumbnailUrl: text("thumbnailUrl"),
  price: integer("price").default(0).notNull(),
  currency: text("currency", { length: 3 }).default("USD").notNull(),
  isPublished: integer("isPublished", { mode: 'boolean' }).default(false).notNull(),
  level: text("level", { length: 20 }).default("beginner").notNull(), // 'beginner' | 'intermediate' | 'advanced'
  duration: integer("duration"),
  stageNumber: integer("stageNumber").default(0), // Stage order (1-8 for the 8 stages)
  introVideoUrl: text("introVideoUrl"), // Short intro video for non-subscribers
  hasPdf: integer("hasPdf", { mode: 'boolean' }).default(false),
  hasIntroVideo: integer("hasIntroVideo", { mode: 'boolean' }).default(false),
  pdfUrl: text("pdfUrl"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
});

export type Course = typeof courses.$inferSelect;
export type InsertCourse = typeof courses.$inferInsert;

/**
 * Episodes table - stores individual course lessons/videos
 */
export const episodes = sqliteTable("episodes", {
  id: int("id").primaryKey({ autoIncrement: true }),
  courseId: integer("courseId").notNull(),
  titleEn: text("titleEn", { length: 255 }).notNull(),
  titleAr: text("titleAr", { length: 255 }).notNull(),
  descriptionEn: text("descriptionEn"),
  descriptionAr: text("descriptionAr"),
  videoUrl: text("videoUrl"),
  duration: integer("duration"),
  order: integer("order").notNull(),
  isFree: integer("isFree", { mode: 'boolean' }).default(false).notNull(),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  courseOrderIdx: index("idx_episodes_course_order_id").on(table.courseId, table.order, table.id),
}));

export type Episode = typeof episodes.$inferSelect;
export type InsertEpisode = typeof episodes.$inferInsert;

/**
 * Enrollments table - tracks user course enrollments and subscriptions
 */
export const enrollments = sqliteTable("enrollments", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  courseId: integer("courseId").notNull(),
  enrolledAt: text("enrolledAt").default(sql`(datetime('now'))`).notNull(),
  lastAccessed: text("lastAccessed").default(sql`(datetime('now'))`).notNull(),
  progressPercentage: integer("progressPercentage").default(0).notNull(),
  completedEpisodes: integer("completedEpisodes").default(0).notNull(),
  completedAt: text("completedAt"),
  paymentStatus: text("paymentStatus", { length: 20 }).default("pending").notNull(), // 'pending' | 'completed' | 'failed' | 'refunded'
  paymentAmount: integer("paymentAmount"),
  paymentCurrency: text("paymentCurrency", { length: 3 }).default("USD"),
  isSubscriptionActive: integer("isSubscriptionActive", { mode: 'boolean' }).default(true).notNull(),
  subscriptionStartDate: text("subscriptionStartDate"),
  subscriptionEndDate: text("subscriptionEndDate"),
  registrationKeyId: integer("registrationKeyId"),
  activatedViaKey: integer("activatedViaKey", { mode: 'boolean' }).default(false).notNull(),
  isAdminSkipped: integer("isAdminSkipped", { mode: 'boolean' }).default(false).notNull(),
}, (table) => ({
  userCourseIdx: index("idx_enrollments_user_course").on(table.userId, table.courseId),
}));

export type Enrollment = typeof enrollments.$inferSelect;
export type InsertEnrollment = typeof enrollments.$inferInsert;

/**
 * Registration Keys table - stores activation keys for package/course access control
 * Legacy: courseId > 0 = course key, 0 = lexai, -1 = recommendation
 * New: packageId != null = package key (grants full package entitlements)
 */
export const registrationKeys = sqliteTable("registrationKeys", {
  id: int("id").primaryKey({ autoIncrement: true }),
  keyCode: text("keyCode", { length: 255 }).notNull().unique(),
  email: text("email", { length: 320 }),
  courseId: integer("courseId").notNull(),
  packageId: integer("packageId"), // NEW: links to packages.id — when set, this is a package key
  isUpgrade: integer("isUpgrade", { mode: 'boolean' }).default(false), // true if this key is an upgrade from Basic→Comprehensive
  isRenewal: integer("isRenewal", { mode: 'boolean' }).default(false), // true if this key extends (renews) an existing subscription
  referredBy: text("referredBy"), // team member who convinced the user to upgrade
  activatedAt: text("activatedAt"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  createdBy: integer("createdBy").notNull(),
  isActive: integer("isActive", { mode: 'boolean' }).default(true).notNull(),
  notes: text("notes"),
  price: integer("price").default(0).notNull(),
  currency: text("currency", { length: 3 }).default("USD").notNull(),
  entitlementDays: integer("entitlementDays"),
  expiresAt: text("expiresAt"),
  orderId: integer("orderId"),
  issuanceType: text("issuanceType").default("manual").notNull(), // manual | order | bulk_inventory
  assignedAt: text("assignedAt"),
  assignedByType: text("assignedByType"), // admin | staff | system
  assignedById: integer("assignedById"),
  configurationNotes: text("configurationNotes"),
  configurationUpdatedAt: text("configurationUpdatedAt"),
  configurationUpdatedByType: text("configurationUpdatedByType"), // admin | staff | system
  configurationUpdatedById: integer("configurationUpdatedById"),
  issuancePurpose: text("issuancePurpose").default("legacy").notNull(), // commercial | internal | compensation | migration | legacy
  activationPolicy: text("activationPolicy").default("legacy").notNull(), // order_required | internal_authorized | admin_exception | legacy
  authorizationReason: text("authorizationReason"),
  authorizedByType: text("authorizedByType"), // admin | staff | system
  authorizedById: integer("authorizedById"),
  authorizedAt: text("authorizedAt"),
  transactionPurpose: text("transactionPurpose"), // new_sale | renewal | upgrade | legacy_migration; null only for unreconciled history
  legacyMigrationId: integer("legacyMigrationId"),
}, (table) => ({
  recentActivationIndex: index("idx_registration_keys_recent_activation")
    .on(table.activatedAt, table.id)
    .where(sql`${table.activatedAt} IS NOT NULL AND ${table.packageId} IS NOT NULL`),
  financialReconciliationManualIndex: index("idx_registration_keys_financial_reconciliation_manual")
    .on(table.id)
    .where(sql`${table.orderId} IS NULL AND ${table.price} > 0 AND COALESCE(${table.isRenewal}, 0) = 0 AND COALESCE(${table.isUpgrade}, 0) = 0`),
  financialReconciliationRenewalIndex: index("idx_registration_keys_financial_reconciliation_renewal")
    .on(table.id)
    .where(sql`${table.orderId} IS NULL AND ${table.price} > 0 AND ${table.isRenewal} = 1`),
  financialReconciliationUpgradeIndex: index("idx_registration_keys_financial_reconciliation_upgrade")
    .on(table.id)
    .where(sql`${table.orderId} IS NULL AND ${table.price} > 0 AND COALESCE(${table.isRenewal}, 0) = 0 AND ${table.isUpgrade} = 1`),
  financialReconciliationFreeIndex: index("idx_registration_keys_financial_reconciliation_free")
    .on(table.id)
    .where(sql`${table.orderId} IS NULL AND ${table.price} <= 0`),
  orderActivationReconciliationIndex: index("idx_registration_keys_order_activation_reconciliation")
    .on(table.activatedAt, table.id)
    .where(sql`${table.orderId} IS NOT NULL`),
  orderGuardIndex: index('idx_registration_keys_order_guard').on(table.orderId).where(sql`${table.orderId} IS NOT NULL`),
  customerActivationIndex: index('idx_registration_keys_customer_activation').on(sql`lower(trim(${table.email}))`, table.isRenewal).where(sql`${table.packageId} IS NOT NULL AND ${table.activatedAt} IS NOT NULL`),
}));

export type RegistrationKey = typeof registrationKeys.$inferSelect;
export type InsertRegistrationKey = typeof registrationKeys.$inferInsert;

/**
 * Immutable package-key activation audit. Key codes are intentionally not
 * stored here; keyId is sufficient for staff investigation without copying
 * an authorization credential into logs.
 */
export const packageKeyActivationAttempts = sqliteTable("package_key_activation_attempts", {
  id: int("id").primaryKey({ autoIncrement: true }),
  keyId: integer("key_id"),
  userId: integer("user_id"),
  email: text("email").notNull(),
  outcome: text("outcome").notNull(), // success | blocked | invalid
  reason: text("reason").notNull(),
  notificationSent: integer("notification_sent", { mode: 'boolean' }).default(false).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
});

export type PackageKeyActivationAttempt = typeof packageKeyActivationAttempts.$inferSelect;
export type InsertPackageKeyActivationAttempt = typeof packageKeyActivationAttempts.$inferInsert;

/** Append-only audit of package-key duration/deadline configuration. */
export const packageKeyConfigurationHistory = sqliteTable("package_key_configuration_history", {
  id: int("id").primaryKey({ autoIncrement: true }),
  keyId: integer("key_id").notNull(),
  orderId: integer("order_id"),
  actorType: text("actor_type").notNull(),
  actorId: integer("actor_id").notNull(),
  previousEntitlementDays: integer("previous_entitlement_days"),
  newEntitlementDays: integer("new_entitlement_days"),
  previousExpiresAt: text("previous_expires_at"),
  newExpiresAt: text("new_expires_at"),
  previousConfigurationNotes: text("previous_configuration_notes"),
  newConfigurationNotes: text("new_configuration_notes"),
  reason: text("reason").notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  keyCreatedIndex: index("idx_package_key_configuration_history_key_created")
    .on(table.keyId, table.createdAt, table.id),
}));

export type PackageKeyConfigurationHistory = typeof packageKeyConfigurationHistory.$inferSelect;
export type InsertPackageKeyConfigurationHistory = typeof packageKeyConfigurationHistory.$inferInsert;

/**
 * Episode Progress table - tracks which episodes users have watched
 */
export const episodeProgress = sqliteTable("episodeProgress", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  episodeId: integer("episodeId").notNull(),
  courseId: integer("courseId").notNull(),
  watchedDuration: integer("watchedDuration").default(0).notNull(),
  isCompleted: integer("isCompleted", { mode: 'boolean' }).default(false).notNull(),
  lastWatchedAt: text("lastWatchedAt").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  userCourseWatchedIdx: index("idx_episode_progress_user_course_watched")
    .on(table.userId, table.courseId, table.lastWatchedAt),
  userEpisodeIdx: index("idx_episode_progress_user_episode")
    .on(table.userId, table.episodeId),
}));

export type EpisodeProgress = typeof episodeProgress.$inferSelect;
export type InsertEpisodeProgress = typeof episodeProgress.$inferInsert;

/**
 * LexAI Subscriptions table
 */
export const lexaiSubscriptions = sqliteTable("lexaiSubscriptions", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  isActive: integer("isActive", { mode: 'boolean' }).default(true).notNull(),
  isPaused: integer("isPaused", { mode: 'boolean' }).default(false).notNull(),
  isPendingActivation: integer("isPendingActivation", { mode: 'boolean' }).default(false).notNull(),
  pendingDurationDays: integer("pendingDurationDays"),
  studentActivatedAt: text("studentActivatedAt"),
  maxActivationDate: text("maxActivationDate"),
  activationReason: text("activationReason"),
  activationProcessedAt: text("activationProcessedAt"),
  courseWaivedByPolicy: integer("courseWaivedByPolicy", { mode: 'boolean' }).default(false).notNull(),
  brokerWaivedByPolicy: integer("brokerWaivedByPolicy", { mode: 'boolean' }).default(false).notNull(),
  startDate: text("startDate").default(sql`(datetime('now'))`).notNull(),
  endDate: text("endDate").notNull(),
  autoRenew: integer("autoRenew", { mode: 'boolean' }).default(true).notNull(),
  paymentStatus: text("paymentStatus", { length: 20 }).default("pending").notNull(),
  paymentAmount: integer("paymentAmount").notNull(),
  paymentCurrency: text("paymentCurrency", { length: 3 }).default("USD").notNull(),
  messagesUsed: integer("messagesUsed").default(0).notNull(),
  messagesLimit: integer("messagesLimit").default(100).notNull(),
  pausedAt: text("pausedAt"),
  pausedReason: text("pausedReason"),
  pausedRemainingDays: integer("pausedRemainingDays"),
  frozenUntil: text("frozenUntil"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
}, table => ({ customerIndex: index('idx_lexai_subscriptions_customer').on(table.userId, table.id) }));

export type LexaiSubscription = typeof lexaiSubscriptions.$inferSelect;
export type InsertLexaiSubscription = typeof lexaiSubscriptions.$inferInsert;

/**
 * LexAI Messages table
 */
export const lexaiMessages = sqliteTable("lexaiMessages", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  subscriptionId: integer("subscriptionId").notNull(),
  role: text("role", { length: 20 }).notNull(), // 'user' | 'assistant' | 'system'
  content: text("content").notNull(),
  imageUrl: text("imageUrl"),
  analysisType: text("analysisType", { length: 50 }),
  confidence: integer("confidence"),
  apiRequestId: text("apiRequestId", { length: 255 }),
  apiStatus: text("apiStatus", { length: 20 }).default("pending"), // 'pending' | 'success' | 'failed'
  analysisRequestKey: text('analysisRequestKey'),
  analysisResult: text('analysisResult'),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  userCreatedIdIdx: index("idx_lexai_messages_user_created_id").on(table.userId, table.createdAt, table.id),
  requestRoleIdx: uniqueIndex('idx_lexai_messages_request_role').on(table.userId,table.analysisRequestKey,table.role).where(sql`${table.analysisRequestKey} IS NOT NULL`),
}));

export type LexaiMessage = typeof lexaiMessages.$inferSelect;
export type InsertLexaiMessage = typeof lexaiMessages.$inferInsert;

export const lexaiAnalysisRequests = sqliteTable('lexai_analysis_requests', {
  userId: integer('user_id').notNull(), requestKey: text('request_key').notNull(), requestHash: text('request_hash').notNull(),
  sessionKey: text('session_key').notNull(), subscriptionId: integer('subscription_id').notNull(),
  flow: text('flow').notNull(), parentRequestKey: text('parent_request_key'), claimToken: text('claim_token').notNull(),
  state: text('state').notNull(), userMessageId: integer('user_message_id'), assistantMessageId: integer('assistant_message_id'),
  providerRequestId: text('provider_request_id'), errorCode: text('error_code'), policyVersion: text('policy_version').notNull(),
  createdAt: text('created_at').notNull(), completedAt: text('completed_at'),
}, table=>({pk:primaryKey({columns:[table.userId,table.requestKey]}),userCreatedIdx:index('idx_lexai_requests_user_created').on(table.userId,table.createdAt,table.requestKey)}));

/**
 * FlexAI Subscriptions table
 */
export const flexaiSubscriptions = sqliteTable("flexaiSubscriptions", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  registrationKeyId: integer("registrationKeyId"),
  status: text("status", { length: 20 }).default("active"),
  activatedAt: text("activatedAt").default(sql`(datetime('now'))`),
  expiresAt: text("expiresAt").notNull(),
  createdAt: text("createdAt").default(sql`(datetime('now'))`),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`),
});

export type FlexaiSubscription = typeof flexaiSubscriptions.$inferSelect;
export type InsertFlexaiSubscription = typeof flexaiSubscriptions.$inferInsert;

/**
 * FlexAI Messages table
 */
export const flexaiMessages = sqliteTable("flexaiMessages", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  subscriptionId: integer("subscriptionId"),
  role: text("role", { length: 20 }).notNull(),
  content: text("content").notNull(),
  imageUrl: text("imageUrl"),
  analysisResult: text("analysisResult"), // JSON as text
  analysisType: text("analysisType", { length: 50 }),
  timeframe: text("timeframe", { length: 10 }),
  createdAt: text("createdAt").default(sql`(datetime('now'))`),
});

export type FlexaiMessage = typeof flexaiMessages.$inferSelect;
export type InsertFlexaiMessage = typeof flexaiMessages.$inferInsert;

/**
 * Recommendation group subscriptions
 */
export const recommendationSubscriptions = sqliteTable("recommendationSubscriptions", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  registrationKeyId: integer("registrationKeyId"),
  isActive: integer("isActive", { mode: 'boolean' }).default(true).notNull(),
  isPaused: integer("isPaused", { mode: 'boolean' }).default(false).notNull(),
  isPendingActivation: integer("isPendingActivation", { mode: 'boolean' }).default(false).notNull(),
  pendingDurationDays: integer("pendingDurationDays"),
  studentActivatedAt: text("studentActivatedAt"),
  maxActivationDate: text("maxActivationDate"),
  activationReason: text("activationReason"),
  activationProcessedAt: text("activationProcessedAt"),
  courseWaivedByPolicy: integer("courseWaivedByPolicy", { mode: 'boolean' }).default(false).notNull(),
  brokerWaivedByPolicy: integer("brokerWaivedByPolicy", { mode: 'boolean' }).default(false).notNull(),
  startDate: text("startDate").default(sql`(datetime('now'))`).notNull(),
  endDate: text("endDate").notNull(),
  paymentStatus: text("paymentStatus", { length: 20 }).default("key").notNull(),
  paymentAmount: integer("paymentAmount").default(100).notNull(),
  paymentCurrency: text("paymentCurrency", { length: 3 }).default("USD").notNull(),
  pausedAt: text("pausedAt"),
  pausedReason: text("pausedReason"),
  pausedRemainingDays: integer("pausedRemainingDays"),
  frozenUntil: text("frozenUntil"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
});

export type RecommendationSubscription = typeof recommendationSubscriptions.$inferSelect;
export type InsertRecommendationSubscription = typeof recommendationSubscriptions.$inferInsert;

/**
 * Pending recommendation alert workflow
 */
export const recommendationAlerts = sqliteTable("recommendationAlerts", {
  id: int("id").primaryKey({ autoIncrement: true }),
  analystUserId: integer("analystUserId").notNull(),
  note: text("note"),
  notifiedAt: text("notifiedAt").notNull(),
  unlockAt: text("unlockAt").notNull(),
  expiresAt: text("expiresAt").notNull(),
  status: text("status", { length: 20 }).default("pending").notNull(),
  cancelledAt: text("cancelledAt"),
  deliveryDiagnosticsJson: text("deliveryDiagnosticsJson"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
});

export type RecommendationAlert = typeof recommendationAlerts.$inferSelect;
export type InsertRecommendationAlert = typeof recommendationAlerts.$inferInsert;

/**
 * Recommendation group messages
 */
export const recommendationMessages = sqliteTable("recommendationMessages", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  type: text("type", { length: 20 }).default("recommendation").notNull(), // historical 'alert' | 'recommendation' | 'update' | 'result'
  content: text("content").notNull(),
  symbol: text("symbol", { length: 30 }),
  side: text("side", { length: 10 }), // buy/sell
  entryPrice: text("entryPrice", { length: 50 }),
  stopLoss: text("stopLoss", { length: 50 }),
  takeProfit1: text("takeProfit1", { length: 50 }),
  takeProfit2: text("takeProfit2", { length: 50 }),
  takeProfit3: text("takeProfit3", { length: 50 }),
  riskPercent: text("riskPercent", { length: 20 }),
  resultOutcome: text("resultOutcome", { length: 20 }), // win | loss (manual override for reporting)
  resultPips: real("resultPips"),
  parentId: integer("parentId"),  // links result to original recommendation
  threadStatus: text("threadStatus", { length: 20 }), // root-only: 'open' | 'closed'
  closedAt: text("closedAt"),
  closedByUserId: integer("closedByUserId"),
  deliveryDiagnosticsJson: text("deliveryDiagnosticsJson"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  entryMode: text("entryMode").notNull().default("legacy"),
  cancelledAt: text("cancelledAt"),
  managementAction: text("managementAction"),
  managementRequestId: text("managementRequestId"),
}, (table) => ({
  managementRequestUnique: unique('ux_recommendation_management_request').on(table.managementRequestId),
}));

export type RecommendationMessage = typeof recommendationMessages.$inferSelect;
export type InsertRecommendationMessage = typeof recommendationMessages.$inferInsert;

export const recommendationResultCorrections = sqliteTable('recommendation_result_corrections', {
  id: int('id').primaryKey({autoIncrement:true}),
  messageId: integer('messageId').notNull().references(()=>recommendationMessages.id),
  actorUserId: integer('actorUserId').notNull(), reason:text('reason').notNull(),
  previousOutcome:text('previousOutcome'), previousPips:real('previousPips'),
  outcome:text('outcome').notNull(), pips:real('pips').notNull(), createdAt:text('createdAt').notNull(),
}, table=>({messageIdx:index('idx_recommendation_result_corrections_message').on(table.messageId,table.id)}));

/**
 * Recommendation notification delivery outbox.
 * One row per intended recipient per event (alert or message). Used to make
 * sends idempotent (UNIQUE eventKey,userId), to enable cron-based retries,
 * and to power per-recipient admin observability.
 */
export const recommendationDeliveries = sqliteTable("recommendation_deliveries", {
  id: int("id").primaryKey({ autoIncrement: true }),
  eventKey: text("eventKey").notNull(),
  eventKind: text("eventKind", { length: 20 }).notNull(),
  refId: integer("refId").notNull(),
  threadRootMessageId: integer("threadRootMessageId"),
  userId: integer("userId").notNull(),
  recipientEmail: text("recipientEmail").notNull(),
  language: text("language", { length: 5 }).default("ar").notNull(),
  status: text("status", { length: 20 }).notNull(),
  skipReason: text("skipReason", { length: 40 }),
  provider: text("provider", { length: 40 }),
  providerRequestId: text("providerRequestId"),
  providerBatchKey: text("providerBatchKey"),
  attemptedProviders: text("attemptedProviders"),
  errorCategory: text("errorCategory", { length: 20 }),
  errorMessage: text("errorMessage"),
  attempts: integer("attempts").default(0).notNull(),
  subject: text("subject"),
  bodyText: text("bodyText"),
  bodyHtml: text("bodyHtml"),
  metadataJson: text("metadataJson"),
  lastAttemptAt: text("lastAttemptAt"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  uniqueDeliveryByEventUser: unique("unique_rec_delivery_event_user").on(table.eventKey, table.userId),
  createdStatusIdx: index("idx_rec_deliveries_created_status").on(table.createdAt, table.status),
  statusKindCreatedIdx: index("idx_rec_deliveries_status_kind_created").on(
    table.status,
    table.eventKind,
    table.createdAt,
    table.id,
  ),
}));

export type RecommendationDelivery = typeof recommendationDeliveries.$inferSelect;
export type InsertRecommendationDelivery = typeof recommendationDeliveries.$inferInsert;

/**
 * Per-client controls for non-transactional notification categories.
 * This intentionally does not cover security, billing, or support messages.
 */
export const clientNotificationControls = sqliteTable("client_notification_controls", {
  userId: integer("user_id").notNull(),
  category: text("category", { length: 40 }).notNull(),
  isDisabled: integer("is_disabled", { mode: "boolean" }).default(false).notNull(),
  reason: text("reason"),
  updatedByType: text("updated_by_type", { length: 20 }).notNull(),
  updatedById: integer("updated_by_id").notNull(),
  disabledAt: text("disabled_at"),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  userCategoryUnique: unique("unique_client_notification_control").on(table.userId, table.category),
  categoryDisabledIdx: index("idx_client_notification_controls_category_disabled").on(
    table.category,
    table.isDisabled,
  ),
}));

export type ClientNotificationControl = typeof clientNotificationControls.$inferSelect;
export type InsertClientNotificationControl = typeof clientNotificationControls.$inferInsert;

/** Append-only audit trail for every admin-authorized client notification change. */
export const clientNotificationControlAudit = sqliteTable("client_notification_control_audit", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  category: text("category", { length: 40 }).notNull(),
  action: text("action", { length: 20 }).notNull(),
  reason: text("reason").notNull(),
  actorType: text("actor_type", { length: 20 }).notNull(),
  actorId: integer("actor_id").notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  userCategoryCreatedIdx: index("idx_client_notification_audit_user_category_created").on(
    table.userId,
    table.category,
    table.createdAt,
    table.id,
  ),
}));

export type ClientNotificationControlAudit = typeof clientNotificationControlAudit.$inferSelect;
export type InsertClientNotificationControlAudit = typeof clientNotificationControlAudit.$inferInsert;

/**
 * Generic persistent email outbox used for transactional activation notices
 * and large admin announcements that must not fan out inside one Worker request.
 */
export const emailOutbox = sqliteTable("email_outbox", {
  id: int("id").primaryKey({ autoIncrement: true }),
  dedupeKey: text("dedupeKey").notNull().unique(),
  batchId: text("batchId"),
  recipientUserId: integer("recipientUserId"),
  recipientEmail: text("recipientEmail").notNull(),
  eventType: text("eventType").notNull(),
  deliveryClass: text("deliveryClass", { enum: ["critical", "urgent", "bulk"] }).default("urgent").notNull(),
  templateId: text("templateId"),
  emailCategory: text("emailCategory"),
  subject: text("subject").notNull(),
  bodyText: text("bodyText").notNull(),
  bodyHtml: text("bodyHtml"),
  metadataJson: text("metadataJson"),
  status: text("status").default("pending").notNull(),
  attempts: integer("attempts").default(0).notNull(),
  nextAttemptAt: text("nextAttemptAt").notNull(),
  lockedAt: text("lockedAt"),
  provider: text("provider"),
  attemptedProviders: text("attemptedProviders"),
  errorCategory: text("errorCategory"),
  errorMessage: text("errorMessage"),
  sentAt: text("sentAt"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  statusNextAttemptIdx: index("idx_email_outbox_status_next_attempt").on(table.status, table.nextAttemptAt),
  statusClassDueIdx: index("idx_email_outbox_status_class_due").on(table.status, table.deliveryClass, table.nextAttemptAt, table.createdAt, table.id),
  createdStatusIdx: index("idx_email_outbox_created_status").on(table.createdAt, table.status),
  batchIdx: index("idx_email_outbox_batch").on(table.batchId),
}));

export type EmailOutbox = typeof emailOutbox.$inferSelect;
export type InsertEmailOutbox = typeof emailOutbox.$inferInsert;

export const emailOutboxCampaigns = sqliteTable("email_outbox_campaigns", {
  id: int("id").primaryKey({ autoIncrement: true }),
  batchId: text("batchId").notNull().unique(),
  recipientsJson: text("recipientsJson").notNull(),
  cursor: integer("cursor").default(0).notNull(),
  eventType: text("eventType").notNull(),
  deliveryClass: text("deliveryClass", { enum: ["critical", "urgent", "bulk"] }).default("bulk").notNull(),
  templateId: text("templateId"),
  emailCategory: text("emailCategory"),
  subject: text("subject").notNull(),
  bodyText: text("bodyText").notNull(),
  bodyHtml: text("bodyHtml"),
  metadataJson: text("metadataJson"),
  status: text("status").default("pending").notNull(),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  statusCreatedIdx: index("idx_email_outbox_campaign_status").on(table.status, table.createdAt),
  statusClassCreatedIdx: index("idx_email_outbox_campaign_status_class_created").on(table.status, table.deliveryClass, table.createdAt, table.id),
}));

export type EmailOutboxCampaign = typeof emailOutboxCampaigns.$inferSelect;
export type InsertEmailOutboxCampaign = typeof emailOutboxCampaigns.$inferInsert;

export const emailBulkDeliveryControl = sqliteTable("email_bulk_delivery_control", {
  id: integer("id").primaryKey(),
  mode: text("mode", { enum: ["automatic", "manual_paused"] }).default("automatic").notNull(),
  isPaused: integer("isPaused", { mode: "boolean" }).default(false).notNull(),
  reason: text("reason"),
  pausedAt: text("pausedAt"),
  healthySince: text("healthySince"),
  lastEvaluatedAt: text("lastEvaluatedAt"),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
  updatedByAdminId: integer("updatedByAdminId"),
});

export type EmailBulkDeliveryControl = typeof emailBulkDeliveryControl.$inferSelect;

export const emailBulkDeliveryControlEvents = sqliteTable("email_bulk_delivery_control_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  action: text("action", { enum: [
    "automatic_paused",
    "automatic_recovery_started",
    "automatic_recovery_cancelled",
    "automatic_resumed",
    "manual_paused",
    "manual_resumed",
  ] }).notNull(),
  reason: text("reason"),
  adminId: integer("adminId"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  createdIdx: index("idx_email_bulk_control_events_created").on(table.createdAt, table.id),
}));

export type EmailBulkDeliveryControlEvent = typeof emailBulkDeliveryControlEvents.$inferSelect;

/**
 * Recommendation message reactions
 */
export const recommendationReactions = sqliteTable("recommendationReactions", {
  id: int("id").primaryKey({ autoIncrement: true }),
  messageId: integer("messageId").notNull(),
  userId: integer("userId").notNull(),
  reaction: text("reaction", { length: 20 }).notNull(), // like | love | sad | fire | rocket
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  uniqueMessageReactionByUser: unique("unique_message_reaction_by_user").on(table.messageId, table.userId),
}));

export type RecommendationReaction = typeof recommendationReactions.$inferSelect;
export type InsertRecommendationReaction = typeof recommendationReactions.$inferInsert;

/**
 * Recommendation thread mutes
 * Allows a student to silence follow-up notifications for a specific recommendation thread.
 */
export const recommendationThreadMutes = sqliteTable("recommendationThreadMutes", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  threadRootMessageId: integer("threadRootMessageId").notNull(),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  uniqueThreadMuteByUser: unique("unique_thread_mute_by_user").on(table.userId, table.threadRootMessageId),
}));

export type RecommendationThreadMute = typeof recommendationThreadMutes.$inferSelect;
export type InsertRecommendationThreadMute = typeof recommendationThreadMutes.$inferInsert;

/**
 * Quizzes table
 */
export const quizzes = sqliteTable("quizzes", {
  id: int("id").primaryKey({ autoIncrement: true }),
  level: integer("level").notNull().unique(),
  title: text("title").notNull(),
  description: text("description"),
  passingScore: integer("passing_score").notNull().default(50),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
});

export type Quiz = typeof quizzes.$inferSelect;
export type InsertQuiz = typeof quizzes.$inferInsert;

/**
 * Quiz questions table
 */
export const quizQuestions = sqliteTable("quiz_questions", {
  id: int("id").primaryKey({ autoIncrement: true }),
  quizId: integer("quiz_id").notNull(),
  questionText: text("question_text").notNull(),
  orderNum: integer("order_num").notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
});

export type QuizQuestion = typeof quizQuestions.$inferSelect;
export type InsertQuizQuestion = typeof quizQuestions.$inferInsert;

/**
 * Quiz options table
 */
export const quizOptions = sqliteTable("quiz_options", {
  id: int("id").primaryKey({ autoIncrement: true }),
  questionId: integer("question_id").notNull(),
  optionId: text("option_id", { length: 1 }).notNull(),
  optionText: text("option_text").notNull(),
  isCorrect: integer("is_correct", { mode: 'boolean' }).notNull().default(false),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
});

export type QuizOption = typeof quizOptions.$inferSelect;
export type InsertQuizOption = typeof quizOptions.$inferInsert;

/**
 * Quiz attempts table
 */
export const quizAttempts = sqliteTable("quiz_attempts", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  quizId: integer("quiz_id").notNull(),
  score: integer("score").notNull(),
  totalQuestions: integer("total_questions").notNull(),
  percentage: text("percentage").notNull(), // Store as text instead of decimal
  passed: integer("passed", { mode: 'boolean' }).notNull(),
  startedAt: text("started_at").default(sql`(datetime('now'))`).notNull(),
  completedAt: text("completed_at").default(sql`(datetime('now'))`).notNull(),
  timeTakenSeconds: integer("time_taken_seconds"),
});

export type QuizAttempt = typeof quizAttempts.$inferSelect;
export type InsertQuizAttempt = typeof quizAttempts.$inferInsert;

/**
 * Quiz answers table
 */
export const quizAnswers = sqliteTable("quiz_answers", {
  id: int("id").primaryKey({ autoIncrement: true }),
  attemptId: integer("attempt_id").notNull(),
  questionId: integer("question_id").notNull(),
  selectedOptionId: text("selected_option_id", { length: 1 }).notNull(),
  isCorrect: integer("is_correct", { mode: 'boolean' }).notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
});

export type QuizAnswer = typeof quizAnswers.$inferSelect;
export type InsertQuizAnswer = typeof quizAnswers.$inferInsert;

/**
 * User quiz progress table
 */
export const userQuizProgress = sqliteTable("user_quiz_progress", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  quizId: integer("quiz_id").notNull(),
  isUnlocked: integer("is_unlocked", { mode: 'boolean' }).notNull().default(false),
  isCompleted: integer("is_completed", { mode: 'boolean' }).notNull().default(false),
  isBypassed: integer("is_bypassed", { mode: 'boolean' }).notNull().default(false),
  bypassedAt: text("bypassed_at"),
  bestScore: integer("best_score").default(0),
  bestPercentage: text("best_percentage").default("0"), // Store as text instead of decimal
  attemptsCount: integer("attempts_count").default(0),
  lastAttemptAt: text("last_attempt_at"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  uniqueUserQuiz: unique("unique_user_quiz").on(table.userId, table.quizId),
}));

export type UserQuizProgress = typeof userQuizProgress.$inferSelect;
export type InsertUserQuizProgress = typeof userQuizProgress.$inferInsert;

// ============================================================================
// User Roles – RBAC for admin-assigned roles
// ============================================================================

/**
 * Stores role assignments for users.
 * Roles: 'analyst' (handles recommendations), 'support' (handles support chats),
 *        'key_manager' (generates registration keys – a special support member)
 * Admin is NOT stored here; admin access is via the separate admins table.
 */
export const userRoles = sqliteTable("userRoles", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  role: text("role", { length: 30 }).notNull(), // 'analyst' | 'support' | 'key_manager'
  assignedAt: text("assignedAt").default(sql`(datetime('now'))`).notNull(),
  assignedBy: integer("assignedBy"), // admin id who assigned
}, (table) => ({
  uniqueUserRole: unique("unique_user_role").on(table.userId, table.role),
}));

export type UserRole = typeof userRoles.$inferSelect;
export type InsertUserRole = typeof userRoles.$inferInsert;

export const liveExpertSettings = sqliteTable('live_expert_settings', {
  id: integer('id').primaryKey(), expertUserId: integer('expert_user_id').references(() => users.id),
  graceDays: integer('grace_days').notNull().default(7),
  availabilityEn: text('availability_en').notNull().default('Leave your question here. Your expert will reply when available.'),
  availabilityAr: text('availability_ar').notNull().default('اترك سؤالك هنا، وسيرد خبيرك عند توفره.'),
});
export const liveExpertConversations = sqliteTable('live_expert_conversations', {
  id: integer('id').primaryKey({ autoIncrement: true }), userId: integer('user_id').notNull().references(() => users.id),
  entitlementId: integer('entitlement_id').notNull().references(() => livePackageEntitlements.id),
  cohortKey: text('cohort_key').notNull(), expertUserId: integer('expert_user_id').notNull().references(() => users.id),
  lastClientMessageId: integer('last_client_message_id').notNull().default(0),
  lastExpertMessageId: integer('last_expert_message_id').notNull().default(0),
  clientReadId: integer('client_read_id').notNull().default(0), expertReadId: integer('expert_read_id').notNull().default(0),
  lastMessageAt: text('last_message_at').notNull(),
}, table => ({ userCohort: unique().on(table.userId, table.cohortKey), inbox: index('idx_live_expert_inbox').on(table.expertUserId, table.lastMessageAt, table.id) }));
export const liveExpertMessages = sqliteTable('live_expert_messages', {
  id: integer('id').primaryKey({ autoIncrement: true }), conversationId: integer('conversation_id').notNull().references(() => liveExpertConversations.id),
  senderId: integer('sender_id').notNull(), senderRole: text('sender_role').notNull(), senderName: text('sender_name').notNull(),
  content: text('content').notNull(), clientNonce: text('client_nonce').notNull(), createdAt: text('created_at').notNull(),
  alertsEnqueued: integer('alerts_enqueued').notNull().default(1),
}, table => ({ nonce: unique().on(table.conversationId, table.clientNonce), thread: index('idx_live_expert_messages_thread').on(table.conversationId, table.id) }));
export const liveExpertAttachments = sqliteTable('live_expert_attachments', {
  id: text('id').primaryKey(), conversationId: integer('conversation_id').notNull().references(() => liveExpertConversations.id),
  uploaderId: integer('uploader_id').notNull(), messageId: integer('message_id').unique().references(() => liveExpertMessages.id),
  objectKey: text('object_key').notNull().unique(), fileName: text('file_name').notNull(),
  contentType: text('content_type').notNull(), sizeBytes: integer('size_bytes').notNull(), createdAt: text('created_at').notNull(),
}, table => ({
  thread: index('idx_live_expert_attachments_thread').on(table.conversationId, table.messageId),
  pending: index('idx_live_expert_attachments_pending').on(table.createdAt, table.id).where(sql`${table.messageId} IS NULL`),
}));

// ============================================================================
// Support Chat – private 1-on-1 client↔support conversations
// ============================================================================

/**
 * Each client has at most one open conversation at a time.
 */
export const supportConversations = sqliteTable("supportConversations", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  status: text("status", { length: 20 }).default("open").notNull(), // 'open' | 'closed'
  needsHuman: integer("needsHuman", { mode: 'boolean' }).default(false).notNull(), // student escalated to human
  needsHumanAt: text("needsHumanAt"), // ISO timestamp when human ownership was set
  aiResumeAt: text("aiResumeAt"), // optional staff-reviewed UTC return deadline
  aiHoldReason: text("aiHoldReason"),
  aiStateVersion: integer("aiStateVersion").default(0).notNull(),
  aiChangedByType: text("aiChangedByType"),
  aiChangedById: integer("aiChangedById"),
  aiChangedAt: text("aiChangedAt"),
  assignedTo: integer("assignedTo"), // support user id handling this conversation
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
  closedAt: text("closedAt"),
}, (table) => ({
  updatedAtIdIdx: index("idx_support_conversations_updated_id").on(table.updatedAt, table.id),
  statusUpdatedAtIdIdx: index("idx_support_conversations_status_updated_id").on(table.status, table.updatedAt, table.id),
}));

export type SupportConversation = typeof supportConversations.$inferSelect;
export type InsertSupportConversation = typeof supportConversations.$inferInsert;

export const studentSupportWelcomes = sqliteTable('student_support_welcomes', {
  userId: integer('user_id').primaryKey(),
  conversationId: integer('conversation_id'),
  deliveredAt: text('delivered_at'),
  createdAt: text('created_at').notNull().default(sql`(datetime('now'))`),
});

/**
 * Messages in a support conversation.
 */
export const supportMessages = sqliteTable("supportMessages", {
  id: int("id").primaryKey({ autoIncrement: true }),
  conversationId: integer("conversationId").notNull(),
  senderId: integer("senderId").notNull(),
  senderType: text("senderType", { length: 20 }).notNull(), // 'client' | 'support' | 'admin' | 'bot'
  senderDisplayName: text("senderDisplayName", { length: 80 }),
  content: text("content").notNull(),
  isRead: integer("isRead", { mode: 'boolean' }).default(false).notNull(),
  replyToMessageId: integer("replyToMessageId"),
  attachmentUrl: text("attachment_url"),
  attachmentName: text("attachment_name"),
  attachmentSize: integer("attachment_size"),
  attachmentType: text("attachmentType"), // 'file' | 'voice' | 'video' | null
  attachmentDuration: integer("attachmentDuration"), // voice/video duration in seconds
  editedAt: text("editedAt"),   // ISO timestamp if message was edited, null otherwise
  deletedAt: text("deletedAt"), // ISO timestamp if message was soft-deleted, null otherwise
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  conversationCreatedIdIdx: index("idx_support_messages_conversation_created_id").on(table.conversationId, table.createdAt, table.id),
  unreadClientIdx: index("idx_support_messages_unread_client")
    .on(table.conversationId, table.senderType, table.isRead)
    .where(sql`${table.senderType} = 'client' AND ${table.isRead} = 0`),
  conversationEditedIdx: index("idx_support_messages_conversation_edited")
    .on(table.conversationId, table.editedAt)
    .where(sql`${table.editedAt} IS NOT NULL`),
  conversationDeletedIdx: index("idx_support_messages_conversation_deleted")
    .on(table.conversationId, table.deletedAt)
    .where(sql`${table.deletedAt} IS NOT NULL`),
  unreadNonClientIdx: index("idx_support_messages_unread_non_client")
    .on(table.conversationId, table.isRead)
    .where(sql`${table.senderType} <> 'client' AND ${table.isRead} = 0`),
}));

export type SupportMessage = typeof supportMessages.$inferSelect;
export type InsertSupportMessage = typeof supportMessages.$inferInsert;

export const supportMessageDeletionAudit = sqliteTable("support_message_deletion_audit", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  messageId: integer("message_id").notNull().unique(),
  conversationId: integer("conversation_id").notNull(),
  originalSenderId: integer("original_sender_id").notNull(),
  originalSenderType: text("original_sender_type").notNull(),
  deletedByUserId: integer("deleted_by_user_id").notNull(),
  deletedByAdminId: integer("deleted_by_admin_id"),
  actorType: text("actor_type").notNull(),
  reasonCategory: text("reason_category").notNull(),
  reasonDetails: text("reason_details"),
  hadAttachment: integer("had_attachment", { mode: "boolean" }).default(false).notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  conversationCreatedIdx: index("idx_support_deletion_audit_conversation_created")
    .on(table.conversationId, table.createdAt),
}));

export type SupportMessageDeletionAudit = typeof supportMessageDeletionAudit.$inferSelect;

/**
 * Structured support-AI decisions kept separately from message content so
 * escalation behavior can be audited without copying private conversations.
 */
export const supportAiDecisions = sqliteTable("support_ai_decisions", {
  id: int("id").primaryKey({ autoIncrement: true }),
  conversationId: integer("conversation_id").notNull(),
  userId: integer("user_id"),
  triggerMessageId: integer("trigger_message_id"),
  botMessageId: integer("bot_message_id"),
  actionType: text("action_type", { length: 40 }).notNull(),
  decisionSource: text("decision_source", { length: 20 }).notNull(),
  providerRequestId: text("provider_request_id"),
  model: text("model"),
  intent: text("intent", { length: 40 }).notNull(),
  confidence: real("confidence").notNull(),
  needsHuman: integer("needs_human", { mode: "boolean" }).notNull(),
  escalationReason: text("escalation_reason", { length: 40 }).notNull(),
  validationOutcome: text("validation_outcome", { length: 20 }).notNull(),
  validationIssue: text("validation_issue"),
  latencyMs: integer("latency_ms"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  conversationCreatedIdx: index("idx_support_ai_decisions_conversation_created")
    .on(table.conversationId, table.createdAt, table.id),
  validationCreatedIdx: index("idx_support_ai_decisions_validation_created")
    .on(table.validationOutcome, table.createdAt, table.id),
}));

export type SupportAiDecision = typeof supportAiDecisions.$inferSelect;
export type InsertSupportAiDecision = typeof supportAiDecisions.$inferInsert;

/** Immutable history for support conversation ownership changes. */
export const supportAssignmentHistory = sqliteTable("support_assignment_history", {
  id: int("id").primaryKey({ autoIncrement: true }),
  conversationId: integer("conversation_id").notNull(),
  previousAssignedTo: integer("previous_assigned_to"),
  newAssignedTo: integer("new_assigned_to"),
  actorType: text("actor_type").notNull(), // admin | support
  actorId: integer("actor_id").notNull(),
  reason: text("reason"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  conversationCreatedIdx: index("idx_support_assignment_history_conversation_created")
    .on(table.conversationId, table.createdAt, table.id),
}));

export type SupportAssignmentHistory = typeof supportAssignmentHistory.$inferSelect;
export type InsertSupportAssignmentHistory = typeof supportAssignmentHistory.$inferInsert;

/**
 * Bug reports submitted by clients for manual review and point rewards.
 */
export const bugReports = sqliteTable("bug_reports", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  description: text("description"),
  imageUrl: text("imageUrl"),
  status: text("status", { length: 20 }).default("pending").notNull(), // pending | rewarded | rejected
  riskLevel: text("riskLevel", { length: 20 }), // low | medium | high | critical
  awardedPoints: integer("awardedPoints").default(0).notNull(),
  adminNote: text("adminNote"),
  reviewedAt: text("reviewedAt"),
  reviewedByType: text("reviewedByType", { length: 20 }), // admin | staff
  reviewedById: integer("reviewedById"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
});

export type BugReport = typeof bugReports.$inferSelect;
export type InsertBugReport = typeof bugReports.$inferInsert;

// ============================================================================
// Packages – subscription bundles (Basic / Comprehensive)
// ============================================================================

export const packages = sqliteTable("packages", {
  id: int("id").primaryKey({ autoIncrement: true }),
  slug: text("slug", { length: 50 }).notNull().unique(),
  nameEn: text("nameEn", { length: 255 }).notNull(),
  nameAr: text("nameAr", { length: 255 }).notNull(),
  descriptionEn: text("descriptionEn"),
  descriptionAr: text("descriptionAr"),
  price: integer("price").notNull().default(0), // in cents (e.g. 20000 = $200)
  currency: text("currency", { length: 3 }).default("USD").notNull(),
  renewalPrice: integer("renewalPrice").default(0), // optional monthly renewal in cents
  renewalPeriodDays: integer("renewalPeriodDays").default(0),
  renewalDescription: text("renewalDescription"),
  includesLexai: integer("includesLexai", { mode: 'boolean' }).default(false).notNull(),
  includesRecommendations: integer("includesRecommendations", { mode: 'boolean' }).default(false).notNull(),
  includesSupport: integer("includesSupport", { mode: 'boolean' }).default(false).notNull(),
  includesPdf: integer("includesPdf", { mode: 'boolean' }).default(false).notNull(),
  durationDays: integer("durationDays").default(0),
  isLifetime: integer("isLifetime", { mode: 'boolean' }).default(true).notNull(),
  isPublished: integer("isPublished", { mode: 'boolean' }).default(false).notNull(),
  displayOrder: integer("displayOrder").default(0).notNull(),
  packageType: text("packageType", { length: 20 }).default("standard").notNull(),
  thumbnailUrl: text("thumbnailUrl"),
  upgradePrice: integer("upgradePrice").default(0), // in cents — price to upgrade from a lower-tier package to this one
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
});

export type Package = typeof packages.$inferSelect;
export type InsertPackage = typeof packages.$inferInsert;

export const studentDocuments = sqliteTable("studentDocuments", {
  id: int("id").primaryKey({ autoIncrement: true }),
  titleEn: text("titleEn", { length: 255 }).notNull(),
  titleAr: text("titleAr", { length: 255 }).notNull(),
  descriptionEn: text("descriptionEn"),
  descriptionAr: text("descriptionAr"),
  objectKey: text("objectKey").notNull().unique(),
  originalFileName: text("originalFileName", { length: 255 }).notNull(),
  mimeType: text("mimeType", { length: 120 }).notNull().default("application/pdf"),
  fileSizeBytes: integer("fileSizeBytes"),
  sortOrder: integer("sortOrder").default(0).notNull(),
  isPublished: integer("isPublished", { mode: 'boolean' }).default(true).notNull(),
  isBulkArchive: integer("isBulkArchive", { mode: 'boolean' }).default(false).notNull(),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
});

export type StudentDocument = typeof studentDocuments.$inferSelect;
export type InsertStudentDocument = typeof studentDocuments.$inferInsert;

export const packageCourses = sqliteTable("packageCourses", {
  id: int("id").primaryKey({ autoIncrement: true }),
  packageId: integer("packageId").notNull(),
  courseId: integer("courseId").notNull(),
  displayOrder: integer("displayOrder").default(0).notNull(),
}, (table) => ({
  uniquePackageCourse: unique("unique_package_course").on(table.packageId, table.courseId),
}));

export type PackageCourse = typeof packageCourses.$inferSelect;
export type InsertPackageCourse = typeof packageCourses.$inferInsert;

export const livePackageEntitlements = sqliteTable("live_package_entitlements", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  packageId: integer("packageId").notNull(),
  registrationKeyId: integer("registrationKeyId"),
  orderId: integer("orderId"),
  cohortKey: text("cohortKey").notNull(),
  accessSource: text("accessSource").default("purchase").notNull(),
  grantReason: text("grantReason"),
  grantedByAdminId: integer("grantedByAdminId"),
  sessionStartsAt: text("sessionStartsAt").notNull(),
  sessionEndsAt: text("sessionEndsAt").notNull(),
  recordingPolicy: text("recordingPolicy").default("permanent").notNull(),
  recordingAccessEndsAt: text("recordingAccessEndsAt"),
  isActive: integer("isActive", { mode: "boolean" }).default(true).notNull(),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  uniqueUserCohort: unique("uq_live_package_entitlements_user_cohort").on(table.userId, table.cohortKey),
  uniqueRegistrationKey: unique("uq_live_package_entitlements_registration_key").on(table.registrationKeyId),
  orderGuardIndex: index('idx_live_entitlements_order_guard').on(table.orderId).where(sql`${table.orderId} IS NOT NULL`),
}));

export const livePackageSessions = sqliteTable("live_package_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  packageId: integer("packageId").notNull(),
  cohortKey: text("cohortKey").notNull(),
  sessionType: text("session_type").default("educational").notNull(),
  titleEn: text("titleEn").notNull(),
  titleAr: text("titleAr").notNull(),
  descriptionEn: text("descriptionEn"),
  descriptionAr: text("descriptionAr"),
  startsAt: text("startsAt").notNull(),
  endsAt: text("endsAt").notNull(),
  zoomJoinUrl: text("zoomJoinUrl").notNull(),
  status: text("status").default("scheduled").notNull(),
  recurrenceKey: text("recurrence_key"),
  cancelledAt: text("cancelled_at"),
  createdByAdminId: integer("createdByAdminId").notNull(),
  updatedByAdminId: integer("updatedByAdminId").notNull(),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  cohortStartsIdx: index("idx_live_sessions_package_cohort_starts").on(table.packageId, table.cohortKey, table.startsAt),
  statusStartsIdx: index("idx_live_sessions_status_starts").on(table.status, table.startsAt),
}));

export const livePackageRecordings = sqliteTable("live_package_recordings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  packageId: integer("packageId").notNull(),
  cohortKey: text("cohortKey").notNull(),
  sessionId: integer("sessionId"),
  titleEn: text("titleEn").notNull(),
  titleAr: text("titleAr").notNull(),
  descriptionEn: text("descriptionEn"),
  descriptionAr: text("descriptionAr"),
  objectKey: text("objectKey").notNull().unique(),
  originalFileName: text("originalFileName").notNull(),
  mimeType: text("mimeType").default("video/mp4").notNull(),
  fileSizeBytes: integer("fileSizeBytes"),
  sortOrder: integer("sortOrder").default(0).notNull(),
  isPublished: integer("isPublished", { mode: "boolean" }).default(false).notNull(),
  uploadStatus: text("upload_status").default("completed").notNull(),
  replacedByRecordingId: integer("replaced_by_recording_id"),
  createdByAdminId: integer("createdByAdminId").notNull(),
  updatedByAdminId: integer("updatedByAdminId").notNull(),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  cohortPublishIdx: index("idx_live_recordings_package_cohort_publish").on(table.packageId, table.cohortKey, table.isPublished, table.sortOrder),
  sessionIdx: index("idx_live_recordings_session").on(table.sessionId),
}));

export const livePackageSessionAudit = sqliteTable("live_package_session_audit", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sessionId: integer("session_id").notNull(),
  packageId: integer("package_id").notNull(),
  cohortKey: text("cohort_key").notNull(),
  actorAdminId: integer("actor_admin_id").notNull(),
  action: text("action").notNull(),
  beforeJson: text("before_json"),
  afterJson: text("after_json"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  sessionCreatedIdx: index("idx_live_session_audit_session_created").on(table.sessionId, table.createdAt),
}));

export const livePackageNotificationJobs = sqliteTable("live_package_notification_jobs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sessionId: integer("session_id").notNull(),
  packageId: integer("package_id").notNull(),
  cohortKey: text("cohort_key").notNull(),
  batchId: text("batch_id").notNull().unique(),
  subject: text("subject").notNull(),
  bodyText: text("body_text").notNull(),
  bodyHtml: text("body_html"),
  scheduledFor: text("scheduled_for").notNull(),
  status: text("status").default("queued").notNull(),
  recipientCount: integer("recipient_count").default(0).notNull(),
  materializedCount: integer("materialized_count").default(0).notNull(),
  errorMessage: text("error_message"),
  createdByAdminId: integer("created_by_admin_id").notNull(),
  cancelledByAdminId: integer("cancelled_by_admin_id"),
  cancelledAt: text("cancelled_at"),
  dispatchedAt: text("dispatched_at"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  statusScheduledIdx: index("idx_live_notification_jobs_status_scheduled").on(table.status, table.scheduledFor),
  sessionIdx: index("idx_live_notification_jobs_session").on(table.sessionId),
}));

export const livePackageRecordingUploads = sqliteTable("live_package_recording_uploads", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  uploadToken: text("upload_token").notNull().unique(),
  packageId: integer("package_id").notNull(),
  cohortKey: text("cohort_key").notNull(),
  sessionId: integer("session_id"),
  recordingId: integer("recording_id"),
  r2UploadId: text("r2_upload_id"),
  completedPartsJson: text("completed_parts_json"),
  objectKey: text("object_key").notNull(),
  originalFileName: text("original_file_name").notNull(),
  mimeType: text("mime_type").notNull(),
  expectedSizeBytes: integer("expected_size_bytes").notNull(),
  partSizeBytes: integer("part_size_bytes"),
  expectedPartCount: integer("expected_part_count"),
  completedPartCount: integer("completed_part_count").default(0).notNull(),
  uploadedSizeBytes: integer("uploaded_size_bytes").default(0).notNull(),
  status: text("status").default("initiated").notNull(),
  expiresAt: text("expires_at").notNull(),
  createdByAdminId: integer("created_by_admin_id").notNull(),
  completedAt: text("completed_at"),
  abortedAt: text("aborted_at"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  statusExpiresIdx: index("idx_live_recording_uploads_status_expires").on(table.status, table.expiresAt),
  tokenIdx: index("idx_live_recording_uploads_token").on(table.uploadToken),
}));

// ============================================================================
// Orders – shopping cart checkout
// ============================================================================

export const orders = sqliteTable("orders", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  status: text("status", { length: 20 }).default("pending").notNull(), // 'pending' | 'paid' | 'failed' | 'refunded'
  subtotal: integer("subtotal").default(0).notNull(), // in cents
  discountAmount: integer("discountAmount").default(0).notNull(),
  vatRate: integer("vatRate").default(16).notNull(), // 16 = 16%
  vatAmount: integer("vatAmount").default(0).notNull(),
  totalAmount: integer("totalAmount").default(0).notNull(),
  currency: text("currency", { length: 3 }).default("USD").notNull(),
  paymentMethod: text("paymentMethod", { length: 30 }), // 'paypal' | 'bank_transfer' | 'visa'
  paymentReference: text("paymentReference"), // external payment ID
  paymentProofUrl: text("paymentProofUrl"), // receipt upload for bank transfers
  isGift: integer("isGift", { mode: 'boolean' }).default(false).notNull(),
  giftEmail: text("giftEmail", { length: 320 }),
  giftMessage: text("giftMessage"),
  notes: text("notes"),
  isUpgrade: integer("isUpgrade", { mode: 'boolean' }).default(false).notNull(),
  upgradeFromPackageId: integer("upgradeFromPackageId"),
  transactionPurpose: text("transactionPurpose"), // explicit for all new orders; null only for unreconciled history
  termsAcceptedAt: text("termsAcceptedAt"),
  termsAcceptedVersion: text("termsAcceptedVersion"),
  termsAcceptedIpAddress: text("termsAcceptedIpAddress"),
  termsAcceptedUserAgent: text("termsAcceptedUserAgent"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
  completedAt: text("completedAt"),
}, (table) => ({
  financialReconciliationStatusIndex: index("idx_orders_financial_reconciliation_status_id")
    .on(table.status, table.id)
    .where(sql`${table.status} IN ('paid', 'completed')`),
  reviewPurchaserStatusIndex: index("idx_orders_user_status_id").on(table.userId, table.status, table.id),
  reviewStatusIndex: index("idx_orders_status_id").on(table.status, table.id),
}));

export type Order = typeof orders.$inferSelect;
export type InsertOrder = typeof orders.$inferInsert;

export const checkoutIntents = sqliteTable('checkout_intents', {
  userId: integer('user_id').notNull(),
  intentKey: text('intent_key').notNull(),
  requestHash: text('request_hash').notNull(),
  flow: text('flow').notNull(),
  orderId: integer('order_id').references(() => orders.id),
  createdAt: text('created_at').notNull(),
}, table => ({
  identityKey: primaryKey({ columns: [table.userId, table.intentKey] }),
  orderLookup: index('idx_checkout_intents_order').on(table.orderId).where(sql`${table.orderId} IS NOT NULL`),
}));

export const orderPricingSnapshots = sqliteTable('order_pricing_snapshots', {
  orderId: integer('order_id').primaryKey().references(() => orders.id),
  formatVersion: integer('format_version').notNull(),
  grossSubtotalMinor: integer('gross_subtotal_minor').notNull(),
  grossDiscountMinor: integer('gross_discount_minor').notNull(),
  createdAt: text('created_at').notNull(),
});

export const orderKeyDeliveryJobs = sqliteTable('order_key_delivery_jobs', {
  orderId: integer('order_id').primaryKey().references(() => orders.id),
  status: text('status').notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: text('next_attempt_at').notNull(),
  lockedAt: text('locked_at'),
  claimToken: text('claim_token'),
  lastErrorCode: text('last_error_code'),
  supportStatus: text('support_status').notNull().default('pending'),
  supportRecipientUserId: integer('support_recipient_user_id'),
  supportConversationId: integer('support_conversation_id'),
  supportMessageId: integer('support_message_id'),
  supportDeliveredAt: text('support_delivered_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, table => ({ dueIndex: index('idx_order_key_delivery_jobs_due').on(table.status, table.nextAttemptAt, table.orderId) }));

/**
 * Immutable cash-confirmation evidence. This is the financial paidAt
 * equivalent for legacy-safe orders: one confirmed payment per order, without
 * rewriting the order's operational status or completedAt timestamp.
 */
export const orderPaymentConfirmations = sqliteTable("order_payment_confirmations", {
  id: int("id").primaryKey({ autoIncrement: true }),
  orderId: integer("order_id").notNull().unique(),
  paidAt: text("paid_at").notNull(),
  paymentMethod: text("payment_method"),
  paymentReference: text("payment_reference"),
  rationale: text("rationale").notNull(),
  evidenceMetadata: text("evidence_metadata"),
  confirmedByType: text("confirmed_by_type").notNull(), // admin | staff | gateway
  confirmedById: integer("confirmed_by_id"),
  sourceType: text("source_type").notNull(),
  sourceReference: text("source_reference"),
  transactionPurpose: text("transaction_purpose"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  reconciliationCountIndex: index("idx_order_payment_confirmations_reconciliation_count").on(table.id),
}));

export type OrderPaymentConfirmation = typeof orderPaymentConfirmations.$inferSelect;
export type InsertOrderPaymentConfirmation = typeof orderPaymentConfirmations.$inferInsert;

export const orderSettlements=sqliteTable('order_settlements',{
 orderId:integer('order_id').primaryKey(),userId:integer('user_id').notNull(),recipientEmail:text('recipient_email').notNull(),
 kind:text('kind').notNull(),quotedIlsMinor:integer('quoted_ils_minor').notNull(),receivedIlsMinor:integer('received_ils_minor').notNull(),
 waivedIlsMinor:integer('waived_ils_minor').notNull(),reason:text('reason').notNull(),actorType:text('actor_type').notNull(),actorId:integer('actor_id').notNull(),
 approvedAt:text('approved_at').notNull(),sourceUpdatedAt:text('source_updated_at').notNull(),decisionHash:text('decision_hash').notNull(),reversalLedgerId:integer('reversal_ledger_id'),
});

/**
 * Account-level, versioned legal acceptance evidence. This closes the gap
 * where a client can receive an entitlement outside the checkout flow.
 */
export const userTermsAcceptances = sqliteTable("user_terms_acceptances", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  termsVersion: text("terms_version").notNull(),
  acceptedAt: text("accepted_at").default(sql`(datetime('now'))`).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  source: text("source").notNull(), // order_checkout | login_gate
  orderId: integer("order_id"),
}, (table) => ({
  uniqueUserTermsVersion: unique("uq_user_terms_acceptance_version").on(table.userId, table.termsVersion),
  userAcceptedAtIndex: index("idx_user_terms_acceptances_user_accepted").on(table.userId, table.acceptedAt),
}));

export type UserTermsAcceptance = typeof userTermsAcceptances.$inferSelect;
export type InsertUserTermsAcceptance = typeof userTermsAcceptances.$inferInsert;

/** Immutable archives and future acceptance fingerprints; historical rows are not backfilled. */
export const legalDocumentVersions = sqliteTable('legal_document_versions', {
  version: text('version').primaryKey(),
  termsPath: text('terms_path').notNull(),
  refundPath: text('refund_path').notNull(),
  termsSha256: text('terms_sha256').notNull(),
  refundSha256: text('refund_sha256').notNull(),
  archivedOn: text('archived_on').notNull(),
  createdAt: text('created_at').default(sql`(datetime('now'))`).notNull(),
});
export const legalAcceptanceDocuments = sqliteTable('legal_acceptance_documents', {
  sourceKind: text('source_kind').notNull(),
  sourceId: integer('source_id').notNull(),
  userId: integer('user_id').notNull(),
  version: text('version').notNull().references(() => legalDocumentVersions.version),
  termsPath: text('terms_path').notNull(),
  refundPath: text('refund_path').notNull(),
  termsSha256: text('terms_sha256').notNull(),
  refundSha256: text('refund_sha256').notNull(),
  acceptedAt: text('accepted_at').notNull(),
  recordedAt: text('recorded_at').default(sql`(datetime('now'))`).notNull(),
}, table => ({
  sourceKey: primaryKey({columns:[table.sourceKind,table.sourceId]}),
  userIndex: index('idx_legal_acceptance_documents_user').on(table.userId,table.sourceKind,table.sourceId),
}));

/** Immutable audit trail for every privileged order status transition. */
export const orderStatusHistory = sqliteTable("order_status_history", {
  id: int("id").primaryKey({ autoIncrement: true }),
  orderId: integer("order_id").notNull(),
  userId: integer("user_id").notNull(),
  previousStatus: text("previous_status").notNull(),
  newStatus: text("new_status").notNull(),
  actorType: text("actor_type").notNull(), // admin | staff | system
  actorId: integer("actor_id").notNull(),
  reason: text("reason"),
  ipAddress: text("ip_address"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, table => ({ orderHistoryIndex: index('idx_order_status_history_order_id').on(table.orderId, table.id) }));

export type OrderStatusHistory = typeof orderStatusHistory.$inferSelect;
export type InsertOrderStatusHistory = typeof orderStatusHistory.$inferInsert;

/** Append-only access decisions made by an admin or support operator. */
export const accountAccessAuditLogs = sqliteTable("account_access_audit_logs", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  action: text("action").notNull(), // blocked | restored
  reason: text("reason").notNull(),
  actorType: text("actor_type").notNull(), // admin | support
  actorId: integer("actor_id").notNull(),
  servicesDeactivated: integer("services_deactivated", { mode: "boolean" }).default(false).notNull(),
  refundId: integer("refund_id"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  userCreatedIndex: index("idx_account_access_audit_user_created").on(table.userId, table.createdAt),
}));

export type AccountAccessAuditLog = typeof accountAccessAuditLogs.$inferSelect;
export type InsertAccountAccessAuditLog = typeof accountAccessAuditLogs.$inferInsert;

/** Financial refunds are preserved separately from the original ILS sale. */
export const accountRefunds = sqliteTable("account_refunds", {
  id: int("id").primaryKey({ autoIncrement: true }),
  requestId: text("request_id").notNull().unique(),
  userId: integer("user_id").notNull(),
  orderId: integer("order_id"),
  registrationKeyId: integer("registration_key_id").notNull(),
  amountIlsAgorot: integer("amount_ils_agorot").notNull(),
  grossAmountIlsAgorot: integer("gross_amount_ils_agorot").notNull(),
  reason: text("reason").notNull(),
  refundMethod: text("refund_method").notNull(), // bank_transfer | cash | other
  refundReference: text("refund_reference"),
  refundedAt: text("refunded_at").notNull(),
  recordedByType: text("recorded_by_type").notNull(), // admin | support
  recordedById: integer("recorded_by_id").notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  userRefundedIndex: index("idx_account_refunds_user_refunded").on(table.userId, table.refundedAt),
  keyRefundedIndex: index("idx_account_refunds_key_refunded").on(table.registrationKeyId, table.refundedAt),
  orderRefundedIndex: index("idx_account_refunds_order_refunded").on(table.orderId, table.refundedAt),
}));

export type AccountRefund = typeof accountRefunds.$inferSelect;
export type InsertAccountRefund = typeof accountRefunds.$inferInsert;

// ============================================================================
// Financial management – append-only management reporting foundation
// ============================================================================

export const financialLedgerEntries = sqliteTable("financial_ledger_entries", {
  id: int("id").primaryKey({ autoIncrement: true }),
  entryType: text("entry_type").notNull(), // payment | refund | expense | opening_balance | adjustment | reversal
  status: text("status").default("draft").notNull(), // draft | pending_approval | approved | reversed
  effectiveAt: text("effective_at").notNull(),
  reportingMonth: text("reporting_month").notNull(),
  amountMinor: integer("amount_minor").notNull(),
  currency: text("currency", { length: 3 }).notNull(),
  baseAmountIlsMinor: integer("base_amount_ils_minor").notNull(),
  exchangeRate: real("exchange_rate"),
  exchangeRateSource: text("exchange_rate_source"),
  orderId: integer("order_id"),
  orderItemId: integer("order_item_id"),
  registrationKeyId: integer("registration_key_id"),
  refundId: integer("refund_id"),
  expenseId: integer("expense_id"),
  sourceType: text("source_type").notNull(),
  sourceReference: text("source_reference"),
  paymentMethod: text("payment_method"),
  paymentReference: text("payment_reference"),
  description: text("description"),
  internalNotes: text("internal_notes"),
  reason: text("reason"),
  evidenceMetadata: text("evidence_metadata"),
  createdByType: text("created_by_type").notNull(),
  createdById: integer("created_by_id"),
  submittedByType: text("submitted_by_type"),
  submittedById: integer("submitted_by_id"),
  approvedByType: text("approved_by_type"),
  approvedById: integer("approved_by_id"),
  approvedAt: text("approved_at"),
  reversalOfEntryId: integer("reversal_of_entry_id"),
  auditMetadata: text("audit_metadata"),
  transactionPurpose: text("transaction_purpose"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  approvedPeriodIndex: index("idx_financial_ledger_approved_period")
    .on(table.status, table.reportingMonth, table.effectiveAt, table.id),
  approvedEffectiveTypeIndex: index("idx_financial_ledger_approved_effective_type")
    .on(table.effectiveAt, table.entryType, table.id)
    .where(sql`${table.status} = 'approved'`),
  sourceLinkIndex: index("idx_financial_ledger_source_link")
    .on(table.sourceType, table.sourceReference, table.id),
  orderGuardIndex: index('idx_financial_ledger_order_guard').on(table.orderId).where(sql`${table.orderId} IS NOT NULL`),
  correctionPageIndex: index('idx_financial_controls_entry_page').on(table.effectiveAt, table.id).where(sql`${table.status} = 'approved' AND ${table.entryType} <> 'reversal'`),
}));

export type FinancialLedgerEntry = typeof financialLedgerEntries.$inferSelect;
export type InsertFinancialLedgerEntry = typeof financialLedgerEntries.$inferInsert;

export const financialExpenses = sqliteTable("financial_expenses", {
  id: int("id").primaryKey({ autoIncrement: true }),
  status: text("status").default("draft").notNull(),
  paidAt: text("paid_at").notNull(),
  category: text("category").notNull(),
  supplierOrPayee: text("supplier_or_payee"),
  amountMinor: integer("amount_minor").notNull(),
  currency: text("currency", { length: 3 }).notNull(),
  baseAmountIlsMinor: integer("base_amount_ils_minor").notNull(),
  exchangeRate: real("exchange_rate"),
  exchangeRateSource: text("exchange_rate_source"),
  vatRate: integer("vat_rate"),
  vatAmountMinor: integer("vat_amount_minor"),
  vatIncluded: integer("vat_included", { mode: "boolean" }),
  paymentMethod: text("payment_method"),
  paymentReference: text("payment_reference"),
  description: text("description"),
  internalNotes: text("internal_notes"),
  receiptMetadata: text("receipt_metadata"),
  createdByType: text("created_by_type").notNull(),
  createdById: integer("created_by_id").notNull(),
  submittedByType: text("submitted_by_type"),
  submittedById: integer("submitted_by_id"),
  approvedByType: text("approved_by_type"),
  approvedById: integer("approved_by_id"),
  approvedAt: text("approved_at"),
  ledgerEntryId: integer("ledger_entry_id").unique(),
  reversalOfExpenseId: integer("reversal_of_expense_id"),
  correctionReason: text("correction_reason"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  statusPaidIndex: index("idx_financial_expenses_status_paid").on(table.status, table.paidAt, table.id),
  categoryPaidIndex: index("idx_financial_expenses_category_paid").on(table.category, table.paidAt, table.id),
  creatorStatusUpdatedIndex: index("idx_financial_expenses_creator_status_updated")
    .on(table.createdByType, table.createdById, table.status, table.updatedAt, table.id),
  updatedIndex: index("idx_financial_expenses_updated").on(table.updatedAt, table.id),
}));

export type FinancialExpense = typeof financialExpenses.$inferSelect;
export type InsertFinancialExpense = typeof financialExpenses.$inferInsert;

export const financialExpenseEvents = sqliteTable("financial_expense_events", {
  id: int("id").primaryKey({ autoIncrement: true }),
  expenseId: integer("expense_id").notNull(),
  action: text("action").notNull(), // created | updated | receipt_attached | submitted | approved | rejected
  previousStatus: text("previous_status"),
  nextStatus: text("next_status"),
  actorType: text("actor_type").notNull(), // admin | staff
  actorId: integer("actor_id").notNull(),
  reason: text("reason"),
  metadata: text("metadata"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  expenseCreatedIndex: index("idx_financial_expense_events_expense_created")
    .on(table.expenseId, table.createdAt, table.id),
}));

export type FinancialExpenseEvent = typeof financialExpenseEvents.$inferSelect;
export type InsertFinancialExpenseEvent = typeof financialExpenseEvents.$inferInsert;

export const financialPeriodLocks = sqliteTable("financial_period_locks", {
  month: text("month", { length: 7 }).primaryKey(),
  lockedByAdminId: integer("locked_by_admin_id").notNull(),
  lockedAt: text("locked_at").default(sql`(datetime('now'))`).notNull(),
  note: text("note").notNull(),
});

export const financialPeriodLockEvents = sqliteTable("financial_period_lock_events", {
  id: int("id").primaryKey({ autoIncrement: true }),
  month: text("month", { length: 7 }).notNull(),
  action: text("action").notNull(), // locked | unlocked
  performedByAdminId: integer("performed_by_admin_id").notNull(),
  reason: text("reason").notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  monthCreatedIndex: index("idx_financial_period_lock_events_month_created").on(table.month, table.createdAt, table.id),
}));

export const financialAdjustmentRequests = sqliteTable("financial_adjustment_requests", {
  id: int("id").primaryKey({ autoIncrement: true }),
  status: text("status").default("draft").notNull(),
  effectiveAt: text("effective_at").notNull(),
  reportingMonth: text("reporting_month").notNull(),
  amountIlsMinor: integer("amount_ils_minor").notNull(),
  description: text("description").notNull(),
  reason: text("reason").notNull(),
  internalNotes: text("internal_notes"),
  evidenceMetadata: text("evidence_metadata"),
  createdByType: text("created_by_type").notNull(),
  createdById: integer("created_by_id").notNull(),
  submittedByType: text("submitted_by_type"),
  submittedById: integer("submitted_by_id"),
  submittedAt: text("submitted_at"),
  reviewedByType: text("reviewed_by_type"),
  reviewedById: integer("reviewed_by_id"),
  reviewedAt: text("reviewed_at"),
  reviewReason: text("review_reason"),
  ledgerEntryId: integer("ledger_entry_id").unique(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  statusUpdatedIndex: index("idx_financial_adjustments_status_updated")
    .on(table.status, table.updatedAt, table.id),
  creatorStatusUpdatedIndex: index("idx_financial_adjustments_creator_status_updated")
    .on(table.createdByType, table.createdById, table.status, table.updatedAt, table.id),
  updatedIndex: index("idx_financial_adjustments_updated").on(table.updatedAt, table.id),
}));

export const financialAdjustmentEvents = sqliteTable("financial_adjustment_events", {
  id: int("id").primaryKey({ autoIncrement: true }),
  adjustmentId: integer("adjustment_id").notNull(),
  action: text("action").notNull(),
  previousStatus: text("previous_status"),
  nextStatus: text("next_status"),
  actorType: text("actor_type").notNull(),
  actorId: integer("actor_id").notNull(),
  reason: text("reason"),
  metadata: text("metadata"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  itemCreatedIndex: index("idx_financial_adjustment_events_item_created")
    .on(table.adjustmentId, table.createdAt, table.id),
}));

export const financialReconciliationItems = sqliteTable("financial_reconciliation_items", {
  id: int("id").primaryKey({ autoIncrement: true }),
  sourceType: text("source_type").notNull(),
  sourceReference: text("source_reference").notNull(),
  issueType: text("issue_type").notNull(),
  confidenceLevel: text("confidence_level").notNull(),
  proposedTreatment: text("proposed_treatment").notNull(),
  status: text("status").default("unresolved").notNull(),
  proposedAmountIlsMinor: integer("proposed_amount_ils_minor"),
  notes: text("notes"),
  reviewerType: text("reviewer_type"),
  reviewerId: integer("reviewer_id"),
  resolvedAt: text("resolved_at"),
  resolutionMetadata: text("resolution_metadata"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  statusCreatedIndex: index("idx_financial_reconciliation_status_created").on(table.status, table.createdAt, table.id),
  statusUpdatedIndex: index("idx_financial_reconciliation_status_updated").on(table.status, table.updatedAt, table.id),
  sourceIndex: index("idx_financial_reconciliation_source").on(table.sourceType, table.sourceReference),
  uniqueSourceIssue: unique("uq_financial_reconciliation_source_issue").on(table.sourceType, table.sourceReference, table.issueType),
}));

export const financialReconciliationEvents = sqliteTable("financial_reconciliation_events", {
  id: int("id").primaryKey({ autoIncrement: true }),
  reconciliationItemId: integer("reconciliation_item_id").notNull(),
  action: text("action").notNull(),
  previousStatus: text("previous_status"),
  nextStatus: text("next_status"),
  actorType: text("actor_type").notNull(),
  actorId: integer("actor_id"),
  reason: text("reason"),
  metadata: text("metadata"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  itemCreatedIndex: index("idx_financial_reconciliation_events_item_created")
    .on(table.reconciliationItemId, table.createdAt, table.id),
}));

export const financialRoleAssignmentAudit = sqliteTable("financial_role_assignment_audit", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  role: text("role").notNull(),
  action: text("action").notNull(),
  performedByAdminId: integer("performed_by_admin_id").notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  userCreatedIndex: index("idx_financial_role_audit_user_created").on(table.userId, table.createdAt, table.id),
}));

/**
 * Current owner-authority projection. Generic admin membership never implies
 * finance ownership; authorization must resolve this explicit active row.
 */
export const financeOwnerAssignments = sqliteTable("finance_owner_assignments", {
  adminId: integer("admin_id").primaryKey().references(() => admins.id, { onDelete: "restrict" }),
  isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
  assignedByAdminId: integer("assigned_by_admin_id").notNull(),
  assignedAt: text("assigned_at").default(sql`(datetime('now'))`).notNull(),
  revokedByAdminId: integer("revoked_by_admin_id"),
  revokedAt: text("revoked_at"),
  reason: text("reason").notNull(),
});

/** Immutable events for initial owner assignment and any later transfer. */
export const financeOwnerAssignmentAudit = sqliteTable("finance_owner_assignment_audit", {
  id: int("id").primaryKey({ autoIncrement: true }),
  adminId: integer("admin_id").notNull().references(() => admins.id, { onDelete: "restrict" }),
  action: text("action").notNull(), // assigned | revoked
  performedByAdminId: integer("performed_by_admin_id").notNull(),
  reason: text("reason").notNull(),
  eventKey: text("event_key").notNull().unique(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  adminCreatedIndex: index("idx_finance_owner_audit_admin_created").on(table.adminId, table.createdAt, table.id),
}));

export const orderItems = sqliteTable("orderItems", {
  id: int("id").primaryKey({ autoIncrement: true }),
  orderId: integer("orderId").notNull(),
  itemType: text("itemType", { length: 20 }).default("package").notNull(), // 'package' | 'course'
  packageId: integer("packageId"),
  courseId: integer("courseId"),
  priceAtPurchase: integer("priceAtPurchase").default(0).notNull(),
  currency: text("currency", { length: 3 }).default("USD").notNull(),
  transactionPurpose: text("transactionPurpose"),
}, table => ({ orderLookup: index('idx_order_items_order_id').on(table.orderId) }));

/** Immutable snapshot of the commercial and operational promise shown for a renewal order. */
export const orderRenewalDetails = sqliteTable("order_renewal_details", {
  orderId: integer("order_id").primaryKey(),
  userId: integer("user_id").notNull(),
  packageId: integer("package_id").notNull(),
  entitlementDays: integer("entitlement_days").notNull(),
  amountIlsMinor: integer("amount_ils_minor").notNull(),
  recommendationsCurrentEndAt: text("recommendations_current_end_at"),
  lexaiCurrentEndAt: text("lexai_current_end_at"),
  recommendationsProjectedEndAt: text("recommendations_projected_end_at"),
  lexaiProjectedEndAt: text("lexai_projected_end_at"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
});

export const tradeCopierSubscriptions = sqliteTable("trade_copier_subscriptions", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  orderId: integer("order_id").notNull().unique(),
  status: text("status").default("pending_payment").notNull(),
  serviceKey: text("service_key").default("trade_copier").notNull(),
  amountIlsMinor: integer("amount_ils_minor").default(100000).notNull(),
  accessDays: integer("access_days").default(365).notNull(),
  startsAt: text("starts_at"),
  endsAt: text("ends_at"),
  externalProvider: text("external_provider"),
  tradingAccountRef: text("trading_account_ref"),
  externalLinkedAt: text("external_linked_at"),
  supportNotes: text("support_notes"),
  createdByType: text("created_by_type").default("user").notNull(),
  createdById: integer("created_by_id").notNull(),
  activatedByType: text("activated_by_type"),
  activatedById: integer("activated_by_id"),
  activatedAt: text("activated_at"),
  cancelledAt: text("cancelled_at"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  userStatusIndex: index("idx_trade_copier_subscriptions_user_status").on(table.userId, table.status, table.id),
  statusUpdatedIndex: index("idx_trade_copier_subscriptions_status_updated").on(table.status, table.updatedAt, table.id),
}));

export const orderTransactionPurposeEvents = sqliteTable("order_transaction_purpose_events", {
  id: int("id").primaryKey({ autoIncrement: true }),
  orderId: integer("order_id").notNull(),
  previousPurpose: text("previous_purpose"),
  nextPurpose: text("next_purpose").notNull(),
  actorType: text("actor_type").notNull(),
  actorId: integer("actor_id").notNull(),
  reason: text("reason").notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  orderCreatedIndex: index("idx_order_transaction_purpose_events_order_created").on(table.orderId, table.createdAt, table.id),
}));

export const legacyCustomerMigrations = sqliteTable("legacy_customer_migrations", {
  id: int("id").primaryKey({ autoIncrement: true }),
  status: text("status").default("draft").notNull(),
  userId: integer("user_id").notNull(),
  packageId: integer("package_id").notNull(),
  originalPurchaseDate: text("original_purchase_date"),
  oldReference: text("old_reference"),
  oldReceiptMetadata: text("old_receipt_metadata"),
  originalAmountMinor: integer("original_amount_minor"),
  originalCurrency: text("original_currency"),
  timedServicesEndAt: text("timed_services_end_at"),
  reason: text("reason").notNull(),
  notes: text("notes"),
  transactionPurpose: text("transaction_purpose").default("legacy_migration").notNull(),
  financialImpact: text("financial_impact").default("none").notNull(),
  createdByType: text("created_by_type").notNull(),
  createdById: integer("created_by_id").notNull(),
  submittedByType: text("submitted_by_type"),
  submittedById: integer("submitted_by_id"),
  submittedAt: text("submitted_at"),
  reviewedByAdminId: integer("reviewed_by_admin_id"),
  reviewedAt: text("reviewed_at"),
  reviewReason: text("review_reason"),
  migratedAt: text("migrated_at"),
  migratedByAdminId: integer("migrated_by_admin_id"),
  migrationKeyId: integer("migration_key_id").unique(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  statusUpdatedIndex: index("idx_legacy_customer_migrations_status_updated").on(table.status, table.updatedAt, table.id),
  creatorStatusUpdatedIndex: index("idx_legacy_customer_migrations_creator_status_updated").on(table.createdByType, table.createdById, table.status, table.updatedAt, table.id),
  userPackageIndex: index("idx_legacy_customer_migrations_user_package").on(table.userId, table.packageId, table.id),
}));

export const legacyCustomerMigrationEvents = sqliteTable("legacy_customer_migration_events", {
  id: int("id").primaryKey({ autoIncrement: true }),
  migrationId: integer("migration_id").notNull(),
  action: text("action").notNull(),
  previousStatus: text("previous_status"),
  nextStatus: text("next_status"),
  actorType: text("actor_type").notNull(),
  actorId: integer("actor_id").notNull(),
  reason: text("reason"),
  metadata: text("metadata"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  migrationCreatedIndex: index("idx_legacy_customer_migration_events_migration_created").on(table.migrationId, table.createdAt, table.id),
}));

export type OrderItem = typeof orderItems.$inferSelect;
export type InsertOrderItem = typeof orderItems.$inferInsert;
export type TradeCopierSubscription = typeof tradeCopierSubscriptions.$inferSelect;
export type InsertTradeCopierSubscription = typeof tradeCopierSubscriptions.$inferInsert;

// ============================================================================
// Package Subscriptions – user owns a package
// ============================================================================

export const packageSubscriptions = sqliteTable("packageSubscriptions", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  packageId: integer("packageId").notNull(),
  orderId: integer("orderId"),
  isActive: integer("isActive", { mode: 'boolean' }).default(true).notNull(),
  startDate: text("startDate").default(sql`(datetime('now'))`).notNull(),
  endDate: text("endDate"),
  renewalDueDate: text("renewalDueDate"),
  autoRenew: integer("autoRenew", { mode: 'boolean' }).default(false).notNull(),
  upgradedFromPackageId: integer("upgradedFromPackageId"),
  upgradedAt: text("upgradedAt"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
}, table => ({ orderGuardIndex: index('idx_package_subscriptions_order_guard').on(table.orderId).where(sql`${table.orderId} IS NOT NULL`), customerIndex: index('idx_package_subscriptions_customer').on(table.userId, table.id) }));

export type PackageSubscription = typeof packageSubscriptions.$inferSelect;
export type InsertPackageSubscription = typeof packageSubscriptions.$inferInsert;

/** Durable application receipts for NEW standard-package redemptions only. */
export const standardPackageEntitlementOperations = sqliteTable('standard_package_entitlement_operations', {
  keyId: integer('key_id').primaryKey().references(()=>registrationKeys.id),
  userId: integer('user_id').notNull().references(()=>users.id),
  packageId: integer('package_id').notNull().references(()=>packages.id),
  operationKind: text('operation_kind').notNull(),
  entitlementDays: integer('entitlement_days').notNull(),
  status: text('status').notNull().default('pending'),
  claimedAt: text('claimed_at').notNull(),
  appliedAt: text('applied_at'),
  applyToken: text('apply_token'),
  resultJson: text('result_json'),
},table=>({pendingIndex:index('idx_standard_package_operations_pending').on(table.userId,table.keyId).where(sql`${table.status}='pending'`)}));

// ============================================================================
// Events – monthly events (live streams, competitions, offers)
// ============================================================================

export const events = sqliteTable("events", {
  id: int("id").primaryKey({ autoIncrement: true }),
  titleEn: text("titleEn", { length: 255 }).notNull(),
  titleAr: text("titleAr", { length: 255 }).notNull(),
  descriptionEn: text("descriptionEn"),
  descriptionAr: text("descriptionAr"),
  eventType: text("eventType", { length: 20 }).default("live").notNull(), // 'live' | 'competition' | 'offer' | 'webinar'
  eventDate: text("eventDate").notNull(),
  eventEndDate: text("eventEndDate"),
  imageUrl: text("imageUrl"),
  linkUrl: text("linkUrl"),
  isPublished: integer("isPublished", { mode: 'boolean' }).default(false).notNull(),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
});

export type Event = typeof events.$inferSelect;
export type InsertEvent = typeof events.$inferInsert;

// ============================================================================
// Articles – blog posts
// ============================================================================

export const articles = sqliteTable("articles", {
  id: int("id").primaryKey({ autoIncrement: true }),
  slug: text("slug", { length: 255 }).notNull().unique(),
  titleEn: text("titleEn", { length: 255 }).notNull(),
  titleAr: text("titleAr", { length: 255 }).notNull(),
  contentEn: text("contentEn"),
  contentAr: text("contentAr"),
  excerptEn: text("excerptEn"),
  excerptAr: text("excerptAr"),
  thumbnailUrl: text("thumbnailUrl"),
  seoTitleEn: text("seoTitleEn"),
  seoTitleAr: text("seoTitleAr"),
  seoDescriptionEn: text("seoDescriptionEn"),
  seoDescriptionAr: text("seoDescriptionAr"),
  socialImageUrl: text("socialImageUrl"),
  authorNameEn: text("authorNameEn"),
  authorNameAr: text("authorNameAr"),
  reviewerNameEn: text("reviewerNameEn"),
  reviewerNameAr: text("reviewerNameAr"),
  sources: text("sources"),
  languageAvailability: text("languageAvailability").default("both").notNull(),
  authorId: integer("authorId"),
  isPublished: integer("isPublished", { mode: 'boolean' }).default(false).notNull(),
  publishedAt: text("publishedAt"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
});

export type Article = typeof articles.$inferSelect;
export type InsertArticle = typeof articles.$inferInsert;

// ============================================================================
// Relations
// ============================================================================

export const coursesRelations = relations(courses, ({ many }) => ({
  episodes: many(episodes),
  enrollments: many(enrollments),
}));

export const episodesRelations = relations(episodes, ({ one, many }) => ({
  course: one(courses, {
    fields: [episodes.courseId],
    references: [courses.id],
  }),
  progress: many(episodeProgress),
}));

export const enrollmentsRelations = relations(enrollments, ({ one }) => ({
  user: one(users, {
    fields: [enrollments.userId],
    references: [users.id],
  }),
  course: one(courses, {
    fields: [enrollments.courseId],
    references: [courses.id],
  }),
  registrationKey: one(registrationKeys, {
    fields: [enrollments.registrationKeyId],
    references: [registrationKeys.id],
  }),
}));

export const registrationKeysRelations = relations(registrationKeys, ({ one, many }) => ({
  course: one(courses, {
    fields: [registrationKeys.courseId],
    references: [courses.id],
  }),
  admin: one(admins, {
    fields: [registrationKeys.createdBy],
    references: [admins.id],
  }),
  enrollments: many(enrollments),
}));

export const episodeProgressRelations = relations(episodeProgress, ({ one }) => ({
  user: one(users, {
    fields: [episodeProgress.userId],
    references: [users.id],
  }),
  episode: one(episodes, {
    fields: [episodeProgress.episodeId],
    references: [episodes.id],
  }),
  course: one(courses, {
    fields: [episodeProgress.courseId],
    references: [courses.id],
  }),
}));

export const lexaiSubscriptionsRelations = relations(lexaiSubscriptions, ({ one, many }) => ({
  user: one(users, {
    fields: [lexaiSubscriptions.userId],
    references: [users.id],
  }),
  messages: many(lexaiMessages),
}));

export const lexaiMessagesRelations = relations(lexaiMessages, ({ one }) => ({
  user: one(users, {
    fields: [lexaiMessages.userId],
    references: [users.id],
  }),
  subscription: one(lexaiSubscriptions, {
    fields: [lexaiMessages.subscriptionId],
    references: [lexaiSubscriptions.id],
  }),
}));

export const flexaiSubscriptionsRelations = relations(flexaiSubscriptions, ({ one, many }) => ({
  user: one(users, {
    fields: [flexaiSubscriptions.userId],
    references: [users.id],
  }),
  registrationKey: one(registrationKeys, {
    fields: [flexaiSubscriptions.registrationKeyId],
    references: [registrationKeys.id],
  }),
  messages: many(flexaiMessages),
}));

export const flexaiMessagesRelations = relations(flexaiMessages, ({ one }) => ({
  user: one(users, {
    fields: [flexaiMessages.userId],
    references: [users.id],
  }),
  subscription: one(flexaiSubscriptions, {
    fields: [flexaiMessages.subscriptionId],
    references: [flexaiSubscriptions.id],
  }),
}));

export const recommendationSubscriptionsRelations = relations(recommendationSubscriptions, ({ one }) => ({
  user: one(users, {
    fields: [recommendationSubscriptions.userId],
    references: [users.id],
  }),
  registrationKey: one(registrationKeys, {
    fields: [recommendationSubscriptions.registrationKeyId],
    references: [registrationKeys.id],
  }),
}));

export const recommendationAlertsRelations = relations(recommendationAlerts, ({ one }) => ({
  user: one(users, {
    fields: [recommendationAlerts.analystUserId],
    references: [users.id],
  }),
}));

export const recommendationMessagesRelations = relations(recommendationMessages, ({ one, many }) => ({
  user: one(users, {
    fields: [recommendationMessages.userId],
    references: [users.id],
  }),
  reactions: many(recommendationReactions),
}));

export const recommendationReactionsRelations = relations(recommendationReactions, ({ one }) => ({
  message: one(recommendationMessages, {
    fields: [recommendationReactions.messageId],
    references: [recommendationMessages.id],
  }),
  user: one(users, {
    fields: [recommendationReactions.userId],
    references: [users.id],
  }),
}));

export const quizzesRelations = relations(quizzes, ({ many }) => ({
  questions: many(quizQuestions),
  attempts: many(quizAttempts),
  progress: many(userQuizProgress),
}));

export const quizQuestionsRelations = relations(quizQuestions, ({ one, many }) => ({
  quiz: one(quizzes, {
    fields: [quizQuestions.quizId],
    references: [quizzes.id],
  }),
  options: many(quizOptions),
  answers: many(quizAnswers),
}));

export const quizOptionsRelations = relations(quizOptions, ({ one }) => ({
  question: one(quizQuestions, {
    fields: [quizOptions.questionId],
    references: [quizQuestions.id],
  }),
}));

export const quizAttemptsRelations = relations(quizAttempts, ({ one, many }) => ({
  user: one(users, {
    fields: [quizAttempts.userId],
    references: [users.id],
  }),
  quiz: one(quizzes, {
    fields: [quizAttempts.quizId],
    references: [quizzes.id],
  }),
  answers: many(quizAnswers),
}));

export const quizAnswersRelations = relations(quizAnswers, ({ one }) => ({
  attempt: one(quizAttempts, {
    fields: [quizAnswers.attemptId],
    references: [quizAttempts.id],
  }),
  question: one(quizQuestions, {
    fields: [quizAnswers.questionId],
    references: [quizQuestions.id],
  }),
}));

export const userQuizProgressRelations = relations(userQuizProgress, ({ one }) => ({
  user: one(users, {
    fields: [userQuizProgress.userId],
    references: [users.id],
  }),
  quiz: one(quizzes, {
    fields: [userQuizProgress.quizId],
    references: [quizzes.id],
  }),
}));

export const userRolesRelations = relations(userRoles, ({ one }) => ({
  user: one(users, {
    fields: [userRoles.userId],
    references: [users.id],
  }),
}));

export const supportConversationsRelations = relations(supportConversations, ({ one, many }) => ({
  user: one(users, {
    fields: [supportConversations.userId],
    references: [users.id],
  }),
  messages: many(supportMessages),
}));

export const supportMessagesRelations = relations(supportMessages, ({ one }) => ({
  conversation: one(supportConversations, {
    fields: [supportMessages.conversationId],
    references: [supportConversations.id],
  }),
}));

export const bugReportsRelations = relations(bugReports, ({ one }) => ({
  user: one(users, {
    fields: [bugReports.userId],
    references: [users.id],
  }),
}));

// ============================================================================
// Package system relations
// ============================================================================

export const packagesRelations = relations(packages, ({ many }) => ({
  packageCourses: many(packageCourses),
  subscriptions: many(packageSubscriptions),
}));

export const packageCoursesRelations = relations(packageCourses, ({ one }) => ({
  package: one(packages, {
    fields: [packageCourses.packageId],
    references: [packages.id],
  }),
  course: one(courses, {
    fields: [packageCourses.courseId],
    references: [courses.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, {
    fields: [orders.userId],
    references: [users.id],
  }),
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  package: one(packages, {
    fields: [orderItems.packageId],
    references: [packages.id],
  }),
  course: one(courses, {
    fields: [orderItems.courseId],
    references: [courses.id],
  }),
}));

export const packageSubscriptionsRelations = relations(packageSubscriptions, ({ one }) => ({
  user: one(users, {
    fields: [packageSubscriptions.userId],
    references: [users.id],
  }),
  package: one(packages, {
    fields: [packageSubscriptions.packageId],
    references: [packages.id],
  }),
  order: one(orders, {
    fields: [packageSubscriptions.orderId],
    references: [orders.id],
  }),
}));

export const eventsRelations = relations(events, () => ({}));

export const articlesRelations = relations(articles, ({ one }) => ({
  author: one(admins, {
    fields: [articles.authorId],
    references: [admins.id],
  }),
}));

// ============================================================================
// Coupons / Discount Codes
// ============================================================================

export const coupons = sqliteTable("coupons", {
  id: int("id").primaryKey({ autoIncrement: true }),
  code: text("code", { length: 50 }).notNull().unique(),
  discountType: text("discount_type", { length: 20 }).notNull(), // 'percentage' | 'fixed'
  discountValue: integer("discount_value").notNull(), // percentage (0-100) or fixed amount in cents
  maxUses: integer("max_uses"), // null = unlimited
  usedCount: integer("used_count").notNull().default(0),
  minOrderAmount: integer("min_order_amount"), // in cents, null = no minimum
  validFrom: text("valid_from"),
  validUntil: text("valid_until"),
  isActive: integer("is_active", { mode: 'boolean' }).notNull().default(false),
  packageId: integer("package_id"), // null = applies to all packages
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
});

export type Coupon = typeof coupons.$inferSelect;
export type InsertCoupon = typeof coupons.$inferInsert;

// ============================================================================
// Testimonials
// ============================================================================

export const testimonials = sqliteTable("testimonials", {
  id: int("id").primaryKey({ autoIncrement: true }),
  nameEn: text("name_en").notNull(),
  nameAr: text("name_ar").notNull(),
  titleEn: text("title_en"),
  titleAr: text("title_ar"),
  textEn: text("text_en").notNull(),
  textAr: text("text_ar").notNull(),
  avatarUrl: text("avatar_url"),
  proofImageUrl: text("proof_image_url"),
  rating: integer("rating").notNull().default(5), // 1-5 stars
  packageSlug: text("package_slug"),
  courseId: integer("course_id"),
  serviceKey: text("service_key", { length: 40 }), // lexai | recommendations | courses | community
  displayOrder: integer("display_order").notNull().default(0),
  showProofOnHome: integer("show_proof_on_home", { mode: 'boolean' }).notNull().default(false),
  showProofOnDashboard: integer("show_proof_on_dashboard", { mode: 'boolean' }).notNull().default(false),
  isPublished: integer("is_published", { mode: 'boolean' }).notNull().default(true),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
});

export type Testimonial = typeof testimonials.$inferSelect;
export type InsertTestimonial = typeof testimonials.$inferInsert;

// ============================================================================
// Jobs / Careers System
// ============================================================================

export const jobs = sqliteTable("jobs", {
  id: int("id").primaryKey({ autoIncrement: true }),
  titleAr: text("title_ar").notNull(),
  titleEn: text("title_en").notNull(),
  descriptionAr: text("description_ar").notNull(),
  descriptionEn: text("description_en"),
  isActive: integer("is_active", { mode: 'boolean' }).notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
});

export type Job = typeof jobs.$inferSelect;
export type InsertJob = typeof jobs.$inferInsert;

export const jobQuestions = sqliteTable("job_questions", {
  id: int("id").primaryKey({ autoIncrement: true }),
  jobId: integer("job_id"),
  questionAr: text("question_ar").notNull(),
  questionEn: text("question_en"),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: integer("is_active", { mode: 'boolean' }).notNull().default(true),
});

export type JobQuestion = typeof jobQuestions.$inferSelect;
export type InsertJobQuestion = typeof jobQuestions.$inferInsert;

export const jobApplications = sqliteTable("job_applications", {
  id: int("id").primaryKey({ autoIncrement: true }),
  jobId: integer("job_id").notNull(),
  applicantName: text("applicant_name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  country: text("country"),
  cvFileUrl: text("cv_file_url"),
  cvFileKey: text("cv_file_key"),
  status: text("status", { length: 20 }).notNull().default("new"), // new | reviewed | shortlisted | rejected
  submittedAt: text("submitted_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
  interviewInviteSentAt: text("interview_invite_sent_at"),
  // AI scoring fields (future)
  aiScore: integer("ai_score"),
  aiSummary: text("ai_summary"),
});

export type JobApplication = typeof jobApplications.$inferSelect;
export type InsertJobApplication = typeof jobApplications.$inferInsert;

export const jobApplicationAnswers = sqliteTable("job_application_answers", {
  id: int("id").primaryKey({ autoIncrement: true }),
  applicationId: integer("application_id").notNull(),
  questionId: integer("question_id").notNull(),
  answer: text("answer").notNull(),
});

export type JobApplicationAnswer = typeof jobApplicationAnswers.$inferSelect;
export type InsertJobApplicationAnswer = typeof jobApplicationAnswers.$inferInsert;

export const jobInviteLogs = sqliteTable("job_invite_logs", {
  id: int("id").primaryKey({ autoIncrement: true }),
  jobId: integer("job_id"),
  applicationId: integer("application_id"),
  recipientEmail: text("recipient_email").notNull(),
  recipientName: text("recipient_name"),
  sendType: text("send_type", { length: 20 }).notNull(), // test | single | bulk
  success: integer("success", { mode: "boolean" }).notNull().default(true),
  errorMessage: text("error_message"),
  templateKey: text("template_key").notNull().default("jobs_interview_invite_v1"),
  sentByAdminId: integer("sent_by_admin_id"),
  sentAt: text("sent_at").default(sql`(datetime('now'))`).notNull(),
});

export type JobInviteLog = typeof jobInviteLogs.$inferSelect;
export type InsertJobInviteLog = typeof jobInviteLogs.$inferInsert;

export const studentJobProfiles = sqliteTable("student_job_profiles", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().references(() => users.id).unique(),
  headline: text("headline"),
  skills: text("skills"),
  experienceSummary: text("experience_summary"),
  portfolioUrl: text("portfolio_url"),
  cvUrl: text("cv_url"),
  preferredRole: text("preferred_role"),
  availability: text("availability"),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
});

export type StudentJobProfile = typeof studentJobProfiles.$inferSelect;
export type InsertStudentJobProfile = typeof studentJobProfiles.$inferInsert;

export const studentJobEligibilityRules = sqliteTable("student_job_eligibility_rules", {
  id: int("id").primaryKey({ autoIncrement: true }),
  jobId: integer("job_id").notNull().references(() => jobs.id).unique(),
  minCompletedEpisodes: integer("min_completed_episodes").notNull().default(0),
  minPassedQuizzes: integer("min_passed_quizzes").notNull().default(0),
  minPointsBalance: integer("min_points_balance").notNull().default(0),
  requireActiveSubscription: integer("require_active_subscription", { mode: "boolean" }).notNull().default(true),
  requireProfile: integer("require_profile", { mode: "boolean" }).notNull().default(true),
  requireAdminReview: integer("require_admin_review", { mode: "boolean" }).notNull().default(true),
  isEnabled: integer("is_enabled", { mode: "boolean" }).notNull().default(true),
  instructions: text("instructions"),
  // Signed actor context id: users/staff are positive; full admins are negative.
  createdByUserId: integer("created_by_user_id"),
  updatedByUserId: integer("updated_by_user_id"),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
});

export type StudentJobEligibilityRule = typeof studentJobEligibilityRules.$inferSelect;
export type InsertStudentJobEligibilityRule = typeof studentJobEligibilityRules.$inferInsert;

export const studentJobEligibilityReviews = sqliteTable("student_job_eligibility_reviews", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().references(() => users.id),
  jobId: integer("job_id").notNull().references(() => jobs.id),
  status: text("status", { length: 20 }).notNull().default("submitted"),
  systemEligible: integer("system_eligible", { mode: "boolean" }).notNull().default(false),
  score: integer("score").notNull().default(0),
  snapshotJson: text("snapshot_json").notNull().default("{}"),
  studentNote: text("student_note"),
  adminNote: text("admin_note"),
  // Signed actor context id: users/staff are positive; full admins are negative.
  reviewedByUserId: integer("reviewed_by_user_id"),
  reviewedAt: text("reviewed_at"),
  submittedAt: text("submitted_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  uniqUserJob: unique().on(table.userId, table.jobId),
}));

export type StudentJobEligibilityReview = typeof studentJobEligibilityReviews.$inferSelect;
export type InsertStudentJobEligibilityReview = typeof studentJobEligibilityReviews.$inferInsert;

export const studentJobEligibilityAuditLogs = sqliteTable("student_job_eligibility_audit_logs", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").references(() => users.id),
  jobId: integer("job_id").references(() => jobs.id),
  // Signed actor context id: users/staff are positive; full admins are negative.
  actorUserId: integer("actor_user_id").notNull(),
  action: text("action").notNull(),
  fromStatus: text("from_status"),
  toStatus: text("to_status"),
  details: text("details"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
});

export type StudentJobEligibilityAuditLog = typeof studentJobEligibilityAuditLogs.$inferSelect;
export type InsertStudentJobEligibilityAuditLog = typeof studentJobEligibilityAuditLogs.$inferInsert;

// Relations for jobs
export const jobsRelations = relations(jobs, ({ many }) => ({
  questions: many(jobQuestions),
  applications: many(jobApplications),
  inviteLogs: many(jobInviteLogs),
}));

export const jobQuestionsRelations = relations(jobQuestions, ({ one }) => ({
  job: one(jobs, {
    fields: [jobQuestions.jobId],
    references: [jobs.id],
  }),
}));

export const jobApplicationsRelations = relations(jobApplications, ({ one, many }) => ({
  job: one(jobs, {
    fields: [jobApplications.jobId],
    references: [jobs.id],
  }),
  answers: many(jobApplicationAnswers),
  inviteLogs: many(jobInviteLogs),
}));

export const jobApplicationAnswersRelations = relations(jobApplicationAnswers, ({ one }) => ({
  application: one(jobApplications, {
    fields: [jobApplicationAnswers.applicationId],
    references: [jobApplications.id],
  }),
  question: one(jobQuestions, {
    fields: [jobApplicationAnswers.questionId],
    references: [jobQuestions.id],
  }),
}));

export const jobInviteLogsRelations = relations(jobInviteLogs, ({ one }) => ({
  job: one(jobs, {
    fields: [jobInviteLogs.jobId],
    references: [jobs.id],
  }),
  application: one(jobApplications, {
    fields: [jobInviteLogs.applicationId],
    references: [jobApplications.id],
  }),
}));

// ============================================================================
// Course Reviews / Star Ratings (Phase 4)
// ============================================================================

export const courseReviews = sqliteTable("course_reviews", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  courseId: integer("course_id").notNull(),
  rating: integer("rating").notNull().default(5), // 1-5
  comment: text("comment"),
  isApproved: integer("is_approved", { mode: 'boolean' }).default(false).notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  uniqueUserCourse: unique().on(table.userId, table.courseId),
}));

export type CourseReview = typeof courseReviews.$inferSelect;
export type InsertCourseReview = typeof courseReviews.$inferInsert;

// ============================================================================
// Offer Agreements (Eid / Promotional offers — terms acceptance tracking)
// ============================================================================

export const offerAgreements = sqliteTable("offer_agreements", {
  id: int("id").primaryKey({ autoIncrement: true }),
  fullName: text("fullName").notNull(),
  email: text("email").notNull(),
  phone: text("phone").default(""),
  offerSlug: text("offerSlug").notNull().default("eid-fitr-2026"),
  agreedAt: text("agreedAt").default(sql`(datetime('now'))`).notNull(),
  ipAddress: text("ipAddress").default(""),
}, (table) => ({
  uniqueEmailSlug: unique().on(table.email, table.offerSlug),
}));

export type OfferAgreement = typeof offerAgreements.$inferSelect;
export type InsertOfferAgreement = typeof offerAgreements.$inferInsert;

export const courseReviewsRelations = relations(courseReviews, ({ one }) => ({
  user: one(users, {
    fields: [courseReviews.userId],
    references: [users.id],
  }),
  course: one(courses, {
    fields: [courseReviews.courseId],
    references: [courses.id],
  }),
}));

// ============================================================================
// User Notifications (Phase 4)
// ============================================================================

export const userNotifications = sqliteTable("user_notifications", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  type: text("type", { length: 30 }).default("info").notNull(), // info | success | warning | action
  titleEn: text("title_en").notNull(),
  titleAr: text("title_ar").notNull(),
  contentEn: text("content_en"),
  contentAr: text("content_ar"),
  actionUrl: text("action_url"),
  isRead: integer("is_read", { mode: 'boolean' }).default(false).notNull(),
  batchId: text("batch_id"),
  emailSent: integer("email_sent", { mode: 'boolean' }).default(false).notNull(),
  dedupeKey: text("dedupe_key"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  dedupeKeyUnique: unique("uq_user_notifications_dedupe_key").on(table.dedupeKey),
  batchUserIdx: index("idx_user_notifications_batch_user")
    .on(table.batchId, table.userId)
    .where(sql`${table.batchId} IS NOT NULL`),
  retentionCreatedIdIdx: index("idx_user_notifications_retention_created_id")
    .on(table.createdAt, table.id),
}));

export type UserNotification = typeof userNotifications.$inferSelect;
export type InsertUserNotification = typeof userNotifications.$inferInsert;

export const rawRetentionNotificationDailyRollups = sqliteTable("raw_retention_notification_daily_rollups", {
  id: int("id").primaryKey({ autoIncrement: true }),
  localDate: text("local_date").notNull(),
  type: text("type").notNull(),
  isRead: integer("is_read").default(0).notNull(),
  emailSent: integer("email_sent").default(0).notNull(),
  notificationCount: integer("notification_count").default(0).notNull(),
  firstCreatedAt: text("first_created_at"),
  lastCreatedAt: text("last_created_at"),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  uniqueBucket: unique("uq_raw_retention_notification_daily_bucket")
    .on(table.localDate, table.type, table.isRead, table.emailSent),
  dateIdx: index("idx_raw_retention_notification_daily_date")
    .on(table.localDate, table.type, table.isRead),
}));

export const userNotificationsRelations = relations(userNotifications, ({ one }) => ({
  user: one(users, {
    fields: [userNotifications.userId],
    references: [users.id],
  }),
}));

// ============================================================================
// Admin Actions (Audit Trail)
// ============================================================================

export const adminActions = sqliteTable("admin_actions", {
  id: int("id").primaryKey({ autoIncrement: true }),
  adminId: integer("adminId").notNull(),
  userId: integer("userId").notNull(),
  action: text("action").notNull(),
  details: text("details"), // JSON string
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
});

export type AdminAction = typeof adminActions.$inferSelect;
export type InsertAdminAction = typeof adminActions.$inferInsert;

// ============================================================================
// Plan Progress (10-Day Foundation Program)
// ============================================================================

export const planProgress = sqliteTable("plan_progress", {
  id: int("id").primaryKey({ autoIncrement: true }),
  email: text("email").notNull(),
  fullName: text("fullName").notNull(),
  phone: text("phone").default(""),
  progress: text("progress").default("{}").notNull(),       // JSON: taskId -> boolean
  answers: text("answers").default("{}").notNull(),          // JSON: phaseN -> text answer
  currentPhase: integer("currentPhase").default(1).notNull(),
  phaseApprovals: text("phaseApprovals").default("{}").notNull(), // JSON: phase -> boolean
  adminNotes: text("adminNotes").default(""),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  uniqueEmail: unique().on(table.email),
}));

export type PlanProgress = typeof planProgress.$inferSelect;
export type InsertPlanProgress = typeof planProgress.$inferInsert;

// ============================================================================
// Loyalty Points Transactions (Phase 4)
// ============================================================================

export const pointsTransactions = sqliteTable("points_transactions", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  amount: integer("amount").notNull(), // positive = earn, negative = redeem
  type: text("type", { length: 20 }).default("earn").notNull(), // earn | redeem | bonus | expire
  reasonEn: text("reason_en"),
  reasonAr: text("reason_ar"),
  referenceId: integer("reference_id"),
  referenceType: text("reference_type", { length: 30 }), // order | quiz | review | course_complete | login | referral
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  userReferenceCreatedIdx: index("idx_points_transactions_user_reference_created")
    .on(table.userId, table.referenceType, table.createdAt),
}));

export type PointsTransaction = typeof pointsTransactions.$inferSelect;
export type InsertPointsTransaction = typeof pointsTransactions.$inferInsert;

export const pointsTransactionsRelations = relations(pointsTransactions, ({ one }) => ({
  user: one(users, {
    fields: [pointsTransactions.userId],
    references: [users.id],
  }),
}));

// ============================================================================
// Loyalty Reward Catalog & Redemptions (Phase 3)
// ============================================================================

export const loyaltyRewardItems = sqliteTable("loyalty_reward_items", {
  id: int("id").primaryKey({ autoIncrement: true }),
  titleEn: text("title_en").notNull(),
  titleAr: text("title_ar").notNull(),
  descriptionEn: text("description_en"),
  descriptionAr: text("description_ar"),
  pointsCost: integer("points_cost").notNull(),
  stockQuantity: integer("stock_quantity"),
  isActive: integer("is_active", { mode: "boolean" }).default(false).notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  createdByUserId: integer("created_by_user_id").notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
});

export type LoyaltyRewardItem = typeof loyaltyRewardItems.$inferSelect;
export type InsertLoyaltyRewardItem = typeof loyaltyRewardItems.$inferInsert;

export const loyaltyRewardRedemptions = sqliteTable("loyalty_reward_redemptions", {
  id: int("id").primaryKey({ autoIncrement: true }),
  rewardItemId: integer("reward_item_id").notNull(),
  userId: integer("user_id").notNull(),
  status: text("status", { length: 20 }).default("pending").notNull(),
  pointsCost: integer("points_cost").notNull(),
  pointsTransactionId: integer("points_transaction_id"),
  adminNote: text("admin_note"),
  requestedAt: text("requested_at").default(sql`(datetime('now'))`).notNull(),
  reviewedAt: text("reviewed_at"),
  reviewedByUserId: integer("reviewed_by_user_id"),
  fulfilledAt: text("fulfilled_at"),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
});

export type LoyaltyRewardRedemption = typeof loyaltyRewardRedemptions.$inferSelect;
export type InsertLoyaltyRewardRedemption = typeof loyaltyRewardRedemptions.$inferInsert;

export const loyaltyRewardAuditLogs = sqliteTable("loyalty_reward_audit_logs", {
  id: int("id").primaryKey({ autoIncrement: true }),
  entityType: text("entity_type", { length: 20 }).notNull(),
  entityId: integer("entity_id").notNull(),
  actorUserId: integer("actor_user_id"),
  action: text("action", { length: 50 }).notNull(),
  fromStatus: text("from_status", { length: 20 }),
  toStatus: text("to_status", { length: 20 }),
  details: text("details"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
});

export type LoyaltyRewardAuditLog = typeof loyaltyRewardAuditLogs.$inferSelect;
export type InsertLoyaltyRewardAuditLog = typeof loyaltyRewardAuditLogs.$inferInsert;

// ============================================================================
// Student Community (Phase 4, feature-flagged)
// ============================================================================

export const studentCommunityPosts = sqliteTable("student_community_posts", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  status: text("status", { length: 20 }).default("visible").notNull(),
  pinnedAt: text("pinned_at"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
});

export type StudentCommunityPost = typeof studentCommunityPosts.$inferSelect;
export type InsertStudentCommunityPost = typeof studentCommunityPosts.$inferInsert;

export const studentCommunityComments = sqliteTable("student_community_comments", {
  id: int("id").primaryKey({ autoIncrement: true }),
  postId: integer("post_id").notNull(),
  userId: integer("user_id").notNull(),
  body: text("body").notNull(),
  status: text("status", { length: 20 }).default("visible").notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
});

export type StudentCommunityComment = typeof studentCommunityComments.$inferSelect;
export type InsertStudentCommunityComment = typeof studentCommunityComments.$inferInsert;

export const studentCommunityReports = sqliteTable("student_community_reports", {
  id: int("id").primaryKey({ autoIncrement: true }),
  targetType: text("target_type", { length: 20 }).notNull(),
  targetId: integer("target_id").notNull(),
  reporterUserId: integer("reporter_user_id").notNull(),
  reason: text("reason", { length: 100 }).notNull(),
  details: text("details"),
  status: text("status", { length: 20 }).default("open").notNull(),
  reviewedByUserId: integer("reviewed_by_user_id"),
  reviewedAt: text("reviewed_at"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
});

export type StudentCommunityReport = typeof studentCommunityReports.$inferSelect;
export type InsertStudentCommunityReport = typeof studentCommunityReports.$inferInsert;

export const studentCommunityAuditLogs = sqliteTable("student_community_audit_logs", {
  id: int("id").primaryKey({ autoIncrement: true }),
  entityType: text("entity_type", { length: 20 }).notNull(),
  entityId: integer("entity_id").notNull(),
  actorUserId: integer("actor_user_id"),
  action: text("action", { length: 50 }).notNull(),
  fromStatus: text("from_status", { length: 20 }),
  toStatus: text("to_status", { length: 20 }),
  details: text("details"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
});

export type StudentCommunityAuditLog = typeof studentCommunityAuditLogs.$inferSelect;
export type InsertStudentCommunityAuditLog = typeof studentCommunityAuditLogs.$inferInsert;

export const studentCommunityAccessControls = sqliteTable("student_community_access_controls", {
  userId: integer("user_id").primaryKey(),
  status: text("status", { length: 20 }).default("banned").notNull(),
  reason: text("reason"),
  bannedByUserId: integer("banned_by_user_id"),
  bannedAt: text("banned_at"),
  expiresAt: text("expires_at"),
  restoredByUserId: integer("restored_by_user_id"),
  restoredAt: text("restored_at"),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
});

export type StudentCommunityAccessControl = typeof studentCommunityAccessControls.$inferSelect;
export type InsertStudentCommunityAccessControl = typeof studentCommunityAccessControls.$inferInsert;

export const studentCommunityAccessAuditLogs = sqliteTable("student_community_access_audit_logs", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  actorUserId: integer("actor_user_id").notNull(),
  action: text("action", { length: 20 }).notNull(),
  reason: text("reason"),
  expiresAt: text("expires_at"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
});

export type StudentCommunityAccessAuditLog = typeof studentCommunityAccessAuditLogs.$inferSelect;
export type InsertStudentCommunityAccessAuditLog = typeof studentCommunityAccessAuditLogs.$inferInsert;

export const studentCommunityPolicyTerms = sqliteTable("student_community_policy_terms", {
  id: int("id").primaryKey({ autoIncrement: true }),
  term: text("term").notNull(),
  normalizedTerm: text("normalized_term").notNull().unique(),
  category: text("category", { length: 30 }).default("competitor").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
  createdByUserId: integer("created_by_user_id").notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
});

export type StudentCommunityPolicyTerm = typeof studentCommunityPolicyTerms.$inferSelect;
export type InsertStudentCommunityPolicyTerm = typeof studentCommunityPolicyTerms.$inferInsert;

export const studentCommunityModerationDecisions = sqliteTable("student_community_moderation_decisions", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  contentType: text("content_type", { length: 20 }).notNull(),
  entityId: integer("entity_id"),
  outcome: text("outcome", { length: 30 }).notNull(),
  reasonCode: text("reason_code", { length: 40 }).notNull(),
  model: text("model"),
  requestId: text("request_id"),
  flaggedCategories: text("flagged_categories"),
  categoryScores: text("category_scores"),
  matchedPolicyTermId: integer("matched_policy_term_id"),
  contentHash: text("content_hash").notNull(),
  durationMs: integer("duration_ms"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
});

export type StudentCommunityModerationDecision = typeof studentCommunityModerationDecisions.$inferSelect;
export type InsertStudentCommunityModerationDecision = typeof studentCommunityModerationDecisions.$inferInsert;

// ============================================================================
// Engagement Events (Phase 4)
// ============================================================================

export const engagementEvents = sqliteTable("engagement_events", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  eventType: text("event_type").notNull(), // page_view | feature_use | course_start | course_complete | quiz_attempt | lexai_chat | recommendation_view
  entityType: text("entity_type"), // course | episode | package | article | event
  entityId: integer("entity_id"),
  metadata: text("metadata"), // JSON
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  createdIdIdx: index("idx_engagement_events_created_id")
    .on(table.createdAt, table.id),
}));

export type EngagementEvent = typeof engagementEvents.$inferSelect;
export type InsertEngagementEvent = typeof engagementEvents.$inferInsert;

export const engagementEventsRelations = relations(engagementEvents, ({ one }) => ({
  user: one(users, {
    fields: [engagementEvents.userId],
    references: [users.id],
  }),
}));

export const rawRetentionEngagementDailyRollups = sqliteTable("raw_retention_engagement_daily_rollups", {
  id: int("id").primaryKey({ autoIncrement: true }),
  localDate: text("local_date").notNull(),
  eventType: text("event_type").notNull(),
  entityType: text("entity_type").default("").notNull(),
  eventCount: integer("event_count").default(0).notNull(),
  uniqueUserCount: integer("unique_user_count").default(0).notNull(),
  firstEventAt: text("first_event_at"),
  lastEventAt: text("last_event_at"),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  uniqueBucket: unique("uq_raw_retention_engagement_daily_bucket")
    .on(table.localDate, table.eventType, table.entityType),
  dateIdx: index("idx_raw_retention_engagement_daily_date")
    .on(table.localDate, table.eventType),
}));

export const openAiUsageEvents = sqliteTable("openai_usage_events", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id"),
  telegramUserId: text("telegram_user_id"),
  customerId: text("customer_id"),
  endpoint: text("endpoint"),
  featureName: text("feature_name"),
  flowType: text("flow_type"),
  flowId: text("flow_id"),
  actionType: text("action_type"),
  model: text("model"),
  requestMode: text("request_mode"),
  imageDetail: text("image_detail"),
  timeframe: text("timeframe"),
  currencyPair: text("currency_pair"),
  requestId: text("request_id"),
  promptTokens: integer("prompt_tokens"),
  cachedPromptTokens: integer("cached_prompt_tokens"),
  cacheWritePromptTokens: integer("cache_write_prompt_tokens"),
  pricingVersion: text("pricing_version"),
  completionTokens: integer("completion_tokens"),
  totalTokens: integer("total_tokens"),
  estimatedCostUsd: real("estimated_cost_usd"),
  success: integer("success", { mode: "boolean" }).default(true).notNull(),
  errorMessage: text("error_message"),
  metadata: text("metadata"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
});

export type OpenAiUsageEvent = typeof openAiUsageEvents.$inferSelect;
export type InsertOpenAiUsageEvent = typeof openAiUsageEvents.$inferInsert;

export const openAiUsageEventsRelations = relations(openAiUsageEvents, ({ one }) => ({
  user: one(users, {
    fields: [openAiUsageEvents.userId],
    references: [users.id],
  }),
}));

// ── Brokers ──────────────────────────────────────────────
export const brokers = sqliteTable("brokers", {
  id: int("id").primaryKey({ autoIncrement: true }),
  nameEn: text("nameEn").notNull(),
  nameAr: text("nameAr").notNull(),
  descriptionEn: text("descriptionEn"),
  descriptionAr: text("descriptionAr"),
  logoUrl: text("logoUrl"),
  affiliateUrl: text("affiliateUrl").notNull(),
  supportWhatsapp: text("supportWhatsapp"),
  minDeposit: integer("minDeposit").default(0),
  minDepositCurrency: text("minDepositCurrency").default("USD"),
  featuresEn: text("featuresEn"), // JSON array
  featuresAr: text("featuresAr"), // JSON array
  offerSummaryEn: text("offerSummaryEn"),
  offerSummaryAr: text("offerSummaryAr"),
  supportHoursEn: text("supportHoursEn"),
  supportHoursAr: text("supportHoursAr"),
  fundingMethodsEn: text("fundingMethodsEn"),
  fundingMethodsAr: text("fundingMethodsAr"),
  accountRequirementsEn: text("accountRequirementsEn"),
  accountRequirementsAr: text("accountRequirementsAr"),
  videoOpenAccount: text("videoOpenAccount"),
  videoVerify: text("videoVerify"),
  videoDeposit: text("videoDeposit"),
  isActive: integer("isActive", { mode: "boolean" }).notNull().default(true),
  displayOrder: integer("displayOrder").notNull().default(0),
  createdAt: text("createdAt").default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: text("updatedAt").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export type Broker = typeof brokers.$inferSelect;
export type NewBroker = typeof brokers.$inferInsert;

// ── Referrals ────────────────────────────────────────────
export const referrals = sqliteTable("referrals", {
  id: int("id").primaryKey({ autoIncrement: true }),
  referrerId: integer("referrerId").notNull(),
  refereeId: integer("refereeId").notNull(),
  status: text("status", { length: 20 }).default("pending").notNull(), // pending | activated | rewarded
  referrerPoints: integer("referrerPoints").default(0).notNull(),
  refereePoints: integer("refereePoints").default(0).notNull(),
  createdAt: text("createdAt").default(sql`CURRENT_TIMESTAMP`).notNull(),
  activatedAt: text("activatedAt"),
});

export type Referral = typeof referrals.$inferSelect;
export type NewReferral = typeof referrals.$inferInsert;

export const referralRelations = relations(referrals, ({ one }) => ({
  referrer: one(users, { fields: [referrals.referrerId], references: [users.id] }),
  referee: one(users, { fields: [referrals.refereeId], references: [users.id] }),
}));

// ── Points Rules ─────────────────────────────────────────
export const pointsRules = sqliteTable("points_rules", {
  id: int("id").primaryKey({ autoIncrement: true }),
  ruleKey: text("ruleKey").notNull().unique(),
  points: integer("points").notNull().default(0),
  nameEn: text("nameEn").notNull(),
  nameAr: text("nameAr").notNull(),
  descriptionEn: text("descriptionEn"),
  descriptionAr: text("descriptionAr"),
  isActive: integer("isActive", { mode: "boolean" }).notNull().default(true),
  maxPerDay: integer("maxPerDay"),
  createdAt: text("createdAt").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export type PointsRule = typeof pointsRules.$inferSelect;
export type NewPointsRule = typeof pointsRules.$inferInsert;

// ── Broker Onboarding ────────────────────────────────────
export const brokerOnboarding = sqliteTable("broker_onboarding", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  brokerId: integer("brokerId").notNull(),
  step: text("step").notNull(), // select_broker | open_account | deposit
  status: text("status").notNull().default("not_started"), // not_started | pending_review | approved | rejected
  proofUrl: text("proofUrl"),
  proofType: text("proofType"),
  aiConfidence: real("aiConfidence"),
  aiResult: text("aiResult"),
  adminNote: text("adminNote"),
  rejectionReason: text("rejectionReason"),
  submittedAt: text("submittedAt"),
  reviewedAt: text("reviewedAt"),
  reviewedBy: integer("reviewedBy"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
});

export type BrokerOnboarding = typeof brokerOnboarding.$inferSelect;
export type InsertBrokerOnboarding = typeof brokerOnboarding.$inferInsert;

// ============================================================================
// Email Log — tracks automated emails to prevent duplicates
// ============================================================================

export const emailLog = sqliteTable("email_log", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  emailType: text("emailType").notNull(), // drip_day_5, drip_day_10, milestone_10, inactivity_7, etc.
  metadata: text("metadata"), // JSON for extra context
  sentAt: text("sentAt").default(sql`(datetime('now'))`).notNull(),
});

export type EmailLog = typeof emailLog.$inferSelect;
export type InsertEmailLog = typeof emailLog.$inferInsert;

export const emailDeliveryLogs = sqliteTable("email_delivery_logs", {
  id: int("id").primaryKey({ autoIncrement: true }),
  recipientEmail: text("recipient_email").notNull(),
  recipientUserId: integer("recipient_user_id"),
  eventType: text("event_type").notNull(),
  templateId: text("template_id"),
  subject: text("subject").notNull(),
  status: text("status").notNull(),
  provider: text("provider"),
  providerRequestId: text("provider_request_id"),
  providerClientReference: text("provider_client_reference"),
  providerEventName: text("provider_event_name"),
  providerEventAt: text("provider_event_at"),
  finalStatusAt: text("final_status_at"),
  errorMessage: text("error_message"),
  metadata: text("metadata"),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  createdIdIdx: index("idx_email_delivery_logs_created_id")
    .on(table.createdAt, table.id),
  statusCreatedIdIdx: index("idx_email_delivery_logs_status_created_id")
    .on(table.status, table.createdAt, table.id),
  eventCreatedIdIdx: index("idx_email_delivery_logs_event_created_id")
    .on(table.eventType, table.createdAt, table.id),
  providerClientReferenceIdx: index("idx_email_delivery_logs_provider_client_reference")
    .on(table.provider, table.providerClientReference)
    .where(sql`${table.providerClientReference} IS NOT NULL`),
}));

export type EmailDeliveryLog = typeof emailDeliveryLogs.$inferSelect;
export type InsertEmailDeliveryLog = typeof emailDeliveryLogs.$inferInsert;

export const rawRetentionEmailDailyRollups = sqliteTable("raw_retention_email_daily_rollups", {
  id: int("id").primaryKey({ autoIncrement: true }),
  localDate: text("local_date").notNull(),
  eventType: text("event_type").notNull(),
  status: text("status").notNull(),
  provider: text("provider").default("").notNull(),
  emailCount: integer("email_count").default(0).notNull(),
  firstCreatedAt: text("first_created_at"),
  lastCreatedAt: text("last_created_at"),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  uniqueBucket: unique("uq_raw_retention_email_daily_bucket")
    .on(table.localDate, table.eventType, table.status, table.provider),
  dateIdx: index("idx_raw_retention_email_daily_date")
    .on(table.localDate, table.eventType, table.status),
}));

/** Idempotency and minimal audit data for inbound email-provider webhooks. */
export const emailProviderWebhookEvents = sqliteTable("email_provider_webhook_events", {
  id: int("id").primaryKey({ autoIncrement: true }),
  provider: text("provider").notNull(),
  providerEventId: text("provider_event_id").notNull(),
  providerRequestId: text("provider_request_id").notNull(),
  providerClientReference: text("provider_client_reference"),
  eventName: text("event_name").notNull(),
  deliveryStatus: text("delivery_status"),
  recipientEmail: text("recipient_email"),
  diagnostic: text("diagnostic"),
  eventAt: text("event_at"),
  matchedLogCount: integer("matched_log_count").default(0).notNull(),
  projectedLogCount: integer("projected_log_count").default(0).notNull(),
  receivedAt: text("received_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  providerEventUnique: unique("uq_email_provider_webhook_event").on(table.provider, table.providerEventId),
  providerRequestIdx: index("idx_email_provider_webhook_request").on(table.provider, table.providerRequestId),
  providerClientReferenceIdx: index("idx_email_provider_webhook_client_reference")
    .on(table.provider, table.providerClientReference)
    .where(sql`${table.providerClientReference} IS NOT NULL`),
}));

export type EmailProviderWebhookEvent = typeof emailProviderWebhookEvents.$inferSelect;
export type InsertEmailProviderWebhookEvent = typeof emailProviderWebhookEvents.$inferInsert;

export const emailUnsubscribes = sqliteTable("email_unsubscribes", {
  id: int("id").primaryKey({ autoIncrement: true }),
  email: text("email", { length: 320 }).notNull(),
  category: text("category", { length: 40 }).notNull(),
  tokenHash: text("token_hash"),
  source: text("source", { length: 80 }),
  unsubscribedAt: text("unsubscribed_at").default(sql`(datetime('now'))`).notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  emailCategoryUnique: unique("idx_email_unsubscribes_email_category").on(table.email, table.category),
}));

export type EmailUnsubscribe = typeof emailUnsubscribes.$inferSelect;
export type InsertEmailUnsubscribe = typeof emailUnsubscribes.$inferInsert;

export const emailSuppressions = sqliteTable("email_suppressions", {
  id: int("id").primaryKey({ autoIncrement: true }),
  email: text("email", { length: 320 }).notNull().unique(),
  reason: text("reason", { length: 80 }).notNull(),
  source: text("source", { length: 80 }).notNull(),
  provider: text("provider", { length: 40 }),
  metadata: text("metadata"),
  isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
  suppressedAt: text("suppressed_at").default(sql`(datetime('now'))`).notNull(),
  createdAt: text("created_at").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updated_at").default(sql`(datetime('now'))`).notNull(),
}, (table) => ({
  activeEmailIndex: index("idx_email_suppressions_active_email").on(table.isActive, table.email),
}));

export type EmailSuppression = typeof emailSuppressions.$inferSelect;
export type InsertEmailSuppression = typeof emailSuppressions.$inferInsert;

// ============================================================================
// LexAI Support Cases — internal workflow queue for LexAI monitoring/support
// ============================================================================

export const lexaiSupportCases = sqliteTable("lexai_support_cases", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull().unique(),
  status: text("status").default("open").notNull(),
  priority: text("priority").default("normal").notNull(),
  assignedToUserId: integer("assignedToUserId"),
  assignedByUserId: integer("assignedByUserId"),
  lastMessageAt: text("lastMessageAt"),
  lastReviewedAt: text("lastReviewedAt"),
  resolvedAt: text("resolvedAt"),
  resolvedByUserId: integer("resolvedByUserId"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
});

export type LexaiSupportCase = typeof lexaiSupportCases.$inferSelect;
export type InsertLexaiSupportCase = typeof lexaiSupportCases.$inferInsert;

export const lexaiSupportNotes = sqliteTable("lexai_support_notes", {
  id: int("id").primaryKey({ autoIncrement: true }),
  caseId: integer("caseId").notNull(),
  authorUserId: integer("authorUserId").notNull(),
  noteType: text("noteType").default("note").notNull(),
  content: text("content").notNull(),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
});

export type LexaiSupportNote = typeof lexaiSupportNotes.$inferSelect;
export type InsertLexaiSupportNote = typeof lexaiSupportNotes.$inferInsert;

// ============================================================================
// Staff Notifications (Admin/Staff inbox — separate from student notifications)
// ============================================================================

export const staffNotifications = sqliteTable("staff_notifications", {
  id: int("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  eventType: text("eventType").notNull(),
  titleEn: text("titleEn").notNull(),
  titleAr: text("titleAr").notNull(),
  contentEn: text("contentEn"),
  contentAr: text("contentAr"),
  actionUrl: text("actionUrl"),
  metadata: text("metadata"), // JSON
  isRead: integer("isRead", { mode: 'boolean' }).default(false).notNull(),
  dedupeKey: text("dedupe_key"),
  createdAt: text("createdAt").default(sql`(datetime('now'))`).notNull(),
  archivedAt: text("archivedAt"),
  archiveReason: text("archiveReason"),
  archiveBatchKey: text("archiveBatchKey"),
}, (table) => ({
  userDedupeUnique: unique("uq_staff_notifications_user_dedupe_key").on(table.userId, table.dedupeKey),
  eventActionCreatedIdx: index("idx_staff_notif_event_action_created")
    .on(table.eventType, table.actionUrl, table.createdAt),
  userCreatedIdx: index("idx_staff_notif_user_created")
    .on(table.userId, table.createdAt),
  activeBadgeIdx: index("idx_staff_notif_active_badges")
    .on(table.userId, table.isRead, table.archivedAt, table.actionUrl),
  archiveCandidateIdx: index("idx_staff_notif_archive_candidates")
    .on(table.eventType, table.archivedAt, table.createdAt, table.id),
  archiveBatchIdx: index("idx_staff_notif_archive_batch")
    .on(table.archiveBatchKey, table.id),
  archiveHistoryIdx: index("idx_staff_notif_archive_history")
    .on(table.userId, table.archivedAt, table.id),
}));

export type StaffNotification = typeof staffNotifications.$inferSelect;
export type InsertStaffNotification = typeof staffNotifications.$inferInsert;

// ============================================================================
// Admin Settings (key-value store for site-wide config)
// ============================================================================

export const adminSettings = sqliteTable("admin_settings", {
  id: int("id").primaryKey({ autoIncrement: true }),
  settingKey: text("settingKey").notNull().unique(),
  settingValue: text("settingValue"),
  updatedAt: text("updatedAt").default(sql`(datetime('now'))`).notNull(),
});

export type AdminSetting = typeof adminSettings.$inferSelect;
export type InsertAdminSetting = typeof adminSettings.$inferInsert;

// ============================================================================
// Staff Monitoring Tables
// ============================================================================

/**
 * Staff Action Logs table - tracks significant actions performed by staff members.
 */
export const staffActionLogs = sqliteTable("staffActionLogs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  staffUserId: integer("staffUserId").notNull().references(() => users.id),
  actionType: text("actionType").notNull(), // e.g., 'KEY_GENERATED', 'USER_ROLE_CHANGED'
  resourceType: text("resourceType"), // e.g., 'packageKey', 'user'
  resourceId: integer("resourceId"),
  details: text("details"), // JSON blob for additional context
  ipAddress: text("ipAddress"),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull().default(sql`(strftime('%s', 'now'))`),
});

export type StaffActionLog = typeof staffActionLogs.$inferSelect;
export type InsertStaffActionLog = typeof staffActionLogs.$inferInsert;

/**
 * Staff Sessions table - tracks staff member login/logout events and session durations.
 */
export const staffSessions = sqliteTable("staffSessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  staffUserId: integer("staffUserId").notNull().references(() => users.id),
  sessionKey: text("sessionKey"),
  loginAt: integer("loginAt", { mode: "timestamp" }).notNull(),
  logoutAt: integer("logoutAt", { mode: "timestamp" }),
  endedAt: integer("endedAt", { mode: "timestamp" }),
  lastInteractionAt: integer("lastInteractionAt", { mode: "timestamp" }),
  hardExpiresAt: integer("hardExpiresAt", { mode: "timestamp" }),
  endReason: text("endReason"),
  durationSeconds: integer("durationSeconds"),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull().default(sql`(strftime('%s', 'now'))`),
});

export type StaffSession = typeof staffSessions.$inferSelect;
export type InsertStaffSession = typeof staffSessions.$inferInsert;

export const staffWorkSchedules = sqliteTable("staffWorkSchedules", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  staffUserId: integer("staffUserId").notNull().references(() => users.id).unique(),
  timezone: text("timezone").notNull().default("Asia/Amman"),
  workDays: text("workDays").notNull().default("[0,1,2,3,4]"),
  startTime: text("startTime").notNull().default("09:00"),
  endTime: text("endTime").notNull().default("17:00"),
  graceMinutes: integer("graceMinutes").notNull().default(15),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull().default(sql`(strftime('%s', 'now'))`),
});

export type StaffWorkSchedule = typeof staffWorkSchedules.$inferSelect;
export type InsertStaffWorkSchedule = typeof staffWorkSchedules.$inferInsert;

export const staffDailyAggregates = sqliteTable("staffDailyAggregates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  localDate: text("localDate").notNull(),
  timezone: text("timezone").notNull(),
  actionCount: integer("actionCount").notNull().default(0),
  sessionCount: integer("sessionCount").notNull().default(0),
  activeSeconds: integer("activeSeconds").notNull().default(0),
  timeoutCount: integer("timeoutCount").notNull().default(0),
  exceptionCount: integer("exceptionCount").notNull().default(0),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull().default(sql`(strftime('%s', 'now'))`),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull().default(sql`(strftime('%s', 'now'))`),
}, (table) => ({
  dateTimezoneUnique: unique().on(table.localDate, table.timezone),
}));

// ============================================================================
// Staff Performance Management (Phase 1A, feature-flagged)
// ============================================================================

export const staffPerformanceMonthlyPlans = sqliteTable("staff_performance_monthly_plans", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  staffUserId: integer("staff_user_id").notNull().references(() => users.id),
  month: text("month").notNull(),
  title: text("title").notNull(),
  summary: text("summary"),
  expectedOutcomes: text("expected_outcomes"),
  status: text("status").notNull().default("draft"),
  version: integer("version").notNull().default(1),
  // Signed actor context id: users/staff are positive; full admins are negative.
  createdByUserId: integer("created_by_user_id").notNull(),
  submittedAt: text("submitted_at"),
  reviewedAt: text("reviewed_at"),
  lockedAt: text("locked_at"),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
}, (table) => ({
  uniqueStaffMonth: unique("ux_staff_performance_monthly_plan_staff_month").on(table.staffUserId, table.month),
}));

export type StaffPerformanceMonthlyPlan = typeof staffPerformanceMonthlyPlans.$inferSelect;
export type InsertStaffPerformanceMonthlyPlan = typeof staffPerformanceMonthlyPlans.$inferInsert;

export const staffPerformanceGoals = sqliteTable("staff_performance_goals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  planId: integer("plan_id").notNull().references(() => staffPerformanceMonthlyPlans.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  expectedResult: text("expected_result").notNull(),
  weight: integer("weight").notNull().default(0),
  sortOrder: integer("sort_order").notNull().default(0),
  // Signed actor context id: users/staff are positive; full admins are negative.
  createdByUserId: integer("created_by_user_id").notNull(),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
});

export type StaffPerformanceGoal = typeof staffPerformanceGoals.$inferSelect;
export type InsertStaffPerformanceGoal = typeof staffPerformanceGoals.$inferInsert;

export const staffPerformanceDailyLogs = sqliteTable("staff_performance_daily_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  staffUserId: integer("staff_user_id").notNull().references(() => users.id),
  localDate: text("local_date").notNull(),
  timezone: text("timezone").notNull().default("Asia/Amman"),
  status: text("status").notNull().default("draft"),
  endSummary: text("end_summary"),
  employeeNotes: text("employee_notes"),
  managerFeedback: text("manager_feedback"),
  version: integer("version").notNull().default(1),
  submittedAt: text("submitted_at"),
  reviewedAt: text("reviewed_at"),
  lockedAt: text("locked_at"),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
}, (table) => ({
  uniqueStaffDate: unique("ux_staff_performance_daily_log_staff_date").on(table.staffUserId, table.localDate),
}));

export type StaffPerformanceDailyLog = typeof staffPerformanceDailyLogs.$inferSelect;
export type InsertStaffPerformanceDailyLog = typeof staffPerformanceDailyLogs.$inferInsert;

export const staffPerformanceDailyTasks = sqliteTable("staff_performance_daily_tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  dailyLogId: integer("daily_log_id").notNull().references(() => staffPerformanceDailyLogs.id, { onDelete: "cascade" }),
  monthlyGoalId: integer("monthly_goal_id").references(() => staffPerformanceGoals.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  expectedOutput: text("expected_output").notNull(),
  actualOutput: text("actual_output"),
  completed: integer("completed", { mode: "boolean" }).notNull().default(false),
  notes: text("notes"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
});

export type StaffPerformanceDailyTask = typeof staffPerformanceDailyTasks.$inferSelect;
export type InsertStaffPerformanceDailyTask = typeof staffPerformanceDailyTasks.$inferInsert;

export const staffPerformanceWeeklyReports = sqliteTable("staff_performance_weekly_reports", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  staffUserId: integer("staff_user_id").notNull().references(() => users.id),
  weekStart: text("week_start").notNull(),
  weekEnd: text("week_end").notNull(),
  timezone: text("timezone").notNull().default("Asia/Amman"),
  status: text("status").notNull().default("draft"),
  outputs: text("outputs"),
  achievementPercent: integer("achievement_percent"),
  complaints: text("complaints"),
  suggestions: text("suggestions"),
  blockers: text("blockers"),
  trainingNeeds: text("training_needs"),
  toolNeeds: text("tool_needs"),
  managerFeedback: text("manager_feedback"),
  version: integer("version").notNull().default(1),
  submittedAt: text("submitted_at"),
  reviewedAt: text("reviewed_at"),
  lockedAt: text("locked_at"),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
}, (table) => ({
  uniqueStaffWeek: unique("ux_staff_performance_weekly_report_staff_week").on(table.staffUserId, table.weekStart),
}));

export type StaffPerformanceWeeklyReport = typeof staffPerformanceWeeklyReports.$inferSelect;
export type InsertStaffPerformanceWeeklyReport = typeof staffPerformanceWeeklyReports.$inferInsert;

export const staffPerformanceAuditLogs = sqliteTable("staff_performance_audit_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  entityType: text("entity_type").notNull(),
  entityId: integer("entity_id").notNull(),
  staffUserId: integer("staff_user_id").notNull().references(() => users.id),
  // Signed actor context id: users/staff are positive; full admins are negative.
  actorUserId: integer("actor_user_id").notNull(),
  action: text("action").notNull(),
  fromStatus: text("from_status"),
  toStatus: text("to_status"),
  details: text("details"),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
});

export type StaffPerformanceAuditLog = typeof staffPerformanceAuditLogs.$inferSelect;
export type InsertStaffPerformanceAuditLog = typeof staffPerformanceAuditLogs.$inferInsert;

// ============================================================================
// Student Surveys (Phase 2A, feature-flagged)
// ============================================================================

export const studentSurveys = sqliteTable("student_surveys", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  description: text("description"),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(false),
  isRequired: integer("is_required", { mode: "boolean" }).notNull().default(true),
  maxPostponements: integer("max_postponements").notNull().default(2),
  postponeHours: integer("postpone_hours").notNull().default(24),
  blockAfterHours: integer("block_after_hours").notNull().default(72),
  // Signed actor context id: users/staff are positive; full admins are negative.
  createdByUserId: integer("created_by_user_id").notNull(),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
});

export type StudentSurvey = typeof studentSurveys.$inferSelect;
export type InsertStudentSurvey = typeof studentSurveys.$inferInsert;

export const studentSurveyQuestions = sqliteTable("student_survey_questions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  surveyId: integer("survey_id").notNull().references(() => studentSurveys.id, { onDelete: "cascade" }),
  questionText: text("question_text").notNull(),
  questionType: text("question_type").notNull(),
  isRequired: integer("is_required", { mode: "boolean" }).notNull().default(true),
  optionsJson: text("options_json"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
});

export type StudentSurveyQuestion = typeof studentSurveyQuestions.$inferSelect;
export type InsertStudentSurveyQuestion = typeof studentSurveyQuestions.$inferInsert;

export const studentSurveyAssignments = sqliteTable("student_survey_assignments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  surveyId: integer("survey_id").notNull().references(() => studentSurveys.id, { onDelete: "cascade" }),
  userId: integer("user_id").notNull().references(() => users.id),
  status: text("status").notNull().default("pending"),
  dueAt: text("due_at").notNull(),
  blockAt: text("block_at").notNull(),
  postponementsUsed: integer("postponements_used").notNull().default(0),
  lastPostponedAt: text("last_postponed_at"),
  submittedAt: text("submitted_at"),
  // NULL for assignments created before automated reminders were introduced.
  // This is intentional: deployment must not start a catch-up campaign.
  notificationScheduleStartedAt: text("notification_schedule_started_at"),
  nextNotificationAt: text("next_notification_at"),
  lastNotificationAt: text("last_notification_at"),
  lastNotificationStage: text("last_notification_stage"),
  notificationCount: integer("notification_count").notNull().default(0),
  // Signed actor context id: users/staff are positive; full admins are negative.
  createdByUserId: integer("created_by_user_id").notNull(),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
}, (table) => ({
  uniqueSurveyUser: unique("ux_student_survey_assignment_survey_user").on(table.surveyId, table.userId),
  notificationDueIdx: index("idx_student_survey_assignments_notification_due").on(table.nextNotificationAt, table.status),
}));

export type StudentSurveyAssignment = typeof studentSurveyAssignments.$inferSelect;
export type InsertStudentSurveyAssignment = typeof studentSurveyAssignments.$inferInsert;

export const studentSurveyAnswers = sqliteTable("student_survey_answers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  assignmentId: integer("assignment_id").notNull().references(() => studentSurveyAssignments.id, { onDelete: "cascade" }),
  questionId: integer("question_id").notNull().references(() => studentSurveyQuestions.id, { onDelete: "cascade" }),
  answerText: text("answer_text"),
  answerJson: text("answer_json"),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at").notNull().default(sql`(datetime('now'))`),
}, (table) => ({
  uniqueAssignmentQuestion: unique("ux_student_survey_answer_assignment_question").on(table.assignmentId, table.questionId),
}));

export type StudentSurveyAnswer = typeof studentSurveyAnswers.$inferSelect;
export type InsertStudentSurveyAnswer = typeof studentSurveyAnswers.$inferInsert;

export const studentSurveyAuditLogs = sqliteTable("student_survey_audit_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  entityType: text("entity_type").notNull(),
  entityId: integer("entity_id").notNull(),
  surveyId: integer("survey_id").references(() => studentSurveys.id),
  userId: integer("user_id").references(() => users.id),
  // Signed actor context id: users/staff are positive; full admins are negative.
  actorUserId: integer("actor_user_id").notNull(),
  action: text("action").notNull(),
  fromStatus: text("from_status"),
  toStatus: text("to_status"),
  details: text("details"),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
});

export type StudentSurveyAuditLog = typeof studentSurveyAuditLogs.$inferSelect;
export type InsertStudentSurveyAuditLog = typeof studentSurveyAuditLogs.$inferInsert;

// ============================================
// Relations for Staff Monitoring
// ============================================

export const staffActionLogsRelations = relations(staffActionLogs, ({ one }) => ({
  staffUser: one(users, {
    fields: [staffActionLogs.staffUserId],
    references: [users.id],
  }),
}));

export const staffSessionsRelations = relations(staffSessions, ({ one }) => ({
  staffUser: one(users, {
    fields: [staffSessions.staffUserId],
    references: [users.id],
  }),
}));

// Opt-in staff support email state. UI task types never control delivery dedupe.
export const supportEmailControl = sqliteTable('support_email_control', {
  id: integer('id').primaryKey(),
  mode: text('mode', { enum: ['off','shadow','enforce','rollback'] }).notNull().default('off'),
  allConversations: integer('all_conversations').notNull().default(0),
  providerVerified: integer('provider_verified').notNull().default(0),
  activatedAt: text('activated_at'),
}, table => [check('support_email_control_singleton', sql`${table.id}=1`),
  check('support_email_control_mode', sql`${table.mode} IN ('off','shadow','enforce','rollback')`),
  check('support_email_control_all', sql`${table.allConversations} IN (0,1)`),
  check('support_email_control_verified', sql`${table.providerVerified} IN (0,1)`)]);

export const supportEmailCohort = sqliteTable('support_email_cohort', {
  conversationId: integer('conversation_id').primaryKey().references(() => supportConversations.id),
});

export const supportEmailSessions = sqliteTable('support_email_sessions', {
  conversationId: integer('conversation_id').primaryKey().references(() => supportConversations.id),
  generation: integer('generation').notNull().default(1),
  lastActivityAt: text('last_activity_at').notNull(),
  latestClientId: integer('latest_client_id').notNull().default(0),
  latestHumanId: integer('latest_human_id').notNull().default(0),
  escalationVersion: integer('escalation_version').notNull().default(0),
  closed: integer('closed').notNull().default(0),
  overdueAt: text('overdue_at'),
  overdueGeneration: integer('overdue_generation'),
}, table => [index('idx_support_email_overdue').on(table.overdueAt, table.conversationId).where(sql`${table.overdueAt} IS NOT NULL`)]);

export const supportEmailEvents = sqliteTable('support_email_events', {
  eventKey: text('event_key').primaryKey(),
  conversationId: integer('conversation_id').notNull().references(() => supportConversations.id),
  generation: integer('generation').notNull(),
  sourceMessageId: integer('source_message_id'),
  escalationVersion: integer('escalation_version').notNull().default(0),
  eventType: text('event_type').notNull(),
  state: text('state').notNull(),
  dueAt: text('due_at').notNull(),
  createdAt: text('created_at').notNull(),
  dispatchAlertKey: text('dispatch_alert_key'),
  outcome: text('outcome'),
}, table => [index('idx_support_email_events_due').on(table.state, table.dueAt, table.eventKey),
  index('idx_support_email_events_conversation').on(table.conversationId, table.eventType, table.escalationVersion),
  check('support_email_event_type', sql`${table.eventType} IN ('new_support_message','human_escalation','support_unanswered')`),
  check('support_email_event_state', sql`${table.state} IN ('evaluating','handled','ignored')`)]);

export const supportEmailAlerts = sqliteTable('support_email_alerts', {
  alertKey: text('alert_key').primaryKey(),
  reservationToken: text('reservation_token').notNull(),
});

export const supportEmailDispatches = sqliteTable('support_email_dispatches', {
  id: text('id').primaryKey(),
  alertKey: text('alert_key').notNull(),
  conversationId: integer('conversation_id').notNull().references(() => supportConversations.id),
  generation: integer('generation').notNull(),
  eventType: text('event_type').notNull(),
  coveredClientId: integer('covered_client_id').notNull(),
  humanIdAtQueue: integer('human_id_at_queue').notNull(),
  toEmail: text('to_email').notNull(),
  recipientsJson: text('recipients_json').notNull(),
  subject: text('subject').notNull(),
  bodyText: text('body_text').notNull(),
  bodyHtml: text('body_html').notNull(),
  providerConfig: text('provider_config').notNull(),
  providerIdempotency: integer('provider_idempotency').notNull().default(0),
  recipientCount: integer('recipient_count').notNull(),
  state: text('state').notNull(),
  nextAttemptAt: text('next_attempt_at').notNull(),
  leaseToken: text('lease_token'),
  attempts: integer('attempts').notNull().default(0),
  firstAttemptAt: text('first_attempt_at'),
  providerClientReference: text('provider_client_reference').notNull().unique(),
  providerRequestId: text('provider_request_id'),
  acceptedAt: text('accepted_at'),
  reason: text('reason'),
  createdAt: text('created_at').notNull(),
}, table => [index('idx_support_email_dispatch_due').on(table.state, table.nextAttemptAt, table.id),
  index('idx_support_email_dispatch_alert').on(table.alertKey, table.state, table.nextAttemptAt, table.id),
  index('idx_support_email_dispatch_conversation').on(table.conversationId, table.generation, table.eventType),
  check('support_email_dispatch_idempotency', sql`${table.providerIdempotency} IN (0,1)`),
  check('support_email_dispatch_state', sql`${table.state} IN ('shadow','pending','sending','accepted','review','skipped','failed')`)]);
