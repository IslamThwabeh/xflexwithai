import { sendEmail, sendStaffBccBatch, type EmailAuditInput, type StaffBccBatchRecipient } from "./email";
import { buildUnsubscribeUrl, getBusinessPostalAddress, isSuppressibleEmailCategory } from "./emailPreferences";
import { ENV } from "./env";
import { logger } from "./logger";

const BRAND = "XFlex Trading Academy";

function wrapHtml(body: string, complianceFooterHtml = "") {
  return `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f7;font-family:Arial,sans-serif;">
<div style="max-width:560px;margin:24px auto;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06);">
  <div style="background:linear-gradient(135deg,#059669,#0d9488);padding:28px 24px;text-align:center;">
    <h1 style="margin:0;color:#fff;font-size:22px;">${BRAND}</h1>
  </div>
  <div style="padding:28px 24px;">
    ${body}
  </div>
  <div style="padding:16px 24px;background:#f9fafb;text-align:center;font-size:12px;color:#9ca3af;">
    ${complianceFooterHtml}
    &copy; ${new Date().getFullYear()} ${BRAND}. All rights reserved.
  </div>
</div>
</body></html>`;
}

async function buildBrandedEmailPayload(to: string, subject: string, bodyHtml: string, audit?: EmailAuditInput) {
  let unsubscribeUrl: string | null = null;
  if (isSuppressibleEmailCategory(audit?.category)) {
    unsubscribeUrl = await buildUnsubscribeUrl(
      to,
      audit!.category as "service_lifecycle" | "marketing",
    );
  }
  const complianceFooterHtml = `
    <div style="margin-bottom:10px;line-height:1.6;color:#6b7280;">
      ${escapeHtml(getBusinessPostalAddress())}
    </div>
    ${unsubscribeUrl ? `
      <div style="margin-bottom:10px;line-height:1.6;color:#6b7280;">
        لا تريد رسائل التجديد والمتابعة؟ 
        <a href="${unsubscribeUrl}" style="color:#047857;text-decoration:underline;">إلغاء الاشتراك</a><br/>
        Do not want renewal and lifecycle emails?
        <a href="${unsubscribeUrl}" style="color:#047857;text-decoration:underline;">Unsubscribe</a>
      </div>
    ` : ''}`;
  const html = wrapHtml(bodyHtml, complianceFooterHtml);
  const text = html.replace(/<[^>]*>/g, '').replace(/&[^;]+;/g, ' ').replace(/\s{2,}/g, '\n').trim();
  return {
    subject,
    text,
    html,
    headers: unsubscribeUrl ? {
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    } : undefined,
  };
}

/** Send a branded HTML email with plain-text fallback */
async function sendBrandedEmail(
  to: string,
  subject: string,
  bodyHtml: string,
  audit?: EmailAuditInput,
  delivery?: { bcc?: string[] },
) {
  const payload = await buildBrandedEmailPayload(to, subject, bodyHtml, audit);
  return sendEmail({
    to,
    bcc: delivery?.bcc,
    subject: payload.subject,
    text: payload.text,
    html: payload.html,
    headers: payload.headers,
    audit,
  });
}

