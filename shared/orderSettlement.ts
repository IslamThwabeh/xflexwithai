export type SettlementDecision = {
  receivedIlsMinor: number;
  adjustmentReason?: string;
  waiveRemainder?: boolean;
  complimentaryConfirmed?: boolean;
};
export function formatSettlementError(message: string, language: string) {
  if (language !== "ar") return message;
  const messages: Record<string, string> = {
    "Enter an actual received amount between zero and the reviewed order price.":
      "أدخل المبلغ المستلم فعليًا بين صفر والسعر المعتمد للطلب.",
    "Explain the changed amount and explicitly waive the remaining price before approving the order.":
      "يرجى توضيح سبب تغيير المبلغ وتأكيد التنازل عن باقي السعر قبل اعتماد الطلب.",
    "Explicit complimentary approval is required when no money was received.":
      "يجب تأكيد اعتماد الهدية المجانية عندما يكون المبلغ المستلم صفرًا.",
    "The actual receiving date is required for a cash payment.":
      "تاريخ استلام المبلغ مطلوب عند تسجيل دفعة مالية.",
  };
  return messages[message] ?? message;
}
export function validateSettlement(
  quote: number,
  decision: SettlementDecision
) {
  const received = decision.receivedIlsMinor;
  if (
    !Number.isSafeInteger(quote) ||
    quote <= 0 ||
    quote > 1_000_000_000 ||
    !Number.isSafeInteger(received) ||
    received < 0 ||
    received > quote
  )
    throw Error(
      "Enter an actual received amount between zero and the reviewed order price."
    );
  const reason = decision.adjustmentReason?.trim() ?? "";
  if (
    received !== quote &&
    (!decision.waiveRemainder || reason.length < 5 || reason.length > 500)
  )
    throw Error(
      "Explain the changed amount and explicitly waive the remaining price before approving the order."
    );
  if (received === 0 && !decision.complimentaryConfirmed)
    throw Error(
      "Explicit complimentary approval is required when no money was received."
    );
  return {
    kind:
      received === 0
        ? ("complimentary" as const)
        : received === quote
          ? ("paid" as const)
          : ("discounted" as const),
    quote,
    received,
    waived: quote - received,
    reason,
  };
}
/** Blank input is not a free approval. Do not round extra decimal places. */
export function parseReceivedIls(value: string): number {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return NaN;
  const [whole, fraction = ""] = value.trim().split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(amount) ? amount : NaN;
}
