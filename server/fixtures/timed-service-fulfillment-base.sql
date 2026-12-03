-- Production DDL captured November 2026, users refreshed 2026-12-03. Tests seed synthetic rows only.
CREATE TABLE `courses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`titleEn` text(255) NOT NULL,
	`titleAr` text(255) NOT NULL,
	`descriptionEn` text NOT NULL,
	`descriptionAr` text NOT NULL,
	`thumbnailUrl` text,
	`price` integer DEFAULT 0 NOT NULL,
	`currency` text(3) DEFAULT 'USD' NOT NULL,
	`isPublished` integer DEFAULT 0 NOT NULL,
	`level` text(20) DEFAULT 'beginner' NOT NULL,
	`duration` integer,
	`createdAt` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	`updatedAt` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL
, stageNumber INTEGER DEFAULT 0, introVideoUrl TEXT, hasPdf INTEGER DEFAULT 0, hasIntroVideo INTEGER DEFAULT 0, pdfUrl TEXT);

CREATE TABLE `enrollments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`userId` integer NOT NULL,
	`courseId` integer NOT NULL,
	`enrolledAt` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	`lastAccessed` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	`progressPercentage` integer DEFAULT 0 NOT NULL,
	`completedEpisodes` integer DEFAULT 0 NOT NULL,
	`completedAt` text,
	`paymentStatus` text(20) DEFAULT 'pending' NOT NULL,
	`paymentAmount` integer,
	`paymentCurrency` text(3) DEFAULT 'USD',
	`isSubscriptionActive` integer DEFAULT 1 NOT NULL,
	`subscriptionStartDate` text,
	`subscriptionEndDate` text,
	`registrationKeyId` integer,
	`activatedViaKey` integer DEFAULT 0 NOT NULL
, isAdminSkipped INTEGER DEFAULT 0);

CREATE TABLE `lexaiSubscriptions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`userId` integer NOT NULL,
	`isActive` integer DEFAULT 1 NOT NULL,
	`startDate` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	`endDate` text NOT NULL,
	`autoRenew` integer DEFAULT 1 NOT NULL,
	`paymentStatus` text(20) DEFAULT 'pending' NOT NULL,
	`paymentAmount` integer NOT NULL,
	`paymentCurrency` text(3) DEFAULT 'USD' NOT NULL,
	`messagesUsed` integer DEFAULT 0 NOT NULL,
	`messagesLimit` integer DEFAULT 100 NOT NULL,
	`createdAt` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	`updatedAt` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL
, isPaused INTEGER DEFAULT 0 NOT NULL, pausedAt TEXT, pausedReason TEXT, pausedRemainingDays INTEGER, isPendingActivation INTEGER DEFAULT 0 NOT NULL, studentActivatedAt TEXT, maxActivationDate TEXT, frozenUntil TEXT, activationReason TEXT, activationProcessedAt TEXT, courseWaivedByPolicy INTEGER NOT NULL DEFAULT 0, brokerWaivedByPolicy INTEGER NOT NULL DEFAULT 0);

CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text(320) NOT NULL,
	`passwordHash` text(255) NOT NULL,
	`name` text,
	`phone` text(20),
	`emailVerified` integer DEFAULT 0 NOT NULL,
	`createdAt` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	`updatedAt` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	`lastSignedIn` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	`telegram_user_id` text,
	`user_type` text(20) DEFAULT 'web'
, city TEXT, country TEXT, loginSecurityMode TEXT NOT NULL DEFAULT 'password_or_otp', points_balance INTEGER NOT NULL DEFAULT 0, lastActiveAt TEXT, notificationPrefs TEXT DEFAULT '{}', isStaff INTEGER DEFAULT 0 NOT NULL, referralCode TEXT, brokerOnboardingComplete INTEGER DEFAULT 0, staffNotificationPrefs TEXT DEFAULT '{}', lastInteractiveAt TEXT, firstPackageActivatedAt TEXT, login_blocked_at TEXT, login_blocked_reason TEXT, login_blocked_by_type TEXT, login_blocked_by_id INTEGER, publicSupportName TEXT);

CREATE TABLE recommendationSubscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId INTEGER NOT NULL,
  registrationKeyId INTEGER,
  isActive INTEGER NOT NULL DEFAULT 1,
  startDate TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  endDate TEXT NOT NULL,
  paymentStatus TEXT NOT NULL DEFAULT 'key',
  paymentAmount INTEGER NOT NULL DEFAULT 100,
  paymentCurrency TEXT NOT NULL DEFAULT 'USD',
  createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
, isPaused INTEGER DEFAULT 0 NOT NULL, pausedAt TEXT, pausedReason TEXT, pausedRemainingDays INTEGER, isPendingActivation INTEGER DEFAULT 0 NOT NULL, studentActivatedAt TEXT, maxActivationDate TEXT, frozenUntil TEXT, activationReason TEXT, activationProcessedAt TEXT, courseWaivedByPolicy INTEGER NOT NULL DEFAULT 0, brokerWaivedByPolicy INTEGER NOT NULL DEFAULT 0);

CREATE TABLE packages (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, nameEn TEXT NOT NULL, nameAr TEXT NOT NULL, descriptionEn TEXT, descriptionAr TEXT, price INTEGER NOT NULL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'USD', renewalPrice INTEGER DEFAULT 0, renewalPeriodDays INTEGER DEFAULT 0, renewalDescription TEXT, includesLexai INTEGER NOT NULL DEFAULT 0, includesRecommendations INTEGER NOT NULL DEFAULT 0, includesSupport INTEGER NOT NULL DEFAULT 0, includesPdf INTEGER NOT NULL DEFAULT 0, durationDays INTEGER DEFAULT 0, isLifetime INTEGER NOT NULL DEFAULT 1, isPublished INTEGER NOT NULL DEFAULT 0, displayOrder INTEGER NOT NULL DEFAULT 0, thumbnailUrl TEXT, createdAt TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL, updatedAt TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL, upgradePrice INTEGER DEFAULT 0, packageType TEXT NOT NULL DEFAULT 'standard');

CREATE TABLE packageCourses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  packageId INTEGER NOT NULL,
  courseId INTEGER NOT NULL,
  displayOrder INTEGER NOT NULL DEFAULT 0,
  UNIQUE(packageId, courseId)
);

CREATE TABLE packageSubscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId INTEGER NOT NULL,
  packageId INTEGER NOT NULL,
  orderId INTEGER,
  isActive INTEGER NOT NULL DEFAULT 1,
  startDate TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
  endDate TEXT,
  renewalDueDate TEXT,
  autoRenew INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updatedAt TEXT DEFAULT CURRENT_TIMESTAMP NOT NULL
, upgradedFromPackageId INTEGER, upgradedAt TEXT);

CREATE TABLE admin_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  settingKey TEXT NOT NULL UNIQUE,
  settingValue TEXT,
  updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
);