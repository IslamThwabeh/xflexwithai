import { useMemo } from "react";
import {
  LEXAI_LABELS,
  lexaiNextStep,
  parseStoredLexaiResult,
  type LexaiLanguage,
} from "../../../shared/lexai";

/** Legacy text stays escaped React text. Only simple presentational markers are
 * interpreted; model/user HTML is never inserted into the document. */
export function LegacyLexaiText({ text }: { text: string }) {
  return (
    <div className="space-y-1 leading-relaxed break-words" dir="auto">
      {text.split("\n").map((line, index) => {
        const heading = /^\s*#{1,6}\s+/.test(line);
        const parts = line
          .replace(/^\s*#{1,6}\s+/, "")
          .split(/(\*\*[^*]+\*\*)/g);
        return (
          <p
            key={index}
            className={heading ? "font-semibold pt-2" : line ? "" : "h-2"}
          >
            {parts.map((part, i) =>
              part.startsWith("**") && part.endsWith("**") ? (
                <strong key={i}>{part.slice(2, -2)}</strong>
              ) : (
                part
              )
            )}
          </p>
        );
      })}
    </div>
  );
}
export default function LexaiAnalysisMessage({
  resultJson,
  text,
  language,
}: {
  resultJson?: string | null;
  text: string;
  language: LexaiLanguage;
}) {
  const result = useMemo(
    () => parseStoredLexaiResult(resultJson),
    [resultJson]
  );
  if (!result) return <LegacyLexaiText text={text} />;
  const ar = language === "ar",
    excluded =
      result.outcome === "no_valid_setup" && result.reason === "risk_limit";
  const unit =
    result.risk?.unit === "broker_point"
      ? ar
        ? "نقطة تسعير الوسيط"
        : "broker quote points"
      : result.risk?.unit === "USD/oz"
        ? ar
          ? "دولار/أونصة"
          : "USD/oz"
        : "pip";
  const showSetup =
    result.setup &&
    (["conditional_setup", "setup_valid"].includes(result.outcome) || excluded);
  return (
    <section
      dir={ar ? "rtl" : "ltr"}
      className="space-y-3 break-words leading-relaxed"
      aria-label={ar ? "نتيجة التحليل" : "Analysis result"}
    >
      <p
        className="font-semibold text-sm rounded-lg bg-slate-100 px-2 py-1.5"
        role="status"
      >
        {LEXAI_LABELS[language][result.outcome]}
      </p>
      <p className="font-semibold" dir="ltr">
        {[result.instrument, result.timeframe].filter(Boolean).join(" · ")}
      </p>
      <p>{result.summary}</p>
      {result.visiblePrice &&
        result.outcome !== "needs_image" &&
        result.inputKind === "candlestick_chart" && (
          <p>
            {ar ? "قراءة تقديرية للسعر" : "Estimated chart quote"}:{" "}
            <bdi>{result.visiblePrice}</bdi>
            <br />
            <span className="text-sm text-slate-600">
              {ar
                ? "طابق السعر مع محور الصورة قبل استخدام التحليل. إذا اختلف، تجاهل المستويات وأرسل صورة أوضح."
                : "Check the price against the chart axis. If it differs, disregard the levels and upload a clearer image."}
            </span>
          </p>
        )}
      {(result.support.length > 0 || result.resistance.length > 0) && (
        <dl className="space-y-1 text-sm">
          {result.support.length > 0 && (
            <div>
              <dt className="inline font-semibold">
                {ar ? "الدعم: " : "Support: "}
              </dt>
              <dd className="inline" dir="ltr">
                {result.support.join(" / ")}
              </dd>
            </div>
          )}
          {result.resistance.length > 0 && (
            <div>
              <dt className="inline font-semibold">
                {ar ? "المقاومة: " : "Resistance: "}
              </dt>
              <dd className="inline" dir="ltr">
                {result.resistance.join(" / ")}
              </dd>
            </div>
          )}
        </dl>
      )}
      {showSetup && result.setup && (
        <div
          className={`rounded-lg border p-2 space-y-1 text-sm ${excluded ? "border-amber-300 bg-amber-50" : "border-emerald-200 bg-emerald-50"}`}
        >
          {excluded && (
            <p className="font-semibold">
              {ar
                ? "مستويات التحقق — الفكرة مستبعدة"
                : "Validation levels — excluded idea"}
            </p>
          )}
          <p>
            {ar ? "الاتجاه: " : "Side: "}
            {result.setup.side === "buy"
              ? ar
                ? "شراء"
                : "Buy"
              : ar
                ? "بيع"
                : "Sell"}
          </p>
          <p>
            {ar ? "الدخول: " : "Entry: "}
            <bdi>
              {result.setup.entryLow}
              {result.setup.entryHigh !== result.setup.entryLow
                ? " – " + result.setup.entryHigh
                : ""}
            </bdi>
          </p>
          <p>
            {ar ? "وقف الخسارة: " : "Stop: "}
            <bdi>{result.setup.stop}</bdi>
          </p>
          {!excluded && (
            <p>
              {ar ? "الأهداف: " : "Targets: "}
              <bdi>{result.setup.targets.join(" / ")}</bdi>
            </p>
          )}
          {result.setup.confirmation && !excluded && (
            <p className="font-medium">{result.setup.confirmation}</p>
          )}
        </div>
      )}
      {result.risk && (
        <p className="rounded-lg border p-2 text-sm">
          {ar ? "مسافة الوقف المحسوبة: " : "Calculated stop distance: "}
          <bdi>{result.risk.distance}</bdi> {unit}
          <br />
          {ar ? "الحد الأقصى: " : "Maximum: "}
          <bdi>{result.risk.limit}</bdi> {unit}
          <br />
          {ar ? "حجم النقطة في السعر: " : "Price per point: "}
          <bdi>{result.risk.pointSize}</bdi>
        </p>
      )}
      {result.feedback?.answer && <p>{result.feedback.answer}</p>}
      {result.feedback?.strengths.length ? (
        <div>
          <p className="font-semibold text-sm">
            {ar ? "نقاط القوة" : "Strengths"}
          </p>
          <ul className="list-disc ps-5">
            {result.feedback.strengths.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {result.feedback?.improvements.length ? (
        <div>
          <p className="font-semibold text-sm">
            {ar ? "نقاط التحسين" : "Improvements"}
          </p>
          <ul className="list-disc ps-5">
            {result.feedback.improvements.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {result.reason === "market_structure" &&
        result.explanation !== result.summary && <p>{result.explanation}</p>}
      <p className="text-sm border-t pt-2 text-slate-600">
        {lexaiNextStep(result, language)}
      </p>
    </section>
  );
}
