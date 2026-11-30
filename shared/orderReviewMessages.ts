const arabic: Record<string, string> = {
  "Only a confirmed paid order can use paid cancellation.":
    "هذا الإجراء متاح فقط لطلب مدفوع ومؤكد.",
  "Mixed, course-only or copier orders need their dedicated source review.":
    "طلبات الناسخ أو الدورات أو الطلبات المختلطة تحتاج إلى مراجعة مخصصة.",
  "A used key cannot be cancelled through this workflow.":
    "لا يمكن إلغاء مفتاح مستخدم من خلال هذا الإجراء.",
  "This order has service or learning access history; use its dedicated access/refund review.":
    "لهذا الطلب سجل خدمات أو تعلّم؛ استخدم مراجعة الوصول أو الاسترداد المخصصة.",
  "A refund, correction, cancellation or payment allocation already exists for these orders.":
    "يوجد استرداد أو تصحيح أو إلغاء أو تخصيص دفعة سابق لهذه الطلبات.",
  "The source must have exactly one approved payment and no prior financial corrections.":
    "يجب أن يحتوي الطلب المصدر على دفعة معتمدة واحدة دون تصحيحات مالية سابقة.",
  "The original payment amount needs finance review.":
    "مبلغ الدفعة الأصلية يحتاج إلى مراجعة مالية.",
  "Cancellation cannot invent an additional payment.":
    "المبلغ الفعلي لا يمكن أن يتجاوز الدفعة المسجلة في الطلب المصدر.",
  "The source and linked order must belong to the same customer and recipient.":
    "يجب أن يعود الطلبان إلى العميل نفسه ومستلم التفعيل نفسه.",
  "Choose a single-package linked order.":
    "اختر طلباً مرتبطاً يحتوي على باقة واحدة.",
  "A duplicate cash entry must have no separate payment; use transfer for real funds.":
    "القيد المكرر لا يمثل دفعة مستقلة؛ استخدم نقل الدفعة عند وجود مبلغ فعلي.",
  "The retained duplicate order must be a completed matching package with one verified payment.":
    "يجب أن يكون الطلب المحتفَظ به مكتملاً للباقة نفسها وبدفعة موثقة واحدة.",
  "Transfer requires real funds and a matching customer Live upgrade order.":
    "نقل الدفعة يتطلب مبلغاً فعلياً وطلب ترقية لايف مناسباً للعميل نفسه.",
  "The replacement order is closed.": "الطلب البديل مغلق.",
  "The customer must accept the replacement order terms first.":
    "يجب أن يقبل العميل شروط الطلب البديل أولاً.",
  "The replacement upgrade price or eligibility does not match the reviewed payment.":
    "سعر الترقية أو أهلية الطلب البديل لا يتطابقان مع الدفعة التي تتم مراجعتها.",
  "The already-confirmed replacement payment needs finance review.":
    "دفعة الطلب البديل المؤكدة مسبقاً تحتاج إلى مراجعة مالية.",
  "An unconfirmed replacement must not already have keys or ledger history.":
    "الطلب البديل غير المؤكد يجب ألا يحتوي على مفاتيح أو قيود مالية سابقة.",
  "Enter the actual existing payment date/time, not a new payment date.":
    "أدخل تاريخ ووقت الدفعة الفعلية الأصلية.",
  "The replacement recipient already has Live entitlement history.":
    "مستلم الطلب البديل لديه سجل تفعيل لايف سابق.",
  "Only the finance owner can authorize a correction affecting a locked month.":
    "تصحيح شهر مقفل يتطلب مسؤول المالية المالك.",
  "The existing payment month is locked. The finance owner must review and unlock it before a new payment allocation.":
    "شهر الدفعة الأصلية مقفل؛ يجب أن يراجعه مسؤول المالية المالك ويفتحه قبل تخصيص الدفعة.",
  "The complete related order history requires a separate review.":
    "سجل الطلبات المرتبطة يتجاوز حدود هذه المراجعة ويحتاج إلى مراجعة منفصلة.",
  "This order is not awaiting approval.": "هذا الطلب ليس بانتظار الاعتماد.",
  "This recipient already has package or service history. A fresh package key would be blocked. Review renewal or upgrade instead.":
    "المستلم لديه سجل باقة أو خدمات سابق وسيُمنع تفعيل مفتاح شراء جديد. راجع التجديد أو الترقية.",
  "This recipient already has Live Package history for the cohort.":
    "المستلم لديه سجل سابق في باقة لايف لهذه المجموعة.",
  "The Live upgrade eligibility or recorded quote needs correction.":
    "أهلية ترقية لايف أو السعر المسجل يحتاجان إلى تصحيح.",
};
export function formatOrderReviewMessage(message: string, language: string) {
  return language === "ar"
    ? (arabic[message] ??
        "تعذر إكمال المراجعة. تحقق من المدخلات وحدّث الطلب والمعاينة قبل إعادة المحاولة.")
    : message;
}
