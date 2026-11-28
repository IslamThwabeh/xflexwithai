// Standard USD token estimates, verified against the official model/pricing docs.
// These are estimates, not provider invoices; no regional, Batch or priority tier assumed.
export const OPENAI_PRICING_VERSION = "standard-usd-2026-11-28";
export const OPENAI_TOKEN_PRICES = {
  "gpt-4o-2024-05-13": { input: 5, cached: 5, output: 15 },
  "gpt-4o-mini": { input: 0.15, cached: 0.075, output: 0.6 },
  "gpt-4o": { input: 2.5, cached: 1.25, output: 10 },
  "gpt-4-vision-preview": { input: 10, cached: 10, output: 30 },
  "gpt-6-luna": { input: 0.1, cached: 0.01, output: 0.5 },
} as const;
export type OpenAiUsage = {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  prompt_tokens_details?: {
    cached_tokens?: number;
    cache_write_tokens?: number;
  };
};

export function getOpenAiPricingModelKey(
  model: string | null | undefined
): keyof typeof OPENAI_TOKEN_PRICES | null {
  const normalized = model?.trim();
  if (!normalized) return null;
  // Only documented date snapshots match; an unknown family/suffix stays unpriced.
  return (
    (
      Object.keys(OPENAI_TOKEN_PRICES) as Array<
        keyof typeof OPENAI_TOKEN_PRICES
      >
    )
      .sort((a, b) => b.length - a.length)
      .find(
        key =>
          normalized === key ||
          (normalized.startsWith(`${key}-`) &&
            /^\d{4}-\d{2}-\d{2}$/.test(normalized.slice(key.length + 1)))
      ) ?? null
  );
}

export function estimateOpenAiCostUsd(
  model: string | null | undefined,
  usage?: OpenAiUsage | null
): number | null {
  if (
    model === "omni-moderation-latest" ||
    /^omni-moderation-\d{4}-\d{2}-\d{2}$/.test(model ?? "")
  )
    return 0;
  const key = getOpenAiPricingModelKey(model);
  if (!key || !usage) return null;
  const prompt = usage.prompt_tokens;
  const completion = usage.completion_tokens;
  const cached = usage.prompt_tokens_details?.cached_tokens ?? 0;
  const written = usage.prompt_tokens_details?.cache_write_tokens ?? 0;
  if (
    ![prompt, completion, cached, written].every(
      value =>
        typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ) ||
    cached + written > prompt! ||
    (written > 0 && key !== "gpt-6-luna")
  )
    return null;
  const rates = OPENAI_TOKEN_PRICES[key];
  const longPrompt = key === "gpt-6-luna" && prompt! > 272_000;
  return Number(
    (
      ((prompt! - cached - written) * rates.input * (longPrompt ? 2 : 1) +
        written * rates.input * 1.25 * (longPrompt ? 2 : 1) +
        cached * rates.cached * (longPrompt ? 2 : 1) +
        completion! * rates.output * (longPrompt ? 1.5 : 1)) /
      1_000_000
    ).toFixed(6)
  );
}
