import { describe, expect, it } from "vitest";
import {
  ACADEMY_AI_MODEL,
  prepareOpenAiChatBody,
} from "../backend/_core/openaiModels";
describe("supported academy model contract", () => {
  it("preserves structured/image inputs and output bounds without unsupported sampling options", () => {
    const messages = [
      {
        role: "user",
        content: [
          {
            type: "image_url",
            image_url: {
              url: "https://example.test/synthetic.png",
              detail: "low",
            },
          },
        ],
      },
    ];
    const response_format = { type: "json_object" };
    expect(
      prepareOpenAiChatBody({
        model: ACADEMY_AI_MODEL,
        messages,
        max_tokens: 400,
        temperature: 0.2,
        top_p: 0.8,
        response_format,
      })
    ).toEqual({
      model: ACADEMY_AI_MODEL,
      messages,
      max_completion_tokens: 400,
      reasoning_effort: "none",
      store: false,
      response_format,
    });
  });
  it("bounds previously unbounded callers and leaves legacy model inputs intact", () => {
    expect(
      prepareOpenAiChatBody({ model: ACADEMY_AI_MODEL }).max_completion_tokens
    ).toBe(700);
    const old = { model: "unknown", max_tokens: 100, temperature: 0 };
    expect(prepareOpenAiChatBody(old)).toBe(old);
  });
});
