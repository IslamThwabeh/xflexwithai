/**
 * Environment variables configuration
 * Supports both Node.js and Cloudflare Workers
 */

const getWorkerEnv = () =>
  (globalThis as { ENV?: Record<string, string> }).ENV ?? {};

const getEnvVar = (name: string, fallback = "") =>
  process.env[name] ?? getWorkerEnv()[name] ?? fallback;

export const ENV = {
  // Emergency reporting rollback: leave support access intact, suppress cash
  // figures and avoid the new reads until the cause has been reviewed.
  get clientPaymentSummariesEnabled() {
    return (
      getEnvVar("CLIENT_PAYMENT_SUMMARIES_ENABLED", "true")
        .trim()
        .toLowerCase() !== "false"
    );
  },
  get appId() {
    return getEnvVar("VITE_APP_ID", "xflex-trading-academy");
  },
  get openaiApiKey() {
    return getEnvVar("OPENAI_API_KEY", "");
  },
  // LexAI changes must not silently change support/broker/parser model policy.
  get lexaiModel() {
    return getEnvVar("LEXAI_MODEL", "gpt-6-luna");
  },
  get lexaiImageDetail(): "low" | "high" {
    return getEnvVar("LEXAI_IMAGE_DETAIL", "low") === "high" ? "high" : "low";
  },
  // Owner confirmed five smallest broker quote points, not USD5 per ounce.
  get lexaiGoldUnit(): "broker_point" {
    return "broker_point";
  },
  get cookieSecret() {
    return getEnvVar("JWT_SECRET", "");
  },
  get jwtSecret() {
    return getEnvVar("JWT_SECRET", "");
  },
  get databaseUrl() {
    return getEnvVar("DATABASE_URL", "");
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },

  // Cloudflare specific
  get r2BucketUrl() {
    return getEnvVar("R2_PUBLIC_URL", "https://videos.xflexacademy.com");
  },
  get r2BucketName() {
    return getEnvVar("R2_BUCKET_NAME", "xflexwithai-videos");
  },

  // Optional Forge API fallback (legacy storage proxy)
  get forgeApiUrl() {
    return getEnvVar("BUILT_IN_FORGE_API_URL", "");
  },
  get forgeApiKey() {
    return getEnvVar("BUILT_IN_FORGE_API_KEY", "");
  },

  // Email / OTP auth
  get emailProvider() {
    // "auto" | "mailchannels" | "resend" | "zeptomail"
    return getEnvVar("EMAIL_PROVIDER", "auto");
  },
  get emailFrom() {
    return getEnvVar("EMAIL_FROM", "");
  },
  get emailFromName() {
    return getEnvVar("EMAIL_FROM_NAME", "");
  },
  get recommendationEmailTo() {
    return getEnvVar("RECOMMENDATION_EMAIL_TO", "support@xflexacademy.com");
  },
  get siteUrl() {
    return getEnvVar(
      "SITE_URL",
      getEnvVar("PUBLIC_SITE_URL", "https://xflexacademy.com")
    );
  },
  get businessPostalAddress() {
    return getEnvVar(
      "BUSINESS_POSTAL_ADDRESS",
      "XFlex Trading Academy, Dubai, United Arab Emirates"
    );
  },
  get packageLiveDeploymentEnabled() {
    return (
      getEnvVar("PACKAGE_LIVE_DEPLOYMENT_ENABLED", "false")
        .trim()
        .toLowerCase() === "true"
    );
  },
  get emailUnsubscribeSecret() {
    return getEnvVar("EMAIL_UNSUBSCRIBE_SECRET", getEnvVar("JWT_SECRET", ""));
  },
  get resendApiKey() {
    return getEnvVar("RESEND_API_KEY", "");
  },

  // ZeptoMail
  get zeptoMailToken() {
    return getEnvVar("ZEPTOMAIL_TOKEN", "");
  },
  get zeptoMailApiUrl() {
    return getEnvVar(
      "ZEPTOMAIL_API_URL",
      "https://api.zeptomail.com/v1.1/email"
    );
  },
  get zeptoMailWebhookSecret() {
    return getEnvVar("ZEPTOMAIL_WEBHOOK_SECRET", "");
  },
};
