import { CURRENT_TERMS_VERSION } from "./legal";
import { LEGAL_VERSION_LINKS } from "./legalDocumentVersions";
import { ACADEMY_COUNTRY_AR, ACADEMY_COUNTRY_EN } from "./academyLocale";
import { isLikelyValidEmail, normalizeEmailAddress } from "./emailValidation";

export const POLICY_UPDATE_EMAIL_EVENT = "policy_update_notice";
export const POLICY_UPDATE_CAMPAIGN = `policy-update:${CURRENT_TERMS_VERSION}`;

/** Same bilingual notice for every customer; never embed customer identifiers,
 * tokens, acceptance links, or recipient lists in the message. */
export function buildPolicyUpdateNotice() {
  const links = LEGAL_VERSION_LINKS[CURRENT_TERMS_VERSION];
  const termsUrl = `https://xflexacademy.com${links.terms}`;
  const refundUrl = `https://xflexacademy.com${links.refund}`;
  const loginUrl = "https://xflexacademy.com/login";
  const subject =
    "تحديث سياسات XFlex Academy — مطلوب موافقتك عند تسجيل الدخول | Policies updated";
  const ar = [
    "مرحبًا،",
    `حدّثنا الشروط والأحكام وسياسة الاشتراك والاسترداد إلى النسخة ${CURRENT_TERMS_VERSION}.`,
    "تشمل التحديثات قواعد حماية سير التعليم والمحاضرات المباشرة، وإجراءات التعامل مع السلوك المعطّل، وأثر ذلك على الاشتراك والاسترداد. تظل الأسئلة التعليمية والنقد المحترم والشكاوى بحسن نية مسموحة، مع الحفاظ على الحقوق الإلزامية للمستهلك.",
    "عند تسجيل الدخول القادم، إذا لم تكن قد وافقت على النسخة المحدّثة بالفعل، سيُطلب منك قراءة المستندين والموافقة عليهما صراحةً قبل متابعة استخدام خدمات حسابك. لن يُعتبر استلام هذا البريد أو فتح الروابط أو تسجيل الدخول موافقة. لن تُسجل الموافقة إلا بعد اختيار مربع الموافقة والضغط على زر القبول داخل الموقع.",
    `الشروط والأحكام: ${termsUrl}`,
    `سياسة الاشتراك والاسترداد: ${refundUrl}`,
    `تسجيل الدخول: ${loginUrl}`,
    "إذا كنت لا توافق أو لديك استفسار، يمكنك التواصل مع support@xflexacademy.com.",
    `فريق XFlex Academy — ${ACADEMY_COUNTRY_AR}`,
  ];
  const en = [
    "Hello,",
    `We have updated our Terms & Conditions and Subscription & Refund Policy to version ${CURRENT_TERMS_VERSION}.`,
    "The update covers conduct during learning and live lessons, measures for disruptive behavior, and their effect on subscriptions and refunds. Educational questions, respectful criticism, and good-faith complaints remain allowed, with mandatory consumer rights preserved.",
    "At your next sign-in, if you have not already accepted the updated version, you must read and explicitly accept both documents before continuing to use your account services. Receiving this email, opening a link, or signing in does not constitute acceptance. Acceptance is recorded only when you select the consent checkbox and press the acceptance button on the website.",
    `Terms & Conditions: ${termsUrl}`,
    `Subscription & Refund Policy: ${refundUrl}`,
    `Sign in: ${loginUrl}`,
    "If you do not agree or have questions, contact support@xflexacademy.com.",
    `XFlex Academy team — ${ACADEMY_COUNTRY_EN}`,
  ];
  const escape = (value: string) =>
    value
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const section = (lines: string[], language: "ar" | "en") =>
    `<section lang="${language}" dir="${language === "ar" ? "rtl" : "ltr"}">${lines.map(line => `<p>${escape(line).replace(/https:\/\/xflexacademy\.com\/[^\s<]+/g, url => `<a href="${url}">${url}</a>`)}</p>`).join("")}</section>`;
  return {
    subject,
    text: [...ar, "---", ...en].join("\n\n"),
    html: `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="font-family:Arial,sans-serif;line-height:1.8;max-width:680px;margin:auto;padding:20px;overflow-wrap:anywhere">${section(ar, "ar")}<hr>${section(en, "en")}</body></html>`,
    termsUrl,
    refundUrl,
    loginUrl,
  };
}

export type PolicyNoticeAccount = {
  id: number;
  email: string;
  isStaff: boolean | number;
  loginBlockedAt?: string | null;
};

export function planPolicyUpdateRecipients(
  accounts: PolicyNoticeAccount[],
  excludedStaffEmails: string[] = []
) {
  if (accounts.length > 10_000)
    throw new Error("Policy notice audience exceeds reviewed limit");
  const excluded = new Set(excludedStaffEmails.map(normalizeEmailAddress));
  for (const account of accounts)
    if (account.isStaff) excluded.add(normalizeEmailAddress(account.email));
  const recipients = new Map<string, { userId: number; email: string }>();
  const skipped = { staff: 0, disabled: 0, invalid: 0, duplicate: 0 };
  for (const account of [...accounts].sort((a, b) => a.id - b.id)) {
    const email = normalizeEmailAddress(account.email);
    if (account.isStaff || excluded.has(email)) {
      skipped.staff++;
      continue;
    }
    if (account.loginBlockedAt) {
      skipped.disabled++;
      continue;
    }
    if (
      !Number.isSafeInteger(account.id) ||
      account.id <= 0 ||
      !isLikelyValidEmail(email)
    ) {
      skipped.invalid++;
      continue;
    }
    if (recipients.has(email)) {
      skipped.duplicate++;
      continue;
    }
    recipients.set(email, { userId: account.id, email });
  }
  return { recipients: [...recipients.values()], skipped };
}
