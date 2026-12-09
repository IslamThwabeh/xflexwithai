import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { formatAcademyDateTime } from "../../../../shared/academyLocale";
export default function LexaiRequestAttempts({
  userId,
  language,
}: {
  userId: number;
  language: "ar" | "en";
}) {
  const ar = language === "ar";
  const attempts = trpc.lexaiSupport.requestAttempts.useQuery(
    { userId },
    { enabled: false, retry: false, refetchOnWindowFocus: false }
  );
  const labels: Record<string, string> = {
    completed: ar ? "مكتمل" : "Completed",
    failed: ar ? "فشل معروف" : "Failed",
    unknown: ar ? "غير محسوم" : "Uncertain",
    cleared: ar ? "حُذف سجله" : "History cleared",
    claimed: ar ? "قيد التحضير" : "Preparing",
    provider_pending: ar ? "قيد التحليل" : "Processing",
    committing: ar ? "قيد الحفظ" : "Saving",
  };
  const label = (state: string) => labels[state] ?? state;
  return (
    <div className="space-y-2 pt-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={attempts.isFetching}
        onClick={() => void attempts.refetch()}
      >
        {attempts.isFetching
          ? ar
            ? "جاري الفحص…"
            : "Checking…"
          : ar
            ? "فحص آخر محاولات التحليل"
            : "Inspect recent analysis attempts"}
      </Button>
      {attempts.isError && (
        <p className="text-sm text-red-700">
          {ar ? "تعذر تحميل المحاولات الآن." : "Attempts could not be loaded."}
        </p>
      )}
      {attempts.data && (
        <details className="rounded-lg border p-2 text-sm" open>
          <summary>
            {ar
              ? "آخر 20 محاولة، بما فيها الأعطال التي لم تُنشئ رسائل"
              : "Latest20 attempts, including failures without messages"}
          </summary>
          {!attempts.data.length && (
            <p>
              {ar
                ? "لا توجد عمليات جديدة مسجلة."
                : "No new operations recorded."}
            </p>
          )}
          <ul className="space-y-2 mt-2">
            {attempts.data.map(row => (
              <li key={row.request_key} className="border-t pt-2 break-words">
                <p>
                  <bdi>{row.flow}</bdi> · {label(row.state)} ·{" "}
                  {formatAcademyDateTime(row.created_at, language)}
                </p>
                <p className="font-mono text-xs break-all" dir="ltr">
                  {row.request_key}
                </p>
                {row.error_code && (
                  <p>
                    {ar ? "سبب التشخيص: " : "Diagnostic reason: "}
                    <bdi>{row.error_code}</bdi>
                  </p>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
