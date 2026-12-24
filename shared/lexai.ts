import { z } from "zod";

export const LEXAI_VERSION = 2 as const;
export const LEXAI_POLICY_VERSION = "lexai-risk-v2";
export const LEXAI_FLOWS = [
  "m15",
  "h4",
  "single",
  "feedback",
  "feedback_with_image",
] as const;
export type LexaiFlow = (typeof LEXAI_FLOWS)[number];
export type LexaiLanguage = "ar" | "en";
export const LEXAI_FRAMES = [
  "M1",
  "M5",
  "M15",
  "M30",
  "H1",
  "H4",
  "D1",
  "W1",
  "MN1",
] as const;
const price = z.string().regex(/^\d{1,9}(?:\.\d{1,6})?$/);
const note = z.string().trim().min(1).max(600);
const candidate = z
  .object({
    side: z.enum(["buy", "sell"]),
    entryLow: price,
    entryHigh: price,
    stop: price,
    targets: z.array(price).min(1).max(3),
    confirmation: z.string().trim().max(300).nullable(),
  })
  .strict();
/** A schema is only the provider boundary. Business rules below remain mandatory. */
export const lexaiProviderSchema = z
  .object({
    inputKind: z.enum([
      "candlestick_chart",
      "line_chart",
      "order_screen",
      "not_chart",
      "text",
    ]),
    instrument: z.string().trim().min(1).max(32).nullable(),
    timeframe: z.enum(LEXAI_FRAMES).nullable(),
    visiblePrice: price.nullable(),
    visibleLow: price.nullable(),
    visibleHigh: price.nullable(),
    quoteDecimals: z.number().int().min(0).max(6).nullable(),
    readable: z.boolean(),
    summary: note,
    support: z.array(price).max(3),
    resistance: z.array(price).max(3),
    decision: z.enum(["candidate", "no_setup", "unclear", "education"]),
    explanation: note,
    setup: candidate.nullable(),
    feedback: z
      .object({
        answer: note.nullable(),
        strengths: z.array(note).max(3),
        improvements: z.array(note).max(3),
      })
      .strict()
      .nullable(),
  })
  .strict();
export type LexaiProviderResult = z.infer<typeof lexaiProviderSchema>;
export type LexaiRiskPolicy = {
  goldUnit: "price" | "broker_point" | null;
  goldBrokerPointSize?: string;
};
export type LexaiOutcome =
  | "conditional_setup"
  | "setup_valid"
  | "no_valid_setup"
  | "needs_image"
  | "policy_required"
  | "education";
export type LexaiReason =
  | "confirmation"
  | "market_structure"
  | "risk_limit"
  | "image_quality"
  | "wrong_screen"
  | "wrong_timeframe"
  | "instrument_mismatch"
  | "unknown_policy"
  | "education";
export type LexaiRisk = {
  distance: string;
  unit: "pip" | "USD/oz" | "broker_point";
  pointSize: string;
  limit: string;
  withinLimit: boolean;
};
export type LexaiResult = {
  version: typeof LEXAI_VERSION;
  policyVersion: string;
  language: LexaiLanguage;
  inputKind: LexaiProviderResult["inputKind"];
  instrument: string | null;
  timeframe: string | null;
  visiblePrice: string | null;
  outcome: LexaiOutcome;
  reason: LexaiReason;
  summary: string;
  explanation: string;
  support: string[];
  resistance: string[];
  setup: LexaiProviderResult["setup"];
  risk: LexaiRisk | null;
  feedback: LexaiProviderResult["feedback"];
};
export type LexaiValidationDiagnostic =
  | "schema_validation_failure"
  | "missing_required_fields"
  | "inconsistent_price_scale"
  | "invalid_level_direction"
  | "quote_precision_mismatch";

export class LexaiValidationError extends Error {
  constructor(
    message: string,
    public readonly diagnostic: LexaiValidationDiagnostic = "schema_validation_failure"
  ) {
    super(message);
  }
}

