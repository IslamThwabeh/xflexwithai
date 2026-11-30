import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ACADEMY_TIME_ZONE } from "@shared/academyLocale";
import { parseApprovalDateTime } from "@/lib/orderApprovalTime";
import { toast } from "sonner";
import OrderRelatedHistory from "./OrderRelatedHistory";
import { formatOrderReviewMessage } from "@shared/orderReviewMessages";

export default function PaidOrderCancellationDialog({
  orderId,
  isAdmin,
  onClose,
  onApplied,
}: {
  orderId: number;
  isAdmin: boolean;
  onClose: () => void;
  onApplied: (linkedOrderId?: number) => void;
}) {
  const { language } = useLanguage(),
    ar = language === "ar",
    utils = trpc.useUtils();
  const [mode, setMode] = useState<"transfer" | "duplicate">("transfer"),
    [linked, setLinked] = useState(""),
    [amount, setAmount] = useState("");
  const [comment, setComment] = useState(""),
    [paidAt, setPaidAt] = useState("");
  const [date, setDate] = useState(() =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: ACADEMY_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date())
  );
  const [confirmed, setConfirmed] = useState(false),
    [lockedConfirmed, setLockedConfirmed] = useState(false);
  type Args = {
    orderId: number;
    linkedOrderId: number;
    mode: "transfer" | "duplicate";
    actualPaidMinor: number;
    effectiveDate: string;
    paidAt?: string;
    comment: string;
  };
  const [args, setArgs] = useState<Args | null>(null);
  const review = trpc.orders.paidCancellationReview.useQuery(args!, {
    enabled: isAdmin && args !== null,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const reset = () => {
    setArgs(null);
    setConfirmed(false);
    setLockedConfirmed(false);
  };
  const request = trpc.orders.requestCancellation.useMutation({
    onSuccess: () => {
      toast.success(
        ar
          ? "تم إرسال طلب الإلغاء للمراجعة"
          : "Cancellation requested for admin review"
      );
      void utils.orders.cancellationRequests.invalidate();
      onApplied();
    },
    onError: error =>
      toast.error(formatOrderReviewMessage(error.message, language)),
  });
  const cancel = trpc.orders.cancelPaid.useMutation({
    onSuccess: data => {
      toast.success(
        ar
          ? "تم تسجيل الإلغاء والتصحيح المالي. راجع الطلب المرتبط لإكمال إصدار المفتاح عند الحاجة."
          : "Cancellation and payment correction recorded. Open the linked order to finish key issuance if needed."
      );
      void utils.orders.adminPage.invalidate();
      void utils.orders.adminList.invalidate();
      void utils.orders.cancellationRequests.invalidate();
      void utils.orders.adminStatusHistory.invalidate();
      void utils.orders.byId.invalidate();
      void utils.orders.adminKeyDelivery.invalidate();
      onApplied(data.linkedOrderId);
    },
    onError: error => {
      toast.error(formatOrderReviewMessage(error.message, language));
      setConfirmed(false);
      void review.refetch();
    },
  });
  const busy = request.isPending || cancel.isPending;
  const preview = () => {
    const actual = mode === "duplicate" ? 0 : Math.round(Number(amount) * 100);
    if (
      comment.trim().length < 5 ||
      !Number.isSafeInteger(Number(linked)) ||
      Number(linked) <= 0 ||
      !Number.isSafeInteger(actual) ||
      actual < 0
    ) {
      toast.error(
        ar
          ? "أدخل رقم الطلب المرتبط والمبلغ والتعليق للمراجعة."
          : "Enter a valid linked order, amount and comment."
      );
      return;
    }
    const value = paidAt ? parseApprovalDateTime(paidAt) : null;
    if (value && Number.isNaN(value.getTime())) {
      toast.error(ar ? "تحقق من تاريخ الدفع" : "Check the payment date");
      return;
    }
    setConfirmed(false);
    setArgs({
      orderId,
      linkedOrderId: Number(linked),
      mode,
      actualPaidMinor: actual,
      effectiveDate: date,
      ...(value ? { paidAt: value.toISOString() } : {}),
      comment: comment.trim(),
    });
  };
  const data = args && !review.isError ? review.data : undefined;
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        dir={ar ? "rtl" : "ltr"}
        className="flex max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-2xl flex-col overflow-hidden"
      >
        <DialogHeader className="shrink-0 text-start">
          <DialogTitle>
            {ar ? "إلغاء / استبدال الطلب" : "Cancel / replace order"} #{orderId}
          </DialogTitle>
          <DialogDescription>
            {ar
              ? "تُحفظ الإيصالات وسجلات المتابعة. الإلغاء لا يعني استرداد أموال ولا يلغي خدمات مشتراة بطلب آخر."
              : "Receipts and audit history are preserved. Cancellation does not imply a cash refund or revoke services from another order."}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 space-y-4 overflow-y-auto px-1">
          <div className="space-y-2">
            <Label htmlFor="paid-cancel-comment">
              {ar
                ? "تعليق الإلغاء (إلزامي)"
                : "Cancellation comment (required)"}
            </Label>
            <Textarea
              id="paid-cancel-comment"
              value={comment}
              maxLength={1000}
              disabled={busy}
              onChange={e => {
                setComment(e.target.value);
                reset();
              }}
            />
          </div>
          {!isAdmin ? (
            <p>
              {ar
                ? "سيُرسل الطلب للمسؤول لمراجعة الدفع والتصحيح قبل الإلغاء."
                : "An admin will review the payment correction before finalizing cancellation."}
            </p>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="paid-cancel-mode">
                  {ar ? "معالجة الدفعة" : "Payment treatment"}
                </Label>
                <select
                  id="paid-cancel-mode"
                  className="w-full rounded-md border p-2"
                  value={mode}
                  disabled={busy}
                  onChange={e => {
                    setMode(e.target.value as typeof mode);
                    reset();
                  }}
                >
                  <option value="transfer">
                    {ar
                      ? "نقل دفعة موجودة إلى طلب لايف صحيح"
                      : "Transfer existing funds to the correct Live order"}
                  </option>
                  <option value="duplicate">
                    {ar
                      ? "قيد مكرر دون دفعة إضافية"
                      : "Duplicate entry with no separate payment"}
                  </option>
                </select>
              </div>
              <p className="text-sm text-muted-foreground">
                {ar
                  ? "عند وجود دفعة فعلية، أنشئ الطلب البديل أولاً دون طلب دفع جديد. راجع نفس الدفعة ولا تحتسبها مرتين."
                  : "When real funds exist, create the replacement order first without requesting another payment. Review the existing payment and count it once."}
              </p>
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="paid-cancel-linked">
                    {mode === "transfer"
                      ? ar
                        ? "رقم طلب لايف البديل"
                        : "Replacement Live order number"
                      : ar
                        ? "رقم الطلب الصحيح المحتفَظ به"
                        : "Retained correct order number"}
                  </Label>
                  <Input
                    id="paid-cancel-linked"
                    type="number"
                    min="1"
                    value={linked}
                    disabled={busy}
                    onChange={e => {
                      setLinked(e.target.value);
                      reset();
                    }}
                  />
                </div>
                {mode === "transfer" && (
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="paid-cancel-amount">
                      {ar
                        ? "المبلغ الفعلي المدفوع مسبقاً (₪)"
                        : "Actual existing payment (₪)"}
                    </Label>
                    <Input
                      id="paid-cancel-amount"
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={amount}
                      disabled={busy}
                      onChange={e => {
                        setAmount(e.target.value);
                        reset();
                      }}
                    />
                  </div>
                )}
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="paid-cancel-date">
                    {ar ? "تاريخ ترحيل التصحيح" : "Correction posting date"}
                  </Label>
                  <Input
                    id="paid-cancel-date"
                    type="date"
                    value={date}
                    disabled={busy}
                    onChange={e => {
                      setDate(e.target.value);
                      reset();
                    }}
                  />
                </div>
                {mode === "transfer" && (
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="paid-cancel-paid-at">
                      {ar
                        ? "تاريخ ووقت الدفعة الأصلية بتوقيت فلسطين (إذا لم تُؤكد بعد)"
                        : "Existing payment date/time, Palestine (if not yet confirmed)"}
                    </Label>
                    <Input
                      id="paid-cancel-paid-at"
                      className="min-w-0 max-w-full"
                      type="datetime-local"
                      value={paidAt}
                      disabled={busy}
                      onChange={e => {
                        setPaidAt(e.target.value);
                        reset();
                      }}
                    />
                  </div>
                )}
              </div>
              <Button
                variant="outline"
                disabled={busy || comment.trim().length < 5}
                onClick={preview}
              >
                {ar
                  ? "معاينة الإلغاء والتصحيح"
                  : "Preview cancellation and correction"}
              </Button>
              {args && review.isLoading && (
                <p>
                  {ar ? "جارٍ التحقق من المصادر…" : "Checking source records…"}
                </p>
              )}
              {review.isError && (
                <p role="alert">
                  {formatOrderReviewMessage(review.error.message, language)}
                </p>
              )}
              {data && (
                <div className="space-y-3 rounded-xl border p-3 text-sm">
                  <p>
                    {ar ? "الطلب المصدر / البديل" : "Source / linked order"}: #
                    {data.orderId} / #{data.linkedOrderId}
                  </p>
                  <p>
                    {ar ? data.sourcePackageAr : data.sourcePackage} →{" "}
                    {ar ? data.targetPackageAr : data.targetPackage}
                  </p>
                  <p>
                    {ar ? "القيد المصدر" : "Original posting"}: ₪
                    {(data.sourceAmountMinor / 100).toFixed(2)} ·{" "}
                    {ar ? "المبلغ الفعلي" : "Actual funds"}: ₪
                    {(data.actualPaidMinor / 100).toFixed(2)}
                  </p>
                  <p>
                    {ar ? "صافي التغيير في القيود" : "Net ledger change"}: ₪
                    {(data.ledgerDeltaMinor / 100).toFixed(2)}
                  </p>
                  <p>
                    {ar
                      ? "سيتم تعطيل المفاتيح غير المستخدمة لهذه العملية فقط"
                      : "Only these unused source key IDs will be disabled"}
                    : {data.keyIds.join(", ") || "—"}
                  </p>
                  {data.targetConfirmed && (
                    <p>
                      {ar
                        ? "دفعة الطلب المرتبط مؤكدة مسبقاً ولن تُسجّل مرة أخرى."
                        : "The linked payment is already confirmed and will not be recorded again."}
                    </p>
                  )}
                  {data.blocked.map(message => (
                    <p role="alert" key={message} className="text-destructive">
                      {formatOrderReviewMessage(message, language)}
                    </p>
                  ))}
                  {!!data.lockedMonths.length && (
                    <label className="flex items-start gap-2">
                      <Checkbox
                        checked={lockedConfirmed}
                        onCheckedChange={value =>
                          setLockedConfirmed(value === true)
                        }
                      />
                      {ar
                        ? "أؤكد التصحيح في الأشهر المقفلة المعروضة"
                        : "I authorize the displayed locked periods"}
                      : {data.lockedMonths.join(", ")}
                    </label>
                  )}
                  {!data.blocked.length && (
                    <label className="flex items-start gap-2">
                      <Checkbox
                        checked={confirmed}
                        onCheckedChange={value => setConfirmed(value === true)}
                      />
                      {ar
                        ? "راجعت الدفعة والتعليق والآثار المعروضة وأؤكد الإلغاء."
                        : "I reviewed the payment, comment and displayed impact and confirm cancellation."}
                    </label>
                  )}
                </div>
              )}
            </>
          )}
          <OrderRelatedHistory orderId={orderId} />
        </div>
        <DialogFooter className="shrink-0 border-t pt-3">
          <Button variant="outline" disabled={busy} onClick={onClose}>
            {ar ? "إغلاق" : "Close"}
          </Button>
          {isAdmin ? (
            <Button
              variant="destructive"
              disabled={
                busy ||
                review.isFetching ||
                !args ||
                !data ||
                !!data.blocked.length ||
                !confirmed ||
                (!!data.lockedMonths.length && !lockedConfirmed)
              }
              onClick={() => {
                if (args && data)
                  cancel.mutate({
                    ...args,
                    version: data.version,
                    confirmed: true,
                    lockedPeriodConfirmed: lockedConfirmed,
                  });
              }}
            >
              {ar
                ? "تأكيد الإلغاء والتصحيح"
                : "Confirm cancellation and correction"}
            </Button>
          ) : (
            <Button
              disabled={busy || comment.trim().length < 5}
              onClick={() =>
                request.mutate({ orderId, comment: comment.trim() })
              }
            >
              {ar ? "إرسال للمسؤول" : "Submit to admin"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
