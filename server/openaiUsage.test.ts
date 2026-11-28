import { describe, expect, it } from "vitest";
import { estimateOpenAiCostUsd, getOpenAiPricingModelKey } from "../backend/_core/openai";

describe("OpenAI usage pricing", () => {
  it("normalizes versioned model ids returned by OpenAI", () => {
    expect(getOpenAiPricingModelKey("gpt-4o-2024-08-06")).toBe("gpt-4o");
    expect(getOpenAiPricingModelKey("gpt-4o-mini-2024-07-18")).toBe("gpt-4o-mini");
  });

  it("estimates cost for versioned model ids", () => {
    expect(estimateOpenAiCostUsd("gpt-4o-2024-08-06", {
      prompt_tokens: 1_000,
      completion_tokens: 500,
    })).toBe(0.0075);

    expect(estimateOpenAiCostUsd("gpt-4o-mini-2024-07-18", {
      prompt_tokens: 10_000,
      completion_tokens: 2_000,
    })).toBe(0.0027);
  });

  it("leaves unknown models unpriced", () => {
    expect(estimateOpenAiCostUsd("unknown-model-2026-01-01", {
      prompt_tokens: 1_000,
      completion_tokens: 1_000,
    })).toBeNull();
  });

  it('uses explicit legacy snapshot rates and discounted cached tokens',()=>{
    expect(estimateOpenAiCostUsd('gpt-4o-2024-05-13',{prompt_tokens:1000,completion_tokens:500})).toBe(0.0125);
    expect(estimateOpenAiCostUsd('gpt-4o',{prompt_tokens:1000,completion_tokens:500,prompt_tokens_details:{cached_tokens:800}})).toBe(0.0065);
    expect(estimateOpenAiCostUsd('gpt-6-luna',{prompt_tokens:1000,completion_tokens:500,prompt_tokens_details:{cached_tokens:500,cache_write_tokens:400}})).toBe(0.000315);
  });
  it('prices long Luna prompts and free moderation explicitly',()=>{
    expect(estimateOpenAiCostUsd('gpt-6-luna',{prompt_tokens:300000,completion_tokens:1000})).toBe(0.06075);
    expect(estimateOpenAiCostUsd('omni-moderation-latest')).toBe(0);
  });
  it.each([undefined,{}, {prompt_tokens:100}, {prompt_tokens:-1,completion_tokens:1}, {prompt_tokens:1.5,completion_tokens:1}, {prompt_tokens:10,completion_tokens:1,prompt_tokens_details:{cached_tokens:11}}])('does not report missing or invalid paid usage as free: %j',usage=>{
    expect(estimateOpenAiCostUsd('gpt-4o',usage)).toBeNull();
  });
  it('does not assign a known price to arbitrary model suffixes',()=>{expect(getOpenAiPricingModelKey('gpt-4o-realtime-preview')).toBeNull();});
});
