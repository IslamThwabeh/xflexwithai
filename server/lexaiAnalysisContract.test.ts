import { describe, it, expect } from "vitest";
import {
  calculateLexaiRisk,
  canonicalLexaiInstrument,
  decimalTicks,
  validateLexaiResult,
  formatLexaiResult,
  parseStoredLexaiResult,
  type LexaiRiskPolicy,
} from "../shared/lexai";
import { syntheticFx } from "./fixtures/lexaiAnalysis";
const policy: LexaiRiskPolicy = { goldUnit: "broker_point" };
const check = (
  raw: unknown,
  flow: "m15" | "h4" | "single" | "feedback" | "feedback_with_image" = "m15",
  extra = {}
) => validateLexaiResult(raw, { flow, language: "ar", policy, ...extra });
describe("LexAI deterministic analysis contract", () => {
  it.each([
    ["1.42301", true, "49.9"],
    ["1.42300", true, "50"],
    ["1.42299", false, "50.1"],
  ])("compares FX pip boundaries exactly: %s", (stop, within, distance) => {
    const input = syntheticFx();
    input.setup!.stop = stop;
    const result = check(input);
    expect(result.risk).toMatchObject({
      distance,
      unit: "pip",
      pointSize: "0.0001",
      limit: "50",
      withinLimit: within,
    });
    expect(result.outcome).toBe(
      within ? "conditional_setup" : "no_valid_setup"
    );
  });
  it.each([
    ["149.501", true],
    ["149.500", true],
    ["149.499", false],
  ])("uses0.01pip for JPY: %s", (stop, valid) => {
    expect(
      calculateLexaiRisk(
        "USDJPY",
        {
          side: "buy",
          entryLow: "150.000",
          entryHigh: "150.000",
          stop,
          targets: ["151.000"],
          confirmation: null,
        },
        policy
      )?.withinLimit
    ).toBe(valid);
  });
  it.each([
    ["3799.96", true, "4"],
    ["3799.95", true, "5"],
    ["3799.94", false, "6"],
  ])("gold means five broker quote points: %s", (stop, valid, distance) => {
    const raw = syntheticFx();
    Object.assign(raw, {
      instrument: "XAUUSD",
      visiblePrice: "3800.00",
      visibleLow: "3790.00",
      visibleHigh: "3810.00",
      quoteDecimals: 2,
      support: ["3795.00"],
      resistance: ["3805.00"],
      setup: {
        side: "buy",
        entryLow: "3800.00",
        entryHigh: "3800.00",
        stop,
        targets: ["3801.00"],
        confirmation: "إغلاق واضح",
      },
    });
    const result = check(raw);
    expect(result.risk).toMatchObject({
      distance,
      unit: "broker_point",
      pointSize: "0.01",
      withinLimit: valid,
    });
  });
  it("three-digit gold quotes use0.001, without a global broker-size assumption", () => {
    const raw = syntheticFx();
    Object.assign(raw, {
      instrument: "XAUUSD-STD",
      visiblePrice: "3800.000",
      visibleLow: "3790.000",
      visibleHigh: "3810.000",
      quoteDecimals: 3,
      support: [],
      resistance: [],
      setup: {
        side: "buy",
        entryLow: "3800.000",
        entryHigh: "3800.000",
        stop: "3799.995",
        targets: ["3801.000"],
        confirmation: null,
      },
    });
    expect(check(raw).risk).toMatchObject({
      distance: "5",
      pointSize: "0.001",
      withinLimit: true,
    });
    raw.quoteDecimals = null;
    expect(check(raw).outcome).toBe("needs_image");
  });
  it("tests the whole entry range and does not shrink a technical stop", () => {
    const raw = syntheticFx();
    raw.setup!.entryHigh = "1.4281";
    const result = check(raw);
    expect(result.risk).toMatchObject({ distance: "51", withinLimit: false });
    expect(result.setup!.stop).toBe("1.4230");
  });
  it.each([
    {
      side: "buy",
      entryLow: "1.4280",
      entryHigh: "1.4280",
      stop: "1.4290",
      targets: ["1.4380"],
    },
    {
      side: "sell",
      entryLow: "1.4280",
      entryHigh: "1.4280",
      stop: "1.4290",
      targets: ["1.4380"],
    },
    {
      side: "buy",
      entryLow: "1.4290",
      entryHigh: "1.4280",
      stop: "1.4230",
      targets: ["1.4380"],
    },
  ])("rejects invalid side/range semantics", setup => {
    const raw = syntheticFx();
    raw.setup = {
      ...setup,
      side: setup.side as "buy" | "sell",
      confirmation: null,
    };
    expect(() => check(raw)).toThrow();
  });
  it("never assigns the FX or gold cap to BTC", () => {
    const raw = syntheticFx();
    Object.assign(raw, {
      instrument: "BTCUSD",
      visibleLow: "45000",
      visibleHigh: "50000",
      visiblePrice: "47500.00",
      quoteDecimals: 2,
      support: ["46100"],
      resistance: ["47700"],
      setup: {
        side: "sell",
        entryLow: "47500",
        entryHigh: "47700",
        stop: "48000",
        targets: ["46100"],
        confirmation: "رفض واضح",
      },
    });
    expect(check(raw)).toMatchObject({
      outcome: "policy_required",
      setup: null,
      risk: null,
    });
  });
  it.each(["order_screen", "line_chart", "not_chart"])(
    "asks for a chart instead of inventing candle analysis from%s",
    kind => {
      const raw = syntheticFx();
      raw.inputKind = kind as any;
      raw.timeframe = null;
      expect(check(raw)).toMatchObject({
        outcome: "needs_image",
        reason: "wrong_screen",
        setup: null,
        support: [],
      });
    }
  );
  it("validates visible evidence and distinguishes wrong frame/instrument", () => {
    const raw = syntheticFx();
    raw.support = ["1.0800"];
    expect(() => check(raw)).toThrow(/outside/);
    expect(check(syntheticFx(), "h4").reason).toBe("wrong_timeframe");
    expect(
      check(syntheticFx(), "m15", { parentInstrument: "EURUSD" }).reason
    ).toBe("instrument_mismatch");
  });
  it("answers an educational question without praising a nonexistent analysis", () => {
    const raw = syntheticFx();
    Object.assign(raw, {
      inputKind: "text",
      instrument: null,
      timeframe: null,
      visiblePrice: null,
      visibleLow: null,
      visibleHigh: null,
      quoteDecimals: null,
      readable: false,
      support: [],
      resistance: [],
      setup: null,
      decision: "education",
      feedback: {
        answer: "الإغلاق يعني انتهاء الفترة الزمنية للشمعة.",
        strengths: [],
        improvements: [],
      },
    });
    expect(check(raw, "feedback")).toMatchObject({
      outcome: "education",
      feedback: { strengths: [] },
    });
  });
  it("keeps a legitimate no-setup outcome and preserves all formatted fields", () => {
    const raw = syntheticFx();
    raw.decision = "no_setup";
    raw.setup = null;
    expect(check(raw).outcome).toBe("no_valid_setup");
    const result = check(syntheticFx());
    result.summary = "شرح اصطناعي ".repeat(45).trim();
    result.feedback = {
      answer: "توضيح تعليمي ".repeat(35).trim(),
      strengths: [],
      improvements: [],
    };
    const text = formatLexaiResult(result);
    expect(text.length).toBeGreaterThan(1024);
    expect(text).toContain("1.4230");
    expect(text.endsWith("...")).toBe(false);
    expect(parseStoredLexaiResult(JSON.stringify(result))).toEqual(result);
    expect(parseStoredLexaiResult('{"version":2}')).toBeNull();
  });
  it("normalizes only explicit decimals and reviewed symbol aliases", () => {
    expect(decimalTicks("١٫٤٢٨٠")).toBe(decimalTicks("1.4280"));
    expect(() => decimalTicks("1,4280")).toThrow();
    expect(() => decimalTicks("NaN")).toThrow();
    expect(() => decimalTicks("-1")).toThrow();
    expect(() => decimalTicks("1e5")).toThrow();
    expect(canonicalLexaiInstrument("XAU/USD-STD")).toBe("XAUUSD");
    expect(canonicalLexaiInstrument("XAUUSD-OTHER")).toBe("XAUUSD-OTHER");
  });
});
