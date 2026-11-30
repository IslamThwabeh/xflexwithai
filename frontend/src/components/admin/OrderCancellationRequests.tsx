import { useState } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
export default function OrderCancellationRequests() {
  const { language } = useLanguage(),
    ar = language === "ar",
    [cursors, setCursors] = useState<number[]>([]);
  const list = trpc.orders.cancellationRequests.useQuery(
    { beforeId: cursors.at(-1) },
    { retry: false, refetchOnWindowFocus: false }
  );
  if (!list.isError && !list.data?.items.length && !cursors.length) return null;
  return (
    <details className="mb-4 rounded-lg border p-3">
      <summary>
        {ar ? "طلبات الإلغاء للمراجعة" : "Cancellation review requests"}
      </summary>
      {list.isError ? (
        <p role="alert">
          {ar ? "تعذر تحميل الطلبات" : "Requests could not be loaded"}
        </p>
      ) : (
        list.data?.items.map(
          (row: {
            id: number;
            order_id: number;
            comment: string;
            created_at: string;
          }) => (
            <div key={row.id} className="my-3 break-words border-b pb-2">
              <Link
                className="underline"
                href={`/admin/orders?orderId=${row.order_id}`}
              >
                #{row.order_id}
              </Link>
              <p className="whitespace-pre-wrap">{row.comment}</p>
            </div>
          )
        )
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={list.isFetching}
          onClick={() => void list.refetch()}
        >
          {ar ? "تحديث" : "Refresh"}
        </Button>
        {!!cursors.length && (
          <Button
            variant="outline"
            onClick={() => setCursors(value => value.slice(0, -1))}
          >
            {ar ? "الأحدث" : "Newer"}
          </Button>
        )}
        {list.data?.nextCursor && (
          <Button
            variant="outline"
            onClick={() =>
              setCursors(value => [...value, list.data!.nextCursor!])
            }
          >
            {ar ? "الأقدم" : "Older"}
          </Button>
        )}
      </div>
    </details>
  );
}