/** Six decimal places fit safely in BigInt, including exact boundary comparisons. */
const SCALE = 1_000_000n;
export function decimalTicks(value: string): bigint {
  const normalized = value
    .trim()
    .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, ".");
  // Ambiguous comma/group separators are rejected rather than guessed.
  if (!/^\d{1,9}(?:\.\d{1,6})?$/.test(normalized))
    throw new LexaiValidationError("Invalid decimal price");
  const [whole, fraction = ""] = normalized.split(".");
  return BigInt(whole) * SCALE + BigInt(fraction.padEnd(6, "0"));
}
function decimalString(value: bigint, scale = SCALE): string {
  const digits = scale.toString().length - 1;
  const fraction = (value % scale)
    .toString()
    .padStart(digits, "0")
    .replace(/0+$/, "");
  return (value / scale).toString() + (fraction ? "." + fraction : "");
}
const CURRENCIES = new Set([
  "USD",
  "EUR",
  "GBP",
  "JPY",
  "CHF",
  "CAD",
  "AUD",
  "NZD",
  "SEK",
  "NOK",
  "DKK",
  "SGD",
  "HKD",
  "ZAR",
  "MXN",
  "PLN",
  "TRY",
  "CNH",
]);
/** Recognize only reviewed broker suffixes; never strip arbitrary symbol text. */
export function canonicalLexaiInstrument(value: string | null): string | null {
  if (!value) return null;
  const symbol = value
    .toUpperCase()
    .replace(/\//g, "")
    .replace(/(?:-STD|\.STD|_STD|\.A|\.M|_M|_)$/, "");
  if (symbol === "XAUUSD") return symbol;
  if (
    /^[A-Z]{6}$/.test(symbol) &&
    symbol.slice(0, 3) !== symbol.slice(3) &&
    CURRENCIES.has(symbol.slice(0, 3)) &&
    CURRENCIES.has(symbol.slice(3))
  )
    return symbol;
  // Keep a useful identity for analysis without inventing a stop policy for it.
  return /^[A-Z0-9.-]{2,24}$/.test(symbol) ? symbol : null;
}
function riskRule(instrument: string, policy: LexaiRiskPolicy) {
  if (instrument === "XAUUSD") {
    if (policy.goldUnit === "price")
      return { tick: SCALE, limit: 5n, unit: "USD/oz" as const };
    if (policy.goldUnit === "broker_point" && policy.goldBrokerPointSize) {
      const tick = decimalTicks(policy.goldBrokerPointSize);
      if (tick > 0n) return { tick, limit: 5n, unit: "broker_point" as const };
    }
    return null;
  }
  if (
    instrument.length === 6 &&
    CURRENCIES.has(instrument.slice(0, 3)) &&
    CURRENCIES.has(instrument.slice(3))
  ) {
    return {
      tick: instrument.endsWith("JPY") ? 10_000n : 100n,
      limit: 50n,
      unit: "pip" as const,
    };
  }
  return null;
}
export function calculateLexaiRisk(
  instrument: string,
  setup: NonNullable<LexaiResult["setup"]>,
  policy: LexaiRiskPolicy
): LexaiRisk | null {
  const low = decimalTicks(setup.entryLow),
    high = decimalTicks(setup.entryHigh),
    stop = decimalTicks(setup.stop);
  if (low <= 0n || high < low || stop <= 0n)
    throw new LexaiValidationError(
      "Invalid entry range",
      "invalid_level_direction"
    );
  if (setup.side === "buy" ? stop >= low : stop <= high)
    throw new LexaiValidationError(
      "Stop is on the wrong side of the whole entry range",
      "invalid_level_direction"
    );
  if (
    !setup.targets.length ||
    setup.targets.some(t => {
      const p = decimalTicks(t);
      return setup.side === "buy" ? p <= high : p <= 0n || p >= low;
    })
  )
    throw new LexaiValidationError(
      "Target is on the wrong side of the whole entry range",
      "invalid_level_direction"
    );
  const rule = riskRule(instrument, policy);
  if (!rule) return null;
  const distance = setup.side === "buy" ? high - stop : stop - low;
  // Compare integer price distances, including the worst edge of a range.
  return {
    distance: decimalString((distance * SCALE) / rule.tick),
    unit: rule.unit,
    pointSize: decimalString(rule.tick),
    limit: rule.limit.toString(),
    withinLimit: distance <= rule.limit * rule.tick,
  };
}
export function validateLexaiResult(
  raw: unknown,
  context: {
    flow: LexaiFlow;
    language: LexaiLanguage;
    policy: LexaiRiskPolicy;
    parentInstrument?: string;
  }
): LexaiResult {
  const parsed = lexaiProviderSchema.safeParse(raw);
  if (!parsed.success) {
    // Only inspect presence at the failed path. Never persist Zod issues or values.
    const missing = parsed.error.issues.some(issue => {
      let value = raw;
      for (const key of issue.path) {
        if (!value || typeof value !== "object") return false;
        if (!Object.hasOwn(value, key)) return true;
        value = (value as Record<PropertyKey, unknown>)[key];
      }
      return false;
    });
    throw new LexaiValidationError(
      "Incomplete analysis structure",
      missing ? "missing_required_fields" : "schema_validation_failure"
    );
  }
  const v = parsed.data,
    instrument = canonicalLexaiInstrument(v.instrument);
  const result: LexaiResult = {
    version: LEXAI_VERSION,
    policyVersion: LEXAI_POLICY_VERSION,
    language: context.language,
    inputKind: v.inputKind,
    instrument,
    timeframe: v.timeframe,
    visiblePrice: v.visiblePrice,
    outcome: "no_valid_setup",
    reason: "market_structure",
    summary: v.summary,
    explanation: v.explanation,
    support: v.support,
    resistance: v.resistance,
    setup: null,
    risk: null,
    feedback: v.feedback,
  };
  const imageIssue = (reason: LexaiReason): LexaiResult => {
    const corrected = {
      ...result,
      outcome: "needs_image" as const,
      reason,
      visiblePrice: null,
      setup: null,
      risk: null,
      support: [],
      resistance: [],
      feedback: null,
    };
    const summary = lexaiNextStep(corrected, context.language);
    return { ...corrected, summary, explanation: summary };
  };
  if (
    context.flow === "feedback" &&
    v.inputKind === "text" &&
    v.decision === "education" &&
    v.feedback?.answer
  )
    return {
      ...result,
      visiblePrice: null,
      outcome: "education",
      reason: "education",
    };
  if (v.inputKind !== "candlestick_chart") return imageIssue("wrong_screen");
  if (!v.readable || !instrument || !v.timeframe || v.decision === "unclear")
    return imageIssue("image_quality");
  if (
    (context.flow === "m15" && v.timeframe !== "M15") ||
    (context.flow === "h4" && v.timeframe !== "H4")
  )
    return imageIssue("wrong_timeframe");
  if (context.parentInstrument && instrument !== context.parentInstrument)
    return imageIssue("instrument_mismatch");
  if (
    v.visibleLow === null ||
    v.visibleHigh === null ||
    v.visiblePrice === null ||
    v.quoteDecimals === null
  )
    return imageIssue("image_quality");
  const decimals = v.visiblePrice.split(".")[1]?.length ?? 0;
  if (v.quoteDecimals !== decimals)
    throw new LexaiValidationError(
      "Quote precision conflicts with displayed digits",
      "quote_precision_mismatch"
    );
  const low = decimalTicks(v.visibleLow),
    high = decimalTicks(v.visibleHigh),
    quote = decimalTicks(v.visiblePrice);
  if (low <= 0n || high <= low || quote < low || quote > high)
    throw new LexaiValidationError(
      "Inconsistent visible price scale",
      "inconsistent_price_scale"
    );
  if (
    [...v.support, ...v.resistance].some(p => {
      const n = decimalTicks(p);
      return n < low || n > high;
    })
  )
    throw new LexaiValidationError(
      "A level claimed as visible is outside the chart scale",
      "inconsistent_price_scale"
    );
  if (v.decision === "education") {
    if (!v.feedback?.answer)
      throw new LexaiValidationError(
        "Missing educational answer",
        "missing_required_fields"
      );
    return { ...result, outcome: "education", reason: "education" };
  }
  if (v.decision === "no_setup") {
    if (v.setup) throw new LexaiValidationError("Conflicting setup decision");
    return result;
  }
  if (!v.setup)
    throw new LexaiValidationError(
      "Missing candidate levels",
      "missing_required_fields"
    );
  if (
    [v.setup.entryLow, v.setup.entryHigh, v.setup.stop].some(p => {
      const n = decimalTicks(p);
      return n < low || n > high;
    })
  )
    throw new LexaiValidationError(
      "Entry or stop is outside the visible price evidence",
      "inconsistent_price_scale"
    );
  let policy = context.policy;
  if (
    instrument === "XAUUSD" &&
    policy.goldUnit === "broker_point" &&
    !policy.goldBrokerPointSize
  ) {
    // A broker point follows the displayed quote precision. Never infer it from
    // rounded support/entry prices or impose a global two-decimal assumption.
    policy = {
      ...policy,
      goldBrokerPointSize: decimals
        ? "0." + "0".repeat(decimals - 1) + "1"
        : "1",
    };
  }
  const risk = calculateLexaiRisk(instrument, v.setup, policy);
  if (!risk)
    return { ...result, outcome: "policy_required", reason: "unknown_policy" };
  if (!risk.withinLimit)
    return {
      ...result,
      outcome: "no_valid_setup",
      reason: "risk_limit",
      risk,
      setup: v.setup,
    };
  return {
    ...result,
    outcome: v.setup.confirmation ? "conditional_setup" : "setup_valid",
    reason: v.setup.confirmation ? "confirmation" : "market_structure",
    setup: v.setup,
    risk,
  };
}

export const LEXAI_LABELS = {
  ar: {
    conditional_setup: "فكرة مشروطة — انتظر التأكيد",
    setup_valid: "فكرة تستوفي القواعد من الصورة",
    no_valid_setup: "لا يوجد إعداد يستوفي القواعد",
    needs_image: "نحتاج صورة أوضح أو مختلفة",
    policy_required: "يلزم تحديد قاعدة المخاطرة لهذه الأداة",
    education: "إجابة تعليمية",
  },
  en: {
    conditional_setup: "Conditional idea — wait for confirmation",
    setup_valid: "Idea meets the rules in this image",
    no_valid_setup: "No setup meets the rules",
    needs_image: "A clearer or different chart is needed",
    policy_required: "A risk policy is needed for this instrument",
    education: "Educational answer",
  },
} as const;
export function lexaiNextStep(
  result: LexaiResult,
  language: LexaiLanguage = result.language
): string {
  const ar = language === "ar";
  switch (result.reason) {
    case "wrong_screen":
      return ar
        ? "أرسل شارت شموع يظهر اسم الأداة والفريم ومحور الأسعار؛ شاشة فتح أو إغلاق الصفقة لا تكفي."
        : "Upload a candlestick chart with its symbol, timeframe and price axis; an order screen is insufficient.";
    case "wrong_timeframe":
      return ar
        ? "أرسل الفريم المطلوب للمسار المتخصص، أو اختر تحليل فريم واحد."
        : "Upload the requested timeframe, or choose single timeframe analysis.";
    case "instrument_mismatch":
      return ar
        ? "أرسل H4 للأداة نفسها المستخدمة في M15، أو ابدأ جلسة جديدة."
        : "Upload H4 for the same M15 instrument, or start a new session.";
    case "image_quality":
      return ar
        ? "أظهر اسم الأداة والفريم ومحور السعر بوضوح، ثم أرسل صورة جديدة."
        : "Show the symbol, timeframe and price axis clearly, then upload a new image.";
    case "unknown_policy":
      return ar
        ? "يمكن قراءة الاتجاه، لكن لا نعتمد مستويات دخول ووقف قبل تحديد وحدة وحدود المخاطرة لهذه الأداة."
        : "The direction can be discussed, but entry and stop levels need an approved unit and risk policy for this instrument.";
    case "risk_limit":
      return ar
        ? "المسافة المحسوبة تتجاوز الحد. انتظر إعدادًا آخر؛ لا تُضيّق الوقف اصطناعيًا."
        : "The calculated distance exceeds the limit. Wait for a different setup; do not tighten the stop artificially.";
    case "confirmation":
      return ar
        ? "انتظر تحقق الشرط المذكور. هذه فكرة تعليمية وليست أمرًا معلّقًا لدى الوسيط."
        : "Wait for the stated condition. This is an educational idea, not a pending broker order.";
    case "education":
      return ar
        ? "طبّق المفهوم على شارت واضح وراجع شروطه قبل أي قرار."
        : "Apply the concept to a clear chart and review its conditions.";
    default:
      return ar
        ? "التحليل يصف الصورة وقت إرسالها؛ لا يراقب السوق أو ينفذ صفقات."
        : "This describes the uploaded image; it does not monitor the market or execute trades.";
  }
}
export function formatLexaiResult(result: LexaiResult): string {
  const ar = result.language === "ar";
  const lines = [
    LEXAI_LABELS[result.language][result.outcome],
    [result.instrument, result.timeframe].filter(Boolean).join(" · "),
    result.summary,
  ];
  if (result.support.length)
    lines.push(`${ar ? "الدعم" : "Support"}: ${result.support.join(" / ")}`);
  if (result.resistance.length)
    lines.push(
      `${ar ? "المقاومة" : "Resistance"}: ${result.resistance.join(" / ")}`
    );
  if (
    result.setup &&
    (["conditional_setup", "setup_valid"].includes(result.outcome) ||
      result.reason === "risk_limit")
  ) {
    if (result.reason === "risk_limit")
      lines.push(
        ar
          ? "مستويات التحقق — الفكرة مستبعدة"
          : "Validation levels — excluded idea"
      );
    lines.push(
      `${ar ? "الاتجاه" : "Side"}: ${result.setup.side === "buy" ? (ar ? "شراء" : "Buy") : ar ? "بيع" : "Sell"}`,
      `${ar ? "الدخول" : "Entry"}: ${result.setup.entryLow}${result.setup.entryHigh !== result.setup.entryLow ? " – " + result.setup.entryHigh : ""}`,
      `${ar ? "الوقف" : "Stop"}: ${result.setup.stop}`
    );
    if (result.reason !== "risk_limit")
      lines.push(
        `${ar ? "الأهداف" : "Targets"}: ${result.setup.targets.join(" / ")}`
      );
    if (result.setup.confirmation && result.reason !== "risk_limit")
      lines.push(result.setup.confirmation);
  }
  if (result.risk)
    lines.push(
      `${ar ? "مسافة الوقف" : "Stop distance"}: ${result.risk.distance} ${result.risk.unit} · ${ar ? "الحد" : "Limit"} ${result.risk.limit} · ${ar ? "حجم النقطة" : "Point size"} ${result.risk.pointSize}`
    );
  if (result.feedback?.answer) lines.push(result.feedback.answer);
  if (result.feedback?.strengths.length)
    lines.push(
      `${ar ? "نقاط القوة" : "Strengths"}: ${result.feedback.strengths.join("؛ ")}`
    );
  if (result.feedback?.improvements.length)
    lines.push(
      `${ar ? "التحسينات" : "Improvements"}: ${result.feedback.improvements.join("؛ ")}`
    );
  if (result.reason === "market_structure") lines.push(result.explanation);
  lines.push(lexaiNextStep(result));
  return lines.filter(Boolean).join("\n\n");
}
const storedLexaiResultSchema = z
  .object({
    version: z.literal(2),
    policyVersion: z.literal(LEXAI_POLICY_VERSION),
    language: z.enum(["ar", "en"]),
    inputKind: lexaiProviderSchema.shape.inputKind,
    instrument: lexaiProviderSchema.shape.instrument,
    timeframe: lexaiProviderSchema.shape.timeframe,
    visiblePrice: price.nullable(),
    outcome: z.enum([
      "conditional_setup",
      "setup_valid",
      "no_valid_setup",
      "needs_image",
      "policy_required",
      "education",
    ]),
    reason: z.enum([
      "confirmation",
      "market_structure",
      "risk_limit",
      "image_quality",
      "wrong_screen",
      "wrong_timeframe",
      "instrument_mismatch",
      "unknown_policy",
      "education",
    ]),
    summary: note,
    explanation: note,
    support: z.array(price).max(3),
    resistance: z.array(price).max(3),
    setup: candidate.nullable(),
    risk: z
      .object({
        distance: price,
        unit: z.enum(["pip", "USD/oz", "broker_point"]),
        pointSize: price,
        limit: price,
        withinLimit: z.boolean(),
      })
      .strict()
      .nullable(),
    feedback: lexaiProviderSchema.shape.feedback,
  })
  .strict();

/** Bound and validate stored metadata too; legacy prose is never guessed into a result. */
export function parseStoredLexaiResult(value: unknown): LexaiResult | null {
  if (typeof value !== "string" || value.length > 24_000) return null;
  try {
    const parsed = storedLexaiResultSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
