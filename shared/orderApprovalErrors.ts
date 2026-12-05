import { formatSettlementError } from "./orderSettlement";
export const ORDER_KEY_ISSUANCE_PENDING_MESSAGE =
  "Payment is confirmed, but key issuance needs a safe retry. Do not record payment again. Refresh the order and retry key issuance. If it fails again, contact support.";
export const ORDER_GIFT_ISSUANCE_PENDING_MESSAGE =
  "Complimentary approval is saved, but key issuance needs a safe retry. Do not approve the gift again. Refresh the order and retry key issuance.";

/** Also hides details from an older API while client/server rollouts overlap. */
export function formatOrderApprovalError(
  message: string,
  language: string
): string {
  if (message.startsWith("Complimentary approval is saved"))
    return language === "ar"
      ? "تم حفظ اعتماد الهدية، لكن إصدار المفتاح يحتاج إعادة محاولة آمنة. لا تعتمد الهدية مرة أخرى. حدّث الطلب وأعد محاولة إصدار المفتاح."
      : ORDER_GIFT_ISSUANCE_PENDING_MESSAGE;
  if (
    message.startsWith(
      "Payment is confirmed, but key issuance needs a safe retry"
    )
  ) {
    return language === "ar"
      ? "تم تأكيد الدفع، لكن إصدار المفتاح لم يكتمل. لا تسجّل الدفع مرة أخرى. حدّث الطلب ثم استخدم «إعادة محاولة إصدار المفتاح». إذا تكرر الخطأ، تواصل مع الدعم."
      : ORDER_KEY_ISSUANCE_PENDING_MESSAGE;
  }
  return formatSettlementError(message, language);
}