function escapeHtml(input: string) {
  return String(input || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatPaymentLabel(paymentMethod: string) {
  return paymentMethod === 'bank_transfer' ? 'تحويل بنكي / Bank Transfer' : '—';
}

export function buildJobInterviewInviteEmail(candidateName?: string | null) {
  const safeName = escapeHtml(String(candidateName || "المرشح").trim() || "المرشح");
  const subject = "دعوة للمقابلة الوظيفية – أكاديمية XFlex";
  const body = `
    <h2 style="margin:0 0 12px;color:#065f46;">مرحبًا ${safeName}،</h2>
    <p style="color:#374151;line-height:1.8;">
      نبارك لك اختيارك للانتقال إلى المرحلة التالية من عملية التوظيف لوظيفة المبيعات في أكاديمية XFlex.
      يسعدنا اهتمامك بالانضمام إلى فريقنا، ونتطلع للتعرّف عليك بشكل أكبر خلال المقابلة.
    </p>
    <p style="color:#374151;line-height:1.8;">
      يرجى العلم أنه من الضروري <strong>الرد على هذا البريد الإلكتروني</strong> لتأكيد اهتمامك بالاستمرار في عملية التوظيف،
      حتى نتمكن من تزويدك بتفاصيل موعد وتاريخ وموقع المقابلة الوجاهية.
    </p>
    <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:14px;margin:16px 0;">
      <p style="margin:0;color:#991b1b;font-weight:bold;line-height:1.8;">
        في حال عدم الرد خلال <strong>٤٨ ساعة</strong>، لن يتم تحديد موعد للمقابلة ويُلغى ترشيحك تمامًا من فريقنا.
      </p>
    </div>
    <p style="color:#374151;line-height:1.8;">بانتظار ردك في أقرب وقت.</p>
    <p style="color:#374151;line-height:1.8;margin-top:18px;">
      مع تمنياتنا لك بالتوفيق،<br/><strong>فريق أكاديمية XFlex</strong>
    </p>`;

  return { subject, bodyHtml: body };
}

export async function sendJobInterviewInviteEmail(to: string, candidateName?: string | null) {
  const invite = buildJobInterviewInviteEmail(candidateName);
  await sendBrandedEmail(to, invite.subject, invite.bodyHtml, {
    eventType: 'job_interview_invite',
    templateId: 'jobs_interview_invite_v1',
  });
  return { subject: invite.subject };
}

/** Sent when a new order is created */
export async function sendOrderConfirmationEmail(to: string, data: {
  comprehensive?:boolean;
  orderId: number;
  packageName: string;
  totalIls: number;
  paymentMethod: string;
}) {
  const paymentLabel = formatPaymentLabel(data.paymentMethod);
  const safePackageName = escapeHtml(data.packageName);
  const subject = `[${BRAND}] تأكيد الطلب #${data.orderId} | Order Confirmation`;
  const body = `
    <h2 style="margin:0 0 12px;color:#111;">شكراً لطلبك! Thank you for your order!</h2>
    <p style="color:#555;line-height:1.7;">
      تم استلام طلبك بنجاح. تفاصيل الطلب:<br/>
      Your order has been received. Order details:
    </p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr><td style="padding:8px 0;color:#888;">رقم الطلب / Order #</td><td style="padding:8px 0;font-weight:bold;text-align:left;">${data.orderId}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">الباقة / Package</td><td style="padding:8px 0;font-weight:bold;text-align:left;">${safePackageName}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">المبلغ / Total</td><td style="padding:8px 0;font-weight:bold;text-align:left;">₪${data.totalIls.toLocaleString('en-US', { maximumFractionDigits: 2 })}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">طريقة الدفع / Payment</td><td style="padding:8px 0;text-align:left;">${paymentLabel}</td></tr>
    </table>
    ${data.comprehensive ? '<p>تحقّق من الرصيد قبل التحويل. يعتمد السعر على تاريخ التحويل الفعلي بتوقيت فلسطين. يشمل الاشتراك الناسخ لمدة سنة من الربط الخارجي مع تجديد تلقائي دون رسوم اشتراك إضافية ونسبة من الأرباح وفق الاتفاقية.</p><p dir="ltr">Check your balance before transferring. Actual transfer dates in Palestine determine eligibility. Trade Copier runs for one year from external linking and renews automatically at no extra subscription fee. Profit sharing applies under the agreement.</p>' : ''}
    ${data.paymentMethod === 'bank_transfer' ? `
    <div style="background:#fef9c3;border:1px solid #fde68a;border-radius:8px;padding:14px;margin:16px 0;">
      <p style="margin:0;color:#854d0e;font-size:14px;">
        ⏳ يرجى تحويل المبلغ ورفع إثبات الدفع من صفحة الطلب.<br/>
        Please transfer the amount and upload payment proof from the order page.
      </p>
    </div>` : ''}
    <div style="text-align:center;margin-top:24px;">
      <a href="https://xflexacademy.com/orders/${data.orderId}" style="display:inline-block;background:#059669;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;">
        عرض الطلب / View Order
      </a>
    </div>`;
  
  try {
    await sendBrandedEmail(to, subject, body, {
      eventType: 'order_confirmation',
      templateId: 'order_confirmation',
      metadata: { orderId: data.orderId },
    });
  } catch (e) {
    logger.warn("[ORDER_EMAIL] Failed to send confirmation", { orderId: data.orderId, error: String(e) });
  }
}

/** Shared payload for normal approval and audited recovery through the outbox. */
export async function buildPaymentReceivedEmail(to: string, data: {
  complimentary?:boolean;
  orderId: number;
  packageName: string;
  activationKeys: string[];
}) {
  let subject = `[${BRAND}] ✅ تم تأكيد الدفع ومفتاحك جاهز | Payment Confirmed - Order #${data.orderId}`;
  const safePackageName = escapeHtml(data.packageName);
  const keyRows = data.activationKeys.map((key) => `
    <div dir="ltr" style="margin:8px 0;padding:12px;border-radius:8px;background:#ecfdf5;border:1px solid #a7f3d0;font-family:monospace;font-size:16px;font-weight:bold;text-align:center;letter-spacing:1px;">
      ${escapeHtml(key)}
    </div>`).join('');
  let body = `
    <h2 style="margin:0 0 12px;color:#059669;">أهلاً بك في أكاديمية XFlex — تم تأكيد الدفع ✅</h2>
    <h3 style="margin:0 0 12px;color:#059669;">Thank you for choosing XFlex Academy — payment confirmed</h3>
    <p style="color:#555;line-height:1.7;">
      تم تأكيد دفعك لباقة <strong>${safePackageName}</strong>. مفتاح التفعيل أدناه مربوط ببريدك الإلكتروني ولا يمكن استخدامه من حساب آخر.<br/>
      Your payment for <strong>${safePackageName}</strong> is confirmed. The activation key below is bound to your email and cannot be used by another account.
    </p>
    ${keyRows}
    <p style="color:#555;line-height:1.7;">سجّل الدخول بالبريد المرتبط بالمفتاح، ثم أدخله في صفحة التفعيل لبدء الباقة أو تطبيق التجديد أو الترقية. احتفظ بهذه الرسالة للرجوع إليها.<br/>Sign in with the email assigned to your key, then enter it on the activation page to activate your package or apply your renewal or upgrade. Keep this message for reference.</p>
    <div style="text-align:center;margin-top:24px;">
      <a href="https://xflexacademy.com/activate-key" style="display:inline-block;background:#059669;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;">
        تفعيل المفتاح / Activate Key
      </a>
    </div>`;
  
  if(data.complimentary){subject=`[${BRAND}] هديتك معتمدة ومفتاحك جاهز | Complimentary Order #${data.orderId}`;body=body.replaceAll('تم تأكيد الدفع','تم اعتماد الهدية دون دفع').replaceAll('payment confirmed','complimentary approval — no payment received').replace('تم تأكيد دفعك لباقة','تم اعتماد هديتك لباقة').replace('Your payment for','Your complimentary approval for');}
  return buildBrandedEmailPayload(to, subject, body, {
      eventType: 'payment_received',
      templateId: 'payment_received',
      metadata: { orderId: data.orderId },
  });
}

/** Sent when admin marks order as completed / paid. */
export async function sendPaymentReceivedEmail(to: string, data: {
  orderId: number;
  packageName: string;
  activationKeys: string[];
}) {
  try {
    const payload = await buildPaymentReceivedEmail(to, data);
    await sendEmail({ to, ...payload, audit: {
      eventType: 'payment_received', templateId: 'payment_received', metadata: { orderId: data.orderId },
    } });
  } catch (e) {
    logger.warn("[ORDER_EMAIL] Failed to send payment received", { orderId: data.orderId, error: String(e) });
  }
}

/** Notify admin of new order placed */
export async function sendAdminNewOrderNotification(data: {
  orderId: number;
  userEmail: string;
  packageName: string;
  totalIls: number;
  paymentMethod: string;
}) {
  const adminEmail = ENV.emailFrom || 'admin@xflexacademy.com';
  const paymentLabel = formatPaymentLabel(data.paymentMethod);
  const safeEmail = escapeHtml(data.userEmail);
  const safePackageName = escapeHtml(data.packageName);
  const subject = `[ADMIN] طلب جديد #${data.orderId} - ${data.userEmail}`;
  const body = `
    <h2 style="margin:0 0 12px;color:#111;">طلب جديد! New Order</h2>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr><td style="padding:8px 0;color:#888;">Order #</td><td style="padding:8px 0;font-weight:bold;">${data.orderId}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">User</td><td style="padding:8px 0;">${safeEmail}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Package</td><td style="padding:8px 0;font-weight:bold;">${safePackageName}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Total</td><td style="padding:8px 0;font-weight:bold;">₪${data.totalIls.toLocaleString('en-US', { maximumFractionDigits: 2 })}</td></tr>
      <tr><td style="padding:8px 0;color:#888;">Payment</td><td style="padding:8px 0;">${paymentLabel}</td></tr>
    </table>
    <div style="text-align:center;margin-top:24px;">
      <a href="https://xflexacademy.com/admin/orders" style="display:inline-block;background:#dc2626;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;">
        إدارة الطلبات / Manage Orders
      </a>
    </div>`;
  
  try {
    await sendBrandedEmail(adminEmail, subject, body, {
      eventType: 'admin_new_order',
      templateId: 'admin_new_order',
      metadata: { orderId: data.orderId, userEmail: data.userEmail },
    });
  } catch (e) {
    logger.warn("[ORDER_EMAIL] Failed to notify admin", { orderId: data.orderId, error: String(e) });
  }
}

/** Notify user that their timed freeze has expired and subscriptions are now active again */
export async function sendFreezeExpiredEmail(to: string, name?: string | null) {
  const subject = `تم رفع تجميد اشتراكاتك / Your subscriptions have been unfrozen`;
  const firstName = name?.split(' ')[0] || '';
  const body = `
    <h2 style="margin:0 0 12px;color:#111;">مرحباً ${firstName} 👋</h2>
    <p style="color:#374151;line-height:1.7;">
      نود إعلامك بأن فترة التجميد المؤقت لاشتراكاتك قد انتهت وتم استئنافها تلقائياً.
    </p>
    <p style="color:#374151;line-height:1.7;">
      Hi ${firstName}, your temporary freeze period has ended and your subscriptions have been automatically resumed.
      You now have full access again.
    </p>
    <div style="text-align:center;margin-top:28px;">
      <a href="https://xflexacademy.com/courses" style="display:inline-block;background:#059669;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;">
        الدخول إلى كورساتي / Go to Courses
      </a>
    </div>`;
  try {
    await sendBrandedEmail(to, subject, body, {
      eventType: 'freeze_expired',
      templateId: 'freeze_expired',
    });
  } catch (e) {
    logger.warn("[ORDER_EMAIL] Failed to send freeze-expired notification", { to, error: String(e) });
  }
}

export async function sendExpiryAlertEmail(
  to: string,
  name: string | null,
  daysLeft: number,
  packageName: string,
  serviceName = 'LexAI and Recommendations',
  language: 'ar' | 'en' = 'ar',
) {
  const firstName = name?.split(' ')[0] || '';
  const isExpired = daysLeft < 0;
  const expiredDays = Math.abs(daysLeft);
  const subjectAr = daysLeft === 0
    ? 'خدماتك الشهرية تنتهي اليوم'
    : isExpired
      ? 'خدماتك الشهرية انتهت'
      : `تنبيه تجديد: متبقي ${daysLeft} ${daysLeft === 1 ? 'يوم' : 'أيام'}`;
  const subjectEn = daysLeft === 0
    ? 'Your timed services expire today'
    : isExpired
      ? 'Your timed services have expired'
      : `${daysLeft} day${daysLeft === 1 ? '' : 's'} until renewal`;
  const subject = language === 'en' ? `${subjectEn} / ${subjectAr}` : `${subjectAr} / ${subjectEn}`;

  const urgencyColor = daysLeft <= 0 ? '#dc2626' : daysLeft <= 3 ? '#f59e0b' : '#059669';
  const statusAr = daysLeft === 0
    ? 'تنتهي خدماتك المحددة المدة اليوم'
    : isExpired
      ? `انتهت خدماتك منذ ${expiredDays} ${expiredDays === 1 ? 'يوم' : 'أيام'}`
      : `متبقي ${daysLeft} ${daysLeft === 1 ? 'يوم' : 'أيام'} على التجديد`;
  const statusEn = daysLeft === 0
    ? 'Your timed services expire today'
    : isExpired
      ? `Expired ${expiredDays} day${expiredDays === 1 ? '' : 's'} ago`
      : `${daysLeft} day${daysLeft === 1 ? '' : 's'} remaining`;
  const primaryStatus = language === 'en' ? statusEn : statusAr;
  const secondaryStatus = language === 'en' ? statusAr : statusEn;
  const renewalAr = isExpired
    ? 'فعّل مفتاح تجديد جديد لاستعادة الوصول إلى الخدمة.'
    : 'فعّل مفتاح التجديد قبل الموعد لتجنب انقطاع الخدمة.';
  const renewalEn = isExpired
    ? 'Activate a new renewal key to restore service access.'
    : 'Activate your renewal key before the date to avoid interruption.';
  const primaryBody = language === 'en'
    ? 'Your course content remains available. Renewal is only needed for timed services such as LexAI or Recommendations.'
    : 'محتوى الدورة سيبقى متاحاً لك. التجديد مطلوب فقط للخدمات المحددة المدة مثل LexAI أو التوصيات.';
  const secondaryBody = language === 'en'
    ? 'محتوى الدورة سيبقى متاحاً لك. التجديد مطلوب فقط للخدمات المحددة المدة مثل LexAI أو التوصيات.'
    : 'Your course content remains available. Renewal is only needed for timed services such as LexAI or Recommendations.';
  const primaryRenewal = language === 'en' ? renewalEn : renewalAr;
  const secondaryRenewal = language === 'en' ? renewalAr : renewalEn;
  const greeting = language === 'en' ? `Hello ${firstName}` : `مرحباً ${firstName}`;
  const body = `
    <h2 style="margin:0 0 12px;color:#111;">${greeting} 👋</h2>
    <div style="background:${urgencyColor}10;border-left:4px solid ${urgencyColor};padding:16px;border-radius:8px;margin:16px 0;">
      <p style="color:${urgencyColor};font-weight:bold;margin:0;">
        ${primaryStatus} / ${secondaryStatus}
      </p>
      <p style="color:#374151;margin:8px 0 0;">
        ${packageName} — ${serviceName}
      </p>
    </div>
    <p style="color:#374151;line-height:1.7;">
      ${primaryBody}
    </p>
    <p style="color:#6b7280;line-height:1.7;font-size:14px;">
      ${secondaryBody}
    </p>
    <p style="color:#374151;line-height:1.7;">
      ${primaryRenewal}<br/>
      <span style="color:#6b7280;font-size:14px;">${secondaryRenewal}</span>
    </p>
    <div style="text-align:center;margin-top:28px;">
      <a href="https://xflexacademy.com/activate-key" style="display:inline-block;background:#059669;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;">
        تجديد الاشتراك / Renew Subscription
      </a>
    </div>`;
  try {
    await sendBrandedEmail(to, subject, body, {
      eventType: 'subscription_expiry_alert',
      templateId: 'subscription_expiry_alert',
      category: 'service_lifecycle',
      metadata: { daysLeft, packageName, serviceName, language },
    });
  } catch (e) {
    logger.warn("[ORDER_EMAIL] Failed to send expiry alert", { to, daysLeft, error: String(e) });
  }
}

/** Sent after a package key is activated (first-time or upgrade) */
export async function sendWelcomeEmail(to: string, data: {
  name?: string | null;
  packageName: string;
  packageNameAr: string;
  isRenewal?: boolean;
  includesLexai?: boolean;
}) {
  const firstName = data.name?.split(' ')[0] || '';

  // Different subject for renewal vs new activation
  const subject = data.isRenewal
    ? `[${BRAND}] تم تجديد اشتراكك بنجاح | Subscription Renewed`
    : `[${BRAND}] أهلاً وسهلاً! مرحباً بك في أكاديمية XFlex | Welcome!`;

  const stepsHtml = data.isRenewal ? '' : `
    <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:20px;margin:20px 0;">
      <h3 style="margin:0 0 12px;color:#065f46;">خطواتك القادمة / Your Next Steps:</h3>
      <table style="width:100%;border-collapse:collapse;">
        <tr>
          <td style="padding:8px 4px;vertical-align:top;color:#059669;font-weight:bold;width:30px;">1.</td>
          <td style="padding:8px 4px;color:#374151;">
            ابدأ كورس التداول — شاهد الحلقات وأكمل الكورس<br/>
            <span style="color:#6b7280;font-size:13px;">Start the Trading Course — watch episodes and complete the course</span>
          </td>
        </tr>
        <tr>
          <td style="padding:8px 4px;vertical-align:top;color:#059669;font-weight:bold;">2.</td>
          <td style="padding:8px 4px;color:#374151;">
            افتح حساب وسيط حقيقي وأودع الحد الأدنى المطلوب لدى الوسيط الذي اخترته<br/>
            <span style="color:#6b7280;font-size:13px;">Open a real broker account and complete the minimum deposit required by your selected broker</span>
          </td>
        </tr>
        ${data.includesLexai ? `
        <tr>
          <td style="padding:8px 4px;vertical-align:top;color:#059669;font-weight:bold;">3.</td>
          <td style="padding:8px 4px;color:#374151;">
            استمتع بـ LexAI والتوصيات بعد إكمال الخطوات<br/>
            <span style="color:#6b7280;font-size:13px;">Enjoy LexAI &amp; Recommendations after completing all steps</span>
          </td>
        </tr>` : ''}
      </table>
    </div>`;

  const body = `
    <h2 style="margin:0 0 12px;color:#065f46;">
      ${data.isRenewal ? `مرحباً ${firstName}! تم تجديد اشتراكك` : `مرحباً ${firstName}! 🎉`}
    </h2>
    <h3 style="margin:0 0 16px;color:#065f46;">
      ${data.isRenewal ? `Welcome back! Your subscription has been renewed` : `Welcome to XFlex Trading Academy!`}
    </h3>
    <p style="color:#374151;line-height:1.7;">
      ${data.isRenewal
        ? `تم تجديد باقة <strong>${data.packageNameAr}</strong> بنجاح. يمكنك متابعة التعلم والتداول.<br/>
           Your <strong>${data.packageName}</strong> subscription has been renewed successfully.`
        : `تم تفعيل باقة <strong>${data.packageNameAr}</strong> بنجاح! مرحباً بك في رحلة التداول.<br/>
           Your <strong>${data.packageName}</strong> package has been activated. Welcome to your trading journey!`
      }
    </p>
    ${stepsHtml}
    <div style="text-align:center;margin-top:24px;">
      <a href="https://xflexacademy.com/courses" style="display:inline-block;background:#059669;color:#fff;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px;">
        ${data.isRenewal ? 'متابعة التعلم / Continue Learning' : 'ابدأ التعلم الآن / Start Learning Now'}
      </a>
    </div>
    <p style="color:#9ca3af;font-size:12px;margin-top:24px;text-align:center;">
      إذا واجهت أي مشكلة، تواصل معنا عبر الدعم الفني داخل المنصة.<br/>
      If you need help, reach out via the support chat inside the platform.
    </p>`;

  try {
    await sendBrandedEmail(to, subject, body, {
      eventType: data.isRenewal ? 'welcome_renewal' : 'welcome',
      templateId: data.isRenewal ? 'welcome_renewal' : 'welcome',
      metadata: { packageName: data.packageName, includesLexai: !!data.includesLexai },
    });
  } catch (e) {
    logger.warn("[WELCOME_EMAIL] Failed to send", { to, error: String(e) });
  }
}

// ============================================================================
// Drip Emails — time-based engagement (day 5, 10, 20, 30)
// ============================================================================

const DRIP_CONTENT: Record<number, {
  subjectAr: string; subjectEn: string;
  headingAr: string; headingEn: string;
  bodyAr: string; bodyEn: string;
  ctaAr: string; ctaEn: string;
  ctaUrl: string;
}> = {
  5: {
    subjectAr: 'كيف تسير رحلتك؟',
    subjectEn: "How's your journey going?",
    headingAr: 'مرحباً! مرّت 5 أيام على بدايتك 🚀',
    headingEn: "5 days in — you're on your way!",
    bodyAr: 'نأمل أنك استمتعت بالحلقات الأولى. تذكّر أن المراجعة المستمرة تعزز الفهم. لا تتردد في إعادة مشاهدة أي حلقة.',
    bodyEn: "We hope you're enjoying the first episodes. Remember, consistent review strengthens understanding. Feel free to re-watch any episode.",
    ctaAr: 'تابع الكورس', ctaEn: 'Continue Course',
    ctaUrl: 'https://xflexacademy.com/courses',
  },
  10: {
    subjectAr: 'أنت تتقدم بثبات!',
    subjectEn: 'Steady progress!',
    headingAr: '10 أيام وأنت على الطريق الصحيح 💪',
    headingEn: '10 days in — great momentum!',
    bodyAr: 'لقد أكملت أكثر من أسبوع. هل جربت الكويزات؟ اختبر معرفتك بعد كل مجموعة حلقات لتثبيت المعلومات.',
    bodyEn: "You've completed over a week. Have you tried the quizzes? Test your knowledge after each episode group to reinforce learning.",
    ctaAr: 'جرّب الكويزات', ctaEn: 'Try Quizzes',
    ctaUrl: 'https://xflexacademy.com/quiz',
  },
  20: {
    subjectAr: 'قاربت على الوصول!',
    subjectEn: "You're almost there!",
    headingAr: '20 يوم — لقد قطعت شوطاً كبيراً 🎯',
    headingEn: '20 days — great progress!',
    bodyAr: 'أنت على وشك إنهاء الكورس. إذا لم تكن قد فتحت حساب وسيط بعد، ابدأ الآن حتى تتمكن من استخدام LexAI والتوصيات فوراً بعد الإنهاء.',
    bodyEn: "You're close to finishing the course. If you haven't opened a broker account yet, start now so you can use LexAI and Recommendations right after completion.",
    ctaAr: 'فتح حساب وسيط', ctaEn: 'Open Broker Account',
    ctaUrl: 'https://xflexacademy.com/broker-onboarding',
  },
  30: {
    subjectAr: 'الشهر الأول — ملخص رحلتك',
    subjectEn: 'Your first month — journey recap',
    headingAr: 'مبروك على إتمام شهرك الأول! 🎉',
    headingEn: 'Congratulations on your first month!',
    bodyAr: 'لقد مضى شهر منذ انضمامك. نأمل أنك حققت تقدماً رائعاً. إذا لم تكمل الكورس بعد، لا تقلق — خذ وقتك وأنهِ ما تبقى.',
    bodyEn: "It's been a month since you joined. We hope you've made great progress. If you haven't finished the course yet, take your time and finish strong.",
    ctaAr: 'كورساتي', ctaEn: 'My Courses',
    ctaUrl: 'https://xflexacademy.com/courses',
  },
};

export async function sendDripEmail(to: string, dayNumber: number, data: {
  name?: string | null;
  packageName: string;
  packageNameAr: string;
}) {
  const content = DRIP_CONTENT[dayNumber];
  if (!content) return;
  const firstName = data.name?.split(' ')[0] || '';

  const subject = `[${BRAND}] ${content.subjectAr} | ${content.subjectEn}`;
  const body = `
    <h2 style="margin:0 0 8px;color:#065f46;">${content.headingAr}</h2>
    <h3 style="margin:0 0 16px;color:#065f46;">${content.headingEn}</h3>
    <p style="color:#374151;line-height:1.7;">
      ${firstName ? `مرحباً ${firstName}،` : 'مرحباً،'}<br/>
      ${content.bodyAr}
    </p>
    <p style="color:#6b7280;line-height:1.7;font-size:14px;">
      ${content.bodyEn}
    </p>
    <div style="text-align:center;margin-top:20px;">
      <a href="${content.ctaUrl}" style="display:inline-block;background:#059669;color:#fff;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px;">
        ${content.ctaAr} / ${content.ctaEn}
      </a>
    </div>`;

  try {
    await sendBrandedEmail(to, subject, body, {
      eventType: 'drip',
      templateId: `drip_day_${dayNumber}`,
      category: 'service_lifecycle',
      metadata: { dayNumber, packageName: data.packageName },
    });
  } catch (e) {
    logger.warn(`[DRIP_EMAIL] Day ${dayNumber} failed`, { to, error: String(e) });
  }
}

// ============================================================================
// Milestone Emails — episode completion milestones (10, 14, 27, 39)
// ============================================================================

const MILESTONE_CONTENT: Record<number, {
  subjectAr: string; subjectEn: string;
  headingAr: string; headingEn: string;
  bodyAr: string; bodyEn: string;
}> = {
  10: {
    subjectAr: 'أكملت 10 حلقات!',
    subjectEn: '10 episodes completed!',
    headingAr: 'أحسنت! أكملت 10 حلقات 🔥',
    headingEn: 'Great job — 10 episodes done!',
    bodyAr: 'بداية رائعة! استمر بنفس الوتيرة وستصل إلى هدفك.',
    bodyEn: "Amazing start! Keep up the pace and you'll reach your goal.",
  },
  14: {
    subjectAr: 'نصف الطريق — 14 حلقة!',
    subjectEn: 'Halfway — 14 episodes!',
    headingAr: 'وصلت لمنتصف الطريق! 🎯',
    headingEn: "You're halfway through!",
    bodyAr: 'أكملت 14 حلقة. أنت في منتصف رحلة التعلم. لا تتوقف الآن!',
    bodyEn: "14 episodes completed. You're halfway through the learning journey. Don't stop now!",
  },
  27: {
    subjectAr: '27 حلقة — قاربت!',
    subjectEn: '27 episodes — almost there!',
    headingAr: 'أنت على وشك الانتهاء! 💪',
    headingEn: "You're almost there!",
    bodyAr: 'بقي القليل لإنهاء الكورس. أكمل الحلقات الأخيرة وابدأ فتح حساب الوسيط.',
    bodyEn: 'Just a few episodes left. Finish the course and start your broker onboarding.',
  },
  39: {
    subjectAr: '39 حلقة — الخطوة الأخيرة!',
    subjectEn: '39 episodes — final stretch!',
    headingAr: 'كورس التداول على وشك الاكتمال! 🏆',
    headingEn: 'Course nearly complete!',
    bodyAr: 'أكملت 39 حلقة! أنهِ الحلقات المتبقية لفتح LexAI والتوصيات.',
    bodyEn: 'You completed 39 episodes! Finish the remaining ones to unlock LexAI and Recommendations.',
  },
};

export async function sendMilestoneEmail(to: string, milestone: number, data: {
  name?: string | null;
  completedCount: number;
}) {
  const content = MILESTONE_CONTENT[milestone];
  if (!content) return;
  const firstName = data.name?.split(' ')[0] || '';

  const subject = `[${BRAND}] ${content.subjectAr} | ${content.subjectEn}`;
  const body = `
    <h2 style="margin:0 0 8px;color:#065f46;">${content.headingAr}</h2>
    <h3 style="margin:0 0 16px;color:#065f46;">${content.headingEn}</h3>
    <p style="color:#374151;line-height:1.7;">
      ${firstName ? `مرحباً ${firstName}،` : 'مرحباً،'}<br/>
      ${content.bodyAr}
    </p>
    <p style="color:#6b7280;line-height:1.7;font-size:14px;">
      ${content.bodyEn}
    </p>
    <div style="text-align:center;margin:20px 0;">
      <div style="background:#f0fdf4;display:inline-block;padding:16px 32px;border-radius:10px;border:1px solid #bbf7d0;">
        <span style="font-size:28px;font-weight:bold;color:#059669;">${data.completedCount}</span>
        <span style="color:#065f46;font-size:14px;display:block;">حلقة مكتملة / episodes completed</span>
      </div>
    </div>
    <div style="text-align:center;margin-top:16px;">
      <a href="https://xflexacademy.com/courses" style="display:inline-block;background:#059669;color:#fff;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px;">
        تابع التعلم / Continue Learning
      </a>
    </div>`;

  try {
    await sendBrandedEmail(to, subject, body, {
      eventType: 'milestone',
      templateId: `milestone_${milestone}`,
      category: 'service_lifecycle',
      metadata: { milestone, completedCount: data.completedCount },
    });
  } catch (e) {
    logger.warn(`[MILESTONE_EMAIL] ${milestone} failed`, { to, error: String(e) });
  }
}

// ============================================================================
// Inactivity Emails — re-engagement (7 days, 14 days)
// ============================================================================

export type InactivityEmailService = {
  serviceType: 'lexai' | 'recommendations';
  serviceName: string;
  status: 'active' | 'expired';
  endDate: string;
  daysLeft: number;
};

export function buildInactivityEmailContent(inactiveDays: number, data: {
  name?: string | null;
  services: InactivityEmailService[];
}) {
  const firstName = escapeHtml(data.name?.trim().split(/\s+/)[0] || '');
  const activeServices = data.services.filter((service) => service.status === 'active');
  const expiredServices = data.services.filter((service) => service.status === 'expired');
  const hasActive = activeServices.length > 0;
  const hasExpired = expiredServices.length > 0;

  const subject = hasExpired
    ? `[${BRAND}] جدّد خدماتك المحددة المدة | Renew your timed services`
    : `[${BRAND}] استفد من اشتراكك قبل انتهائه | Use your subscription before it expires`;

  const serviceRows = data.services.map((service) => {
    const remainingDays = Math.max(1, service.daysLeft);
    const statusAr = service.status === 'expired'
      ? 'منتهية — تحتاج تجديد'
      : `نشطة — متبقي ${remainingDays} يوم`;
    const statusEn = service.status === 'expired'
      ? 'Expired — renewal required'
      : `Active — ${remainingDays} day${remainingDays === 1 ? '' : 's'} left`;
    const statusColor = service.status === 'expired' ? '#b91c1c' : '#047857';
    const endDate = escapeHtml(service.endDate.slice(0, 10));
    return `
      <tr>
        <td style="padding:10px 8px;border-top:1px solid #e5e7eb;color:#111827;font-weight:bold;">
          ${escapeHtml(service.serviceName)}
        </td>
        <td style="padding:10px 8px;border-top:1px solid #e5e7eb;color:${statusColor};">
          ${statusAr}<br/><span style="font-size:12px;">${statusEn}</span>
        </td>
        <td style="padding:10px 8px;border-top:1px solid #e5e7eb;color:#6b7280;white-space:nowrap;">
          ${endDate}
        </td>
      </tr>`;
  }).join('');

  const body = `
    <h2 style="margin:0 0 8px;color:#065f46;">
      ${hasExpired ? 'خدماتك المحددة المدة تحتاج إلى تجديد' : 'لا تدع مدة اشتراكك تمر دون استفادة'}
    </h2>
    <h3 style="margin:0 0 16px;color:#065f46;">
      ${hasExpired ? 'Your timed services need renewal' : 'Make the most of your active subscription'}
    </h3>
    <p style="color:#374151;line-height:1.7;">
      ${firstName ? `مرحباً ${firstName}،` : 'مرحباً،'}<br/>
      لم نرَ نشاطاً على حسابك منذ ${inactiveDays} يوماً.
      ${hasActive ? 'لديك خدمات محددة المدة ما زالت نشطة، فسجّل الدخول واستفد منها قبل انتهائها.' : ''}
      ${hasExpired ? 'انتهت خدمة أو أكثر من خدماتك المحددة المدة، ويمكنك استعادتها باستخدام مفتاح تجديد.' : ''}
    </p>
    <p style="color:#6b7280;line-height:1.7;font-size:14px;" dir="ltr">
      We have not seen activity on your account for ${inactiveDays} days.
      ${hasActive ? 'You still have active timed services. Sign in and use them before they expire.' : ''}
      ${hasExpired ? 'One or more timed services have expired. You can restore access with a renewal key.' : ''}
    </p>
    <div style="overflow-x:auto;margin-top:18px;">
      <table role="presentation" style="width:100%;border-collapse:collapse;border:1px solid #e5e7eb;font-size:13px;">
        <thead>
          <tr style="background:#f9fafb;color:#374151;">
            <th align="left" style="padding:9px 8px;">الخدمة / Service</th>
            <th align="left" style="padding:9px 8px;">الحالة / Status</th>
            <th align="left" style="padding:9px 8px;">تاريخ الانتهاء / Ends</th>
          </tr>
        </thead>
        <tbody>${serviceRows}</tbody>
      </table>
    </div>
    <div style="text-align:center;margin-top:22px;">
      ${hasActive ? `
        <a href="https://xflexacademy.com/dashboard" style="display:inline-block;background:#059669;color:#fff;padding:14px 24px;margin:4px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px;">
          تسجيل الدخول / Sign In
        </a>` : ''}
      ${hasExpired ? `
        <a href="https://xflexacademy.com/my-packages?focus=renewal" style="display:inline-block;background:#d97706;color:#fff;padding:14px 24px;margin:4px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px;">
          تجديد الخدمات / Renew Services
        </a>` : ''}
    </div>
    <p style="color:#9ca3af;font-size:12px;margin-top:20px;text-align:center;">
      هذه الرسالة تخص خدمات LexAI والتوصيات المحددة المدة، وليست وصولك الدائم إلى محتوى الدورة.<br/>
      This message concerns your timed LexAI and Recommendations services, not your permanent course access.
    </p>`;

  return { subject, body };
}

export async function sendInactivityEmail(to: string, inactiveDays: number, data: {
  userId: number;
  name?: string | null;
  services: InactivityEmailService[];
  adminBcc?: string[];
}): Promise<{ status: 'sent' | 'skipped' | 'failed'; skippedReason?: 'unsubscribed' | 'suppressed' }> {
  const { subject, body } = buildInactivityEmailContent(inactiveDays, data);
  try {
    const result = await sendBrandedEmail(to, subject, body, {
      eventType: 'inactivity',
      templateId: `inactivity_${inactiveDays}`,
      recipientUserId: data.userId,
      category: 'service_lifecycle',
      metadata: {
        inactiveDays,
        serviceTypes: data.services.map((service) => service.serviceType),
        serviceStatuses: data.services.map((service) => service.status),
        adminBccCount: data.adminBcc?.length ?? 0,
      },
    }, {
      bcc: data.adminBcc,
    });
    if (result.skipped) {
      return { status: 'skipped', skippedReason: result.skipped };
    }
    return { status: 'sent' };
  } catch (e) {
    logger.warn(`[INACTIVITY_EMAIL] ${inactiveDays}d failed`, { to, error: String(e) });
    return { status: 'failed' };
  }
}

// ============================================================================
// Onboarding Stalled Email — reminder when proof pending for 3+ days
// ============================================================================

export async function sendOnboardingStalledEmail(to: string, data: {
  name?: string | null;
  step: string;
  daysPending: number;
}) {
  const firstName = data.name?.split(' ')[0] || '';

  const stepLabels: Record<string, { ar: string; en: string }> = {
    open_account: { ar: 'فتح وتوثيق حساب الوسيط', en: 'Open & Verify Broker Account' },
    deposit: { ar: 'إيداع المبلغ', en: 'Make a Deposit' },
  };
  const label = stepLabels[data.step] || { ar: data.step, en: data.step };

  const subject = `[${BRAND}] خطوة الوسيط بانتظارك | Broker step awaiting review`;
  const body = `
    <h2 style="margin:0 0 8px;color:#065f46;">خطوتك بانتظار المراجعة ⏳</h2>
    <h3 style="margin:0 0 16px;color:#065f46;">Your broker step is awaiting review</h3>
    <p style="color:#374151;line-height:1.7;">
      ${firstName ? `مرحباً ${firstName}،` : 'مرحباً،'}<br/>
      خطوة "<strong>${label.ar}</strong>" قيد المراجعة منذ ${data.daysPending} أيام. فريقنا يعمل على مراجعتها. إذا كنت بحاجة لمساعدة، تواصل معنا عبر الدعم.
    </p>
    <p style="color:#6b7280;line-height:1.7;font-size:14px;">
      Your "<strong>${label.en}</strong>" step has been pending review for ${data.daysPending} days. Our team is working on it. If you need help, contact support.
    </p>
    <div style="text-align:center;margin-top:20px;">
      <a href="https://xflexacademy.com/broker-onboarding" style="display:inline-block;background:#059669;color:#fff;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px;">
        تحقق من حالة التقدم / Check Progress
      </a>
    </div>`;

  try {
    await sendBrandedEmail(to, subject, body, {
      eventType: 'onboarding_stalled',
      templateId: 'onboarding_stalled',
      category: 'service_lifecycle',
      metadata: { step: data.step, daysPending: data.daysPending },
    });
  } catch (e) {
    logger.warn("[ONBOARDING_STALLED_EMAIL] Failed", { to, error: String(e) });
  }
}

// ============================================================================
// Post-Quiz Feedback Email — sent after quiz completion
// ============================================================================

export async function sendQuizFeedbackEmail(to: string, data: {
  name?: string | null;
  quizLevel: number;
  score: number;
  passed: boolean;
  correctCount: number;
  totalQuestions: number;
}) {
  const firstName = data.name?.split(' ')[0] || '';
  const pct = data.score;

  const subject = data.passed
    ? `[${BRAND}] أحسنت! اجتزت المستوى ${data.quizLevel} | Quiz Level ${data.quizLevel} Passed!`
    : `[${BRAND}] نتيجة اختبار المستوى ${data.quizLevel} | Quiz Level ${data.quizLevel} Result`;

  const resultColor = data.passed ? '#059669' : '#dc2626';
  const resultIconAr = data.passed ? '🎉 مبروك!' : '💪 حاول مجدداً';
  const resultIconEn = data.passed ? 'Congratulations!' : 'Keep trying!';

  const body = `
    <h2 style="margin:0 0 8px;color:${resultColor};">${resultIconAr}</h2>
    <h3 style="margin:0 0 16px;color:${resultColor};">${resultIconEn}</h3>
    <p style="color:#374151;line-height:1.7;">
      ${firstName ? `مرحباً ${firstName}،` : 'مرحباً،'}<br/>
      ${data.passed
        ? `لقد اجتزت اختبار المستوى ${data.quizLevel} بنجاح! أحسنت.`
        : `لم تجتز اختبار المستوى ${data.quizLevel} هذه المرة. لا تقلق — يمكنك المحاولة مرة أخرى.`}
    </p>
    <p style="color:#6b7280;line-height:1.7;font-size:14px;">
      ${data.passed
        ? `You passed Quiz Level ${data.quizLevel}! Great job.`
        : `You didn't pass Quiz Level ${data.quizLevel} this time. Don't worry — you can try again!`}
    </p>
    <div style="text-align:center;margin:20px 0;">
      <div style="background:${data.passed ? '#f0fdf4' : '#fef2f2'};display:inline-block;padding:20px 40px;border-radius:10px;border:1px solid ${data.passed ? '#bbf7d0' : '#fecaca'};">
        <span style="font-size:36px;font-weight:bold;color:${resultColor};">${pct}%</span>
        <span style="color:#374151;font-size:14px;display:block;margin-top:4px;">${data.correctCount}/${data.totalQuestions} إجابة صحيحة / correct answers</span>
      </div>
    </div>
    <div style="text-align:center;margin-top:16px;">
      <a href="https://xflexacademy.com/quizzes" style="display:inline-block;background:${data.passed ? '#059669' : '#dc2626'};color:#fff;padding:14px 32px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:15px;">
        ${data.passed ? 'المستوى التالي / Next Level' : 'أعد المحاولة / Try Again'}
      </a>
    </div>`;

  try {
    await sendBrandedEmail(to, subject, body, {
      eventType: 'quiz_feedback',
      templateId: 'quiz_feedback',
      metadata: {
        quizLevel: data.quizLevel,
        score: data.score,
        passed: data.passed,
      },
    });
  } catch (e) {
    logger.warn("[QUIZ_FEEDBACK_EMAIL] Failed", { to, error: String(e) });
  }
}

// ============================================================================
// Staff Alert Email — sent to admin/staff for important events
// ============================================================================

const EVENT_EMOJI: Record<string, string> = {
  new_support_message: '💬',
  human_escalation: '🚨',
  lexai_case_assigned: '🧠',
  lexai_followup_requested: '📌',
  lexai_expiry_soon: '⌛',
  new_order: '🛒',
  key_activated: '🔑',
  offer_agreement: '📝',
  plan_progress_update: '📊',
  broker_proof_submitted: '📎',
  subscription_expiring: '⏰',
  course_completion: '🎓',
  student_inactivity: '💤',
};

export async function sendStaffAlertEmail(data: {
  to: string;
  eventType: string;
  titleEn: string;
  contentEn: string;
  contentHtmlEn?: string;
  actionUrl: string;
  actionLabelEn?: string;
}) {
  const emoji = EVENT_EMOJI[data.eventType] || '🔔';
  const subject = `[XFlex Staff] ${emoji} ${data.titleEn}`;
  const fullUrl = data.actionUrl.startsWith('http') ? data.actionUrl : `https://xflexacademy.com${data.actionUrl}`;
  const actionLabel = data.actionLabelEn || "View in Dashboard";
  const contentBlock = data.contentHtmlEn || `
    <p style="color:#555;line-height:1.7;font-size:15px;">
      ${data.contentEn}
    </p>`;
  const body = `
    <h2 style="margin:0 0 12px;color:#111;">${emoji} ${data.titleEn}</h2>
    ${contentBlock}
    <div style="text-align:center;margin-top:24px;">
      <a href="${fullUrl}" style="display:inline-block;background:#059669;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;">
        ${actionLabel}
      </a>
    </div>`;

  try {
    await sendBrandedEmail(data.to, subject, body, {
      eventType: data.eventType || 'staff_alert',
      templateId: 'staff_alert',
      metadata: { actionUrl: data.actionUrl },
    });
  } catch (e) {
    logger.warn("[STAFF_ALERT_EMAIL] Failed", { to: data.to, eventType: data.eventType, error: String(e) });
  }
}

export async function buildStaffAlertBccPayload(data: {
  to: string;
  bcc: StaffBccBatchRecipient[];
  eventType: string;
  titleEn: string;
  contentEn: string;
  contentHtmlEn?: string;
  actionUrl: string;
  actionLabelEn?: string;
  providerBatchKey: string;
}) {
  const emoji = EVENT_EMOJI[data.eventType] || '🔔';
  const subject = `[XFlex Staff] ${emoji} ${data.titleEn}`;
  const fullUrl = data.actionUrl.startsWith('http') ? data.actionUrl : `https://xflexacademy.com${data.actionUrl}`;
  const actionLabel = data.actionLabelEn || "View in Dashboard";
  const contentBlock = data.contentHtmlEn || `
    <p style="color:#555;line-height:1.7;font-size:15px;">
      ${data.contentEn}
    </p>`;
  const body = `
    <h2 style="margin:0 0 12px;color:#111;">${emoji} ${data.titleEn}</h2>
    ${contentBlock}
    <div style="text-align:center;margin-top:24px;">
      <a href="${fullUrl}" style="display:inline-block;background:#059669;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;">
        ${actionLabel}
      </a>
    </div>`;
  const payload = await buildBrandedEmailPayload(data.to, subject, body, {
    eventType: data.eventType || 'staff_alert',
    templateId: 'staff_alert',
    metadata: { actionUrl: data.actionUrl },
  });

  return payload;
}

export async function sendStaffAlertBccEmail(data: Parameters<typeof buildStaffAlertBccPayload>[0]) {
  const payload = await buildStaffAlertBccPayload(data);
  try {
    await sendStaffBccBatch({
      to: data.to,
      recipients: data.bcc,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
      eventType: data.eventType || 'staff_alert',
      templateId: 'staff_alert',
      providerBatchKey: data.providerBatchKey,
      metadata: {
        actionUrl: data.actionUrl,
        recipientCount: data.bcc.length,
      },
    });
  } catch (e) {
    logger.warn("[STAFF_ALERT_BCC_EMAIL] Failed", {
      to: data.to,
      bccCount: data.bcc.length,
      eventType: data.eventType,
      error: String(e),
    });
  }
}

/** Send branded HTML welcome email to a new staff member */
export async function sendStaffWelcomeEmail(to: string, data: {
  name: string;
  roles: string[];
  roleLabels: Record<string, string>;
}) {
  const subject = 'Welcome to XFlex Academy Team! | مرحباً بك في فريق أكاديمية XFlex';
  const roleBadges = data.roles
    .map(r => {
      const label = data.roleLabels[r] || r;
      return `<span style="display:inline-block;background:#ecfdf5;color:#059669;padding:4px 12px;border-radius:16px;font-size:13px;margin:3px 4px;">${label}</span>`;
    })
    .join(' ');

  const body = `
    <h2 style="margin:0 0 8px;color:#111;">Welcome to the Team!</h2>
    <p style="color:#555;line-height:1.7;font-size:15px;">
      Hello <strong>${data.name}</strong>,<br/>
      You have been added as a team member at XFlex Trading Academy.
    </p>
    <div style="margin:16px 0;">
      <p style="color:#555;font-size:14px;margin:0 0 8px;"><strong>Your assigned roles:</strong></p>
      <div>${roleBadges}</div>
    </div>
    <div style="text-align:center;margin-top:24px;">
      <a href="https://xflexacademy.com/auth" style="display:inline-block;background:#059669;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;">
        Login with OTP
      </a>
    </div>
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:28px 0;" />
    <h2 style="margin:0 0 8px;color:#111;text-align:right;">!مرحباً بك في الفريق</h2>
    <p style="color:#555;line-height:1.7;font-size:15px;text-align:right;">
      مرحباً <strong>${data.name}</strong>،<br/>
      تمت إضافتك كعضو في فريق أكاديمية XFlex للتداول.
    </p>
    <div style="margin:16px 0;text-align:right;">
      <p style="color:#555;font-size:14px;margin:0 0 8px;"><strong>:الأدوار المُسندة إليك</strong></p>
      <div>${roleBadges}</div>
    </div>
    <div style="text-align:center;margin-top:24px;">
      <a href="https://xflexacademy.com/auth" style="display:inline-block;background:#059669;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;">
        تسجيل الدخول عبر OTP
      </a>
    </div>`;

  try {
    await sendBrandedEmail(to, subject, body, {
      eventType: 'staff_welcome',
      templateId: 'staff_welcome',
      metadata: { roles: data.roles },
    });
  } catch (e) {
    logger.warn("[STAFF_WELCOME_EMAIL] Failed", { to, error: String(e) });
  }
}

/** Send branded HTML announcement email to a student */
export function buildAnnouncementEmail(data: {
  subject: string;
  titleAr: string;
  contentAr: string;
  titleEn?: string;
  contentEn?: string;
  actionUrl?: string;
  actionLabel?: string;
}) {
  const safeActionUrl = data.actionUrl
    ? escapeHtml(data.actionUrl.startsWith('http') ? data.actionUrl : `https://xflexacademy.com${data.actionUrl}`)
    : null;
  const body = `
    <h2 style="margin:0 0 16px;color:#111;font-size:20px;text-align:right;">${escapeHtml(data.titleAr)}</h2>
    <div style="color:#555;line-height:1.8;font-size:15px;text-align:right;white-space:pre-line;">${escapeHtml(data.contentAr)}</div>
    ${data.titleEn ? `
    <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
    <h2 style="margin:0 0 16px;color:#111;font-size:20px;">${escapeHtml(data.titleEn)}</h2>
    <div style="color:#555;line-height:1.8;font-size:15px;white-space:pre-line;">${escapeHtml(data.contentEn || '')}</div>
    ` : ''}
    ${safeActionUrl ? `
    <div style="text-align:center;margin-top:28px;">
      <a href="${safeActionUrl}" style="display:inline-block;background:#059669;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;">
        ${escapeHtml(data.actionLabel || 'زيارة الموقع')}
      </a>
    </div>` : ''}`;
  const html = wrapHtml(body);
  const text = [
    data.titleAr,
    data.contentAr,
    data.titleEn || "",
    data.contentEn || "",
    data.actionUrl || "",
  ].filter(Boolean).join("\n\n");
  return { subject: data.subject, text, html };
}

export async function sendAnnouncementEmail(to: string, data: {
  subject: string;
  titleAr: string;
  contentAr: string;
  titleEn?: string;
  contentEn?: string;
  actionUrl?: string;
  actionLabel?: string;
  audit?: EmailAuditInput;
}) {
  const body = `
    <h2 style="margin:0 0 16px;color:#111;font-size:20px;text-align:right;">${data.titleAr}</h2>
    <div style="color:#555;line-height:1.8;font-size:15px;text-align:right;white-space:pre-line;">${data.contentAr}</div>
    ${data.titleEn ? `
    <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;" />
    <h2 style="margin:0 0 16px;color:#111;font-size:20px;">${data.titleEn}</h2>
    <div style="color:#555;line-height:1.8;font-size:15px;white-space:pre-line;">${data.contentEn || ''}</div>
    ` : ''}
    ${data.actionUrl ? `
    <div style="text-align:center;margin-top:28px;">
      <a href="${data.actionUrl.startsWith('http') ? data.actionUrl : `https://xflexacademy.com${data.actionUrl}`}" style="display:inline-block;background:#059669;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;">
        ${data.actionLabel || 'زيارة الموقع'}
      </a>
    </div>` : ''}`;

  try {
    await sendBrandedEmail(to, data.subject, body, {
      eventType: data.audit?.eventType || 'announcement',
      templateId: data.audit?.templateId || 'announcement',
      recipientUserId: data.audit?.recipientUserId,
      category: data.audit?.category || 'marketing',
      metadata: {
        actionUrl: data.actionUrl || null,
        ...(data.audit?.metadata || {}),
      },
    });
  } catch (e) {
    logger.warn("[ANNOUNCEMENT_EMAIL] Failed", { to, error: String(e) });
  }
}
