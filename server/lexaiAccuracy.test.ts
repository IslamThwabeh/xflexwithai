import { describe, expect, it, vi } from "vitest";
import {
  analyzeLexai,
  getSystemPrompt,
  checkLexaiAxis,
} from "../backend/_core/lexai";
import { invokeOpenAiChatCompletion } from "../backend/_core/openai";
import { validateLexaiResult } from "../shared/lexai";
import { syntheticFx } from "./fixtures/lexaiAnalysis";

vi.mock("../backend/_core/env", () => ({
  ENV: {
    openaiApiKey: "offline",
    lexaiModel: "gpt-6-luna",
    lexaiImageDetail: "high",
    lexaiGoldUnit: "broker_point",
  },
}));
vi.mock("../backend/_core/openai", () => ({
  invokeOpenAiChatCompletion: vi.fn(),
  OpenAiRequestError: class extends Error {},
}));

const fx = syntheticFx();
const gold = {
  ...fx,
  instrument: "XAUUSD.m",
  visibleLow: "3590.00",
  visibleHigh: "3610.00",
  visiblePrice: "3601.72",
  quoteDecimals: 2,
  support: [],
  resistance: [],
  decision: "no_setup" as const,
  setup: null,
};
const check = (raw: unknown) =>
  validateLexaiResult(raw, {
    flow: "m15",
    language: "ar",
    policy: { goldUnit: "broker_point" },
  });

describe("LexAI offline price evidence", () => {
  it("does not mistake a range check for verification of the pixels", () => {
    // An order price can pass the same arithmetic checks as the true quote.
    for (const visiblePrice of ["3601.72", "3599.20"]) {
      expect(check({ ...gold, visiblePrice }).reason).toBe("market_structure");
    }
  });
  it("separates the latest axis marker from overlay prices", () => {
    const prompt = getSystemPrompt("en");
    for (const hint of ["SL", "TP", "OHLC", "right", "H4", "M15", "unclear"])
      expect(prompt).toContain(hint);
  });
  it.each([
    { readable: false },
    { decision: "unclear" },
    { inputKind: "order_screen" },
    { timeframe: "H4" },
    { visibleHigh: null },
    { quoteDecimals: null },
  ])(
    "discards the quote and provider prose when another image is needed %j",
    patch => {
      const result = check({ ...gold, ...patch, summary: "3599.20" });
      expect(result).toMatchObject({
        outcome: "needs_image",
        visiblePrice: null,
        setup: null,
      });
      expect(JSON.stringify(result)).not.toContain("3599.20");
    }
  );
  it.each([
    ["3601.720", "3601.715", true],
    ["3601.720", "3601.714", false],
    ["3601.72", "3601.67", true],
    ["3601.72", "3601.66", false],
  ] as const)(
    "preserves the broker limit %s / %s",
    (entry, stop, withinLimit) => {
      const result = check({
        ...gold,
        visiblePrice: entry,
        quoteDecimals: entry.split(".")[1].length,
        decision: "candidate",
        setup: {
          ...fx.setup!,
          entryLow: entry,
          entryHigh: entry,
          stop,
          targets: ["3603.00"],
        },
      });
      expect(result.risk?.withinLimit).toBe(withinLimit);
      expect(result.setup?.stop).toBe(stop);
    }
  );
});

describe("LexAI bounded invalid output diagnostics", () => {
  const cases: [unknown, string, string][] = [
    ["   ", "stop", "empty_response"],
    ["", "length", "incomplete_response"],
    ["synthetic-private-payload", "stop", "invalid_json"],
    [
      { ...fx, readable: "synthetic-private-payload" },
      "stop",
      "schema_validation_failure",
    ],
    [{ ...fx, visiblePrice: "5.00000" }, "stop", "inconsistent_price_scale"],
    [{ ...fx, support: ["9"] }, "stop", "inconsistent_price_scale"],
    [
      { ...fx, setup: { ...fx.setup, stop: "1.4300" } },
      "stop",
      "invalid_level_direction",
    ],
    [{ ...gold, quoteDecimals: 3 }, "stop", "quote_precision_mismatch"],
    [{ ...fx, quoteDecimals: 4 }, "stop", "quote_precision_mismatch"],
    [{ ...fx, setup: null }, "stop", "missing_required_fields"],
    [
      { ...fx, setup: { ...fx.setup, stop: undefined } },
      "stop",
      "missing_required_fields",
    ],
    [{ ...fx, explanation: undefined }, "stop", "missing_required_fields"],
  ];
  it.each(cases)(
    "classifies response %# without echoing data or retrying",
    async (raw, finish_reason, diagnostic) => {
      const invoke = vi.mocked(invokeOpenAiChatCompletion);
      invoke.mockClear().mockResolvedValueOnce({
        id: "offline",
        choices: [
          {
            finish_reason,
            message: {
              content: typeof raw === "string" ? raw : JSON.stringify(raw),
            },
          },
        ],
      });
      const error = await analyzeLexai({ flow: "m15", language: "ar" }).catch(
        e => e
      );
      expect(error).toMatchObject({
        code: "invalid_output",
        uncertain: false,
        diagnostic,
      });
      expect(JSON.stringify(error)).not.toContain("synthetic-private-payload");
      expect(invoke).toHaveBeenCalledTimes(1);
    }
  );
});

describe("LexAI high detail axis evidence", () => {
  const evidence = { ...fx, tickBelow: "1.42400", tickAbove: "1.42600" };
  it("uses the high detail contract once and keeps ticks out of storage", async () => {
    const invoke = vi.mocked(invokeOpenAiChatCompletion);
    invoke
      .mockClear()
      .mockResolvedValueOnce({
        id: "offline",
        choices: [
          {
            finish_reason: "stop",
            message: { content: JSON.stringify(evidence) },
          },
        ],
      });
    const answer = await analyzeLexai({
      flow: "m15",
      language: "en",
      imageUrl: "data:image/png;base64,offline",
    });
    expect(answer.result.outcome).toBe("conditional_setup");
    expect(answer.result).not.toHaveProperty("tickAbove");
    expect(invoke).toHaveBeenCalledTimes(1);
    const request = invoke.mock.calls[0][0] as any;
    expect(request.usage.imageDetail).toBe("high");
    expect(request.body.messages[1].content[1].image_url.detail).toBe("high");
    expect(request.body.response_format.json_schema.schema.required).toEqual(
      expect.arrayContaining(["tickAbove", "tickBelow"])
    );
  });
  it.each([
    { tickBelow: undefined },
    { tickAbove: null },
    { tickBelow: "1.42560" },
    { tickAbove: "1.42100" },
    { tickBelow: "1.10000" },
    { tickAbove: "1.90000" },
    { tickBelow: "bad" },
  ])("suppresses uncorroborated chart prices %#", patch => {
    expect(check(checkLexaiAxis({ ...evidence, ...patch }))).toMatchObject({
      outcome: "needs_image",
      visiblePrice: null,
      setup: null,
      risk: null,
      support: [],
      resistance: [],
    });
  });
  it("retains the wrong-screen explanation even with missing ticks", () => {
    expect(
      check(checkLexaiAxis({ ...fx, inputKind: "order_screen" })).reason
    ).toBe("wrong_screen");
  });
});
