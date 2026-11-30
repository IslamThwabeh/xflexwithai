import {
  formatAcademyDateTime,
  ACADEMY_TIME_LABEL_AR,
  ACADEMY_TIME_LABEL_EN,
} from "@shared/academyLocale";
import LegalDocumentLinks from "./LegalDocumentLinks";

export default function AcceptedLegalDocuments({
  version,
  acceptedAt,
  language,
}: {
  version: string | null | undefined;
  acceptedAt: string | null | undefined;
  language: "ar" | "en";
}) {
  const ar = language === "ar";
  const normalized = acceptedAt?.replace(" ", "T");
  const utc =
    normalized && !/(?:Z|[+-]\d{2}:\d{2})$/i.test(normalized)
      ? normalized + "Z"
      : normalized;
  const date =
    utc && Number.isFinite(Date.parse(utc))
      ? formatAcademyDateTime(utc, language)
      : null;
  return (
    <section
      aria-label={ar ? "المستندات التي وافقت عليها" : "Documents you agreed to"}
      className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:p-6"
    >
      <h2 className="text-lg font-bold">
        {ar ? "المستندات التي وافقت عليها" : "Documents you agreed to"}
      </h2>
      {!acceptedAt ? (
        <p className="text-sm text-amber-800">
          {ar
            ? "لا يوجد سجل موافقة محفوظ لهذا الطلب. يمكنك التواصل مع الدعم للمراجعة."
            : "No acceptance record is saved for this order. Support can help review it."}
        </p>
      ) : (
        <>
          <p className="text-sm">
            {ar ? "نسخة المستند المسجّلة: " : "Recorded document version: "}
            <strong>{version || "—"}</strong>
          </p>
          <p className="text-sm">
            {ar ? "وقت الموافقة: " : "Accepted at: "}
            {date || "—"} {ar ? ACADEMY_TIME_LABEL_AR : ACADEMY_TIME_LABEL_EN}
          </p>
          <LegalDocumentLinks version={version} language={language} printable />
          <p className="text-sm text-slate-600">
            {ar
              ? "تعرض هذه الروابط المستندات المؤرشفة المرتبطة بالنسخة المسجّلة لهذا الطلب."
              : "These links show the archived documents associated with the version recorded for this order."}
          </p>
        </>
      )}
    </section>
  );
}
