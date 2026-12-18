import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatAcademyDateTime } from "@shared/academyLocale";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";

export const isCampaignOrder = (o: any) =>
  o?.packageItems?.some((i: any) => i.packageSlug === "comprehensive") &&
  ["upgrade", "new_sale"].includes(o.transactionPurpose) &&
  ["pending", "awaiting_confirmation", "paid"].includes(o.status);

type Summary = {
  paid: number;
  due: number;
  remaining: number;
  minimum: number;
  reserved: boolean;
  expired: boolean;
  december: boolean;
  entries: { paidAt: string; amount: number }[];
};
function Balance({ value: b }: { value: Summary }) {
  const { language } = useLanguage(),
    ar = language === "ar";
  return (
    <section className="my-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-start text-sm leading-6 text-emerald-950">
      <strong>
        {ar
          ? "السعر الحالي بحسب التحويلات المؤكدة"
          : "Price based on verified transfers"}{" "}
        · ₪{b.due / 100}
      </strong>
      <div>
        {ar ? "مدفوع" : "Paid"} ₪{b.paid / 100} · {ar ? "المتبقي" : "Remaining"}{" "}
        ₪{b.remaining / 100}
      </div>
      {b.entries.map((e, i) => (
        <p className="text-xs" key={i}>
          {formatAcademyDateTime(e.paidAt, language)} · ₪{e.amount / 100}
        </p>
      ))}
      <p>
        {b.reserved
          ? ar
            ? "السعر محجوز. أكمل الدفع حتى نهاية 31 يناير 2027 بتوقيت فلسطين."
            : "December price reserved. Settle by 31 January 2027, Palestine time."
          : b.expired
            ? ar
              ? "انتهت المهلة واحتُسبت الدفعات السابقة."
              : "Reservation expired. All previous payments are credited."
            : b.december
              ? ar
                ? `للحجز حوّل ₪${b.minimum / 100} على الأقل حتى نهاية ديسمبر بتوقيت فلسطين. إنشاء الطلب لا يحجز السعر.`
                : `Transfer at least ₪${b.minimum / 100} by the end of December, Palestine time. Creating an order does not reserve the price.`
              : ar
                ? "تواصل مع الدعم إذا كان لديك تحويل سابق لم يُعتمد."
                : "Contact support if an earlier transfer has not been verified."}
      </p>
      <p>
        {ar
          ? "يعتمد السعر على تاريخ التحويل البنكي. التفعيل بعد اكتمال الدفع."
          : "Bank transfer dates determine pricing. Activation follows full payment."}
      </p>
    </section>
  );
}
export function CustomerBalance({ id }: { id: number }) {
  const q = trpc.reservations.mine.useQuery({ id });
  const { language } = useLanguage();
  return q.data ? (
    <Balance value={q.data} />
  ) : (
    <p role="status">
      {language === "ar"
        ? "تحقق من الرصيد قبل التحويل."
        : "Check your balance before transferring."}
    </p>
  );
}
export function Reservation({
  id,
  summary = false,
}: {
  id: number;
  summary?: boolean;
}) {
  const { language } = useLanguage(),
    ar = language === "ar",
    utils = trpc.useUtils();
  const q = trpc.reservations.review.useQuery({ id });
  const b = q.data;
  const [amount, setAmount] = useState(""),
    [local, setLocal] = useState(""),
    [bankRef, setRef] = useState(""),
    [reason, setReason] = useState("");
  const review = trpc.orders.approvalReview.useQuery(
    { orderId: id },
    { enabled: !!b?.finance && !summary && !!amount }
  );
  const done = async () => {
    setAmount("");
    setLocal("");
    setRef("");
    setReason("");
    await Promise.all([
      utils.reservations.invalidate(),
      utils.orders.invalidate(),
    ]);
    toast.success(ar ? "تم الحفظ" : "Saved");
  };
  const onError = (err: { message: string }) => toast.error(err.message);
  const deposit = trpc.reservations.deposit.useMutation({
    onSuccess: done,
    onError,
  });
  const decide = trpc.reservations.decide.useMutation({
    onSuccess: done,
    onError,
  });
  if (!b) return q.isError ? <p role="alert">{q.error.message}</p> : null;
  if (summary) return <Balance value={b} />;
  const minor = Math.round(Number(amount) * 100);
  const exception =
    b.canDecide &&
    !b.decision &&
    b.decemberPaid > 0 &&
    b.decemberPaid < b.minimum &&
    b.now < b.balanceDeadline;
  const canDeposit = b.finance;
  const ready =
    reason.trim().length >= 5 && !deposit.isPending && !decide.isPending;
  return (
    <div className="my-3 grid min-w-0 gap-2 text-sm">
      <Balance value={b} />
      {b.entries.map(e => (
        <p key={e.bankRef} className="break-all">
          {e.bankRef} · {e.actor} · {e.reason}
        </p>
      ))}
      {b.decision && (
        <p>
          {b.decision.approved
            ? ar
              ? "استثناء معتمد"
              : "Exception approved"
            : ar
              ? "استثناء مرفوض"
              : "Exception denied"}{" "}
          · {b.decision.actor} · {b.decision.reason}
        </p>
      )}
      {canDeposit && (
        <>
          <strong>
            {ar
              ? "دفعة جزئية فقط · استخدم اعتماد الطلب للدفعة الأخيرة"
              : "Partial transfer only · use order approval for the last transfer"}
          </strong>
          <div className="grid gap-2 sm:grid-cols-3">
            <label>
              {ar ? "المبلغ بالشيكل" : "Amount in ILS"}
              <Input
                inputMode="decimal"
                value={amount}
                onChange={e => setAmount(e.target.value)}
              />
            </label>
            <label>
              {ar
                ? "تاريخ التحويل بتوقيت فلسطين"
                : "Transfer time in Palestine"}
              <Input
                type="datetime-local"
                value={local}
                onChange={e => setLocal(e.target.value)}
              />
            </label>
            <label>
              {ar ? "مرجع التحويل" : "Bank reference"}
              <Input
                maxLength={100}
                value={bankRef}
                onChange={e => setRef(e.target.value)}
              />
            </label>
          </div>
          {review.data?.blocked.map(x => (
            <p key={x} role="alert">
              {x}
            </p>
          ))}
          {review.data?.warnings.map(x => (
            <p key={x.id}>
              {ar ? "تحقق من عدم التكرار" : "Check for duplicate payment"} #
              {x.id}
            </p>
          ))}
        </>
      )}
      {(canDeposit || exception) && (
        <label>
          {ar
            ? "سبب الإجراء (5 أحرف على الأقل)"
            : "Reason (at least 5 characters)"}
          <Input
            value={reason}
            maxLength={500}
            onChange={e => setReason(e.target.value)}
          />
        </label>
      )}
      {canDeposit && (
        <Button
          type="button"
          disabled={
            !ready ||
            !review.data ||
            !!review.data.blocked.length ||
            !/^\d+(\.\d{1,2})?$/.test(amount) ||
            minor <= 0 ||
            !local ||
            bankRef.trim().length < 4
          }
          onClick={() => {
            if (
              review.data &&
              confirm(
                ar
                  ? `تأكيد استلام دفعة جزئية بقيمة ₪${amount}؟`
                  : `Record ₪${amount} received?`
              )
            )
              deposit.mutate({
                id,
                amount: minor,
                local,
                reason,
                bankRef,
                reviewVersion: review.data.version,
              });
          }}
        >
          {ar ? "تسجيل دفعة جزئية" : "Record partial transfer"}
        </Button>
      )}
      {exception && (
        <>
          <strong>
            {ar
              ? "دفعة ديسمبر أقل من النصف. القرار يحجز السعر فقط."
              : "Below half in December. Decision affects reservation only."}
          </strong>
          <div className="flex flex-wrap gap-2">
            {[true, false].map(approved => (
              <Button
                key={String(approved)}
                type="button"
                variant={approved ? "default" : "outline"}
                disabled={!ready}
                onClick={() => {
                  if (confirm(ar ? "تأكيد القرار؟" : "Confirm decision?"))
                    decide.mutate({ id, approved, reason });
                }}
              >
                {approved
                  ? ar
                    ? "اعتماد الاستثناء"
                    : "Allow exception"
                  : ar
                    ? "رفض الاستثناء"
                    : "Decline exception"}
              </Button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
