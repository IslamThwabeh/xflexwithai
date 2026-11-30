import { useEffect, useState } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { formatOrderReviewMessage } from "@shared/orderReviewMessages";
type Approval = { version: string; acknowledged: boolean; comment: string };
export default function OrderApprovalReviewPanel({
  orderId,
  onChange,
}: {
  orderId: number;
  onChange: (value: Approval | null) => void;
}) {
  const { language } = useLanguage(),
    ar = language === "ar";
  const review = trpc.orders.approvalReview.useQuery(
    { orderId },
    {
      retry: false,
      staleTime: 0,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    }
  );
  const [ack, setAck] = useState(false),
    [ackVersion, setAckVersion] = useState(""),
    [comment, setComment] = useState("");
  const data = review.data,
    warning = !!data && (data.warnings.length > 0 || data.hasMore);
  useEffect(() => {
    setAck(false);
    setComment("");
  }, [data?.version]);
  useEffect(() => {
    const ready =
      data &&
      !review.isFetching &&
      !review.isError &&
      !data.blocked.length &&
      (!warning ||
        (ack && ackVersion === data.version && comment.trim().length >= 5));
    onChange(
      ready
        ? { version: data.version, acknowledged: ack, comment: comment.trim() }
        : null
    );
  }, [
    data,
    review.isFetching,
    review.isError,
    warning,
    ack,
    ackVersion,
    comment,
    onChange,
  ]);
  return (
    <div
      className="space-y-3 rounded-lg border p-3 text-sm"
      aria-label={ar ? "مراجعة تكرار الطلب" : "Duplicate order review"}
    >
      <p className="font-semibold">
        {ar ? "التحقق قبل اعتماد الطلب" : "Pre-approval check"}
      </p>
      {review.isFetching ? (
        <p>
          {ar
            ? "جارٍ التحقق من الطلبات والخدمات…"
            : "Checking related orders and services…"}
        </p>
      ) : review.isError ? (
        <p role="alert">
          {ar
            ? "تعذر التحقق. أعد المحاولة قبل الاعتماد."
            : "Review unavailable. Retry before approval."}
        </p>
      ) : (
        data && (
          <>
            {!!data.blocked.length && (
              <p role="alert" className="text-destructive">
                {ar
                  ? "لا يمكن اعتماد هذا الطلب حالياً بسبب أهلية الخدمة أو سجل التفعيل. راجع التجديد أو الترقية والطلبات السابقة."
                  : "This order cannot be approved with the current service eligibility or activation history. Review renewal, upgrade and prior orders."}
              </p>
            )}
            {data.blocked.map(message => (
              <p key={message} className="text-destructive">
                {formatOrderReviewMessage(message, language)}
              </p>
            ))}
            {warning ? (
              <>
                <p>
                  {ar
                    ? "قد يكون هذا طلباً مكرراً. تحقق من الإيصالات والغرض قبل احتساب دفعة أخرى."
                    : "This may be a duplicate order. Check the receipts and purpose before recognizing another payment."}
                </p>
                <ul className="space-y-2">
                  {data.warnings.map(row => (
                    <li key={row.id} className="break-words">
                      <Link
                        className="underline"
                        href={`/admin/orders?orderId=${row.id}`}
                        target="_blank"
                      >
                        #{row.id}
                      </Link>{" "}
                      · {row.packageName} · {row.status} ·{" "}
                      {row.transactionPurpose || "—"}
                    </li>
                  ))}
                </ul>
                {data.hasMore && (
                  <p>
                    {ar
                      ? "توجد طلبات أخرى؛ افتح سجل العميل لمراجعتها قبل المتابعة."
                      : "More related orders exist. Review the customer history before continuing."}
                  </p>
                )}
                <label className="flex items-start gap-2">
                  <Checkbox
                    checked={ack}
                    onCheckedChange={value => {
                      setAck(value === true);
                      setAckVersion(data.version);
                    }}
                  />
                  {ar
                    ? "راجعت الطلبات وأؤكد أنها عملية شراء مستقلة وصحيحة."
                    : "I reviewed the related orders and confirm this is a separate valid purchase."}
                </label>
                <label className="block space-y-2">
                  <span>
                    {ar
                      ? "سبب قبول الطلب رغم التنبيه (إلزامي)"
                      : "Reason for accepting despite the warning (required)"}
                  </span>
                  <Textarea
                    value={comment}
                    maxLength={1000}
                    onChange={e => setComment(e.target.value)}
                  />
                </label>
              </>
            ) : (
              !data.blocked.length && (
                <p>
                  {ar
                    ? "لا توجد إشارات تكرار في المراجعة الحالية."
                    : "No duplicate signals found in the current review."}
                </p>
              )
            )}
          </>
        )
      )}
      <Button
        type="button"
        variant="outline"
        disabled={review.isFetching}
        onClick={() => void review.refetch()}
      >
        {ar ? "إعادة التحقق" : "Refresh review"}
      </Button>
    </div>
  );
}
