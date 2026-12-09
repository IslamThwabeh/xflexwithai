import * as db from "../db";
import { ENV } from "./env";
import { logger } from "./logger";
import { prepareOpenAiChatBody } from "./openaiModels";

const OPENAI_API_URL = "https://api.openai.com/v1/chat/completions";
const OPENAI_MODERATION_API_URL = "https://api.openai.com/v1/moderations";

import {
  estimateOpenAiCostUsd,
  OPENAI_PRICING_VERSION,
  type OpenAiUsage,
} from "../../shared/openAiPricing";
export {
  estimateOpenAiCostUsd,
  getOpenAiPricingModelKey,
} from "../../shared/openAiPricing";

export type OpenAiChatCompletionResponse = {
  id?: string;
  model?: string;
  choices?: Array<{
    finish_reason?: string | null;
    message?: {
      content?: string;
      refusal?: string | null;
    };
  }>;
  usage?: OpenAiUsage;
  [key: string]: unknown;
};

export class OpenAiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly providerCode?: string
  ) {
    super(message);
  }
}

export type OpenAiUsageContext = {
  userId?: number | null;
  telegramUserId?: string | null;
  customerId?: string | null;
  endpoint?: string | null;
  featureName?: string | null;
  flowType?: string | null;
  flowId?: string | null;
  actionType?: string | null;
  requestMode?: "vision" | "text" | null;
  imageDetail?: "auto" | "low" | "high" | null;
  timeframe?: string | null;
  currencyPair?: string | null;
  metadata?: string | null;
};

export type OpenAiModerationResult = {
  flagged: boolean;
  categories: Record<string, boolean>;
  category_scores: Record<string, number>;
  category_applied_input_types?: Record<string, string[]>;
};

export type OpenAiModerationResponse = {
  id?: string;
  model?: string;
  results?: OpenAiModerationResult[];
};

async function recordUsageSafely(
  input: Parameters<typeof db.recordOpenAiUsageEvent>[0]
) {
  try {
    await db.recordOpenAiUsageEvent(input);
  } catch (error) {
    logger.error("Failed to persist OpenAI usage event", {
      endpoint: input.endpoint,
      featureName: input.featureName,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function invokeOpenAiChatCompletion<
  TResponse extends OpenAiChatCompletionResponse = OpenAiChatCompletionResponse,
>(params: {
  body: Record<string, unknown>;
  usage: OpenAiUsageContext;
  timeoutMs?: number;
}): Promise<TResponse> {
  if (!ENV.openaiApiKey) {
    throw new Error("OPENAI_API_KEY is not configured");
  }

  const requestedModel =
    typeof params.body.model === "string" ? params.body.model : null;

  let response: Response;
  try {
    response = await fetch(OPENAI_API_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${ENV.openaiApiKey}`,
      },
      body: JSON.stringify(prepareOpenAiChatBody(params.body)),
      ...(params.timeoutMs
        ? { signal: AbortSignal.timeout(params.timeoutMs) }
        : {}),
    });
  } catch (error) {
    const errorMessage =
      params.usage.featureName === "lexai"
        ? "OpenAI transport failed; acceptance is unknown"
        : error instanceof Error
          ? error.message
          : String(error);
    await recordUsageSafely({
      ...params.usage,
      model: requestedModel,
      success: false,
      errorMessage,
    });
    throw error;
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    let providerCode: string | undefined;
    try {
      const code = JSON.parse(detail)?.error?.code;
      if (typeof code === "string" && /^[a-z_]{1,60}$/.test(code))
        providerCode = code;
    } catch {}
    // Inline private image bytes must never be echoed into usage logs.
    const errorMessage = `OpenAI request failed (${response.status} ${response.statusText})${params.usage.featureName === "lexai" ? (providerCode ? `: ${providerCode}` : "") : detail ? `: ${detail}` : ""}`;

    await recordUsageSafely({
      ...params.usage,
      model: requestedModel,
      success: false,
      errorMessage,
    });

    throw new OpenAiRequestError(errorMessage, response.status, providerCode);
  }

  const data = (await response.json()) as TResponse;
  const responseModel =
    typeof data.model === "string" ? data.model : requestedModel;
  const responseId = typeof data.id === "string" ? data.id : null;

  await recordUsageSafely({
    ...params.usage,
    model: responseModel,
    requestId: responseId,
    promptTokens: data.usage?.prompt_tokens ?? null,
    completionTokens: data.usage?.completion_tokens ?? null,
    totalTokens: data.usage?.total_tokens ?? null,
    cachedPromptTokens:
      data.usage?.prompt_tokens_details?.cached_tokens ?? null,
    cacheWritePromptTokens:
      data.usage?.prompt_tokens_details?.cache_write_tokens ?? null,
    pricingVersion: OPENAI_PRICING_VERSION,
    estimatedCostUsd: estimateOpenAiCostUsd(responseModel, data.usage),
    success: true,
  });

  return data;
}

export async function invokeOpenAiModeration(params: {
  input: string;
  model?: string;
  usage: OpenAiUsageContext;
}): Promise<OpenAiModerationResponse> {
  if (!ENV.openaiApiKey) {
    throw new Error("OPENAI_API_KEY is not configured");
  }

  const requestedModel = params.model ?? "omni-moderation-latest";
  let response: Response;
  try {
    response = await fetch(OPENAI_MODERATION_API_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${ENV.openaiApiKey}`,
      },
      body: JSON.stringify({
        model: requestedModel,
        input: params.input,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    await recordUsageSafely({
      ...params.usage,
      model: requestedModel,
      success: false,
      errorMessage,
    });
    throw error;
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    const errorMessage = `OpenAI moderation failed (${response.status} ${response.statusText})${detail ? `: ${detail}` : ""}`;
    await recordUsageSafely({
      ...params.usage,
      model: requestedModel,
      success: false,
      errorMessage,
    });
    throw new Error(errorMessage);
  }

  const data = (await response.json()) as OpenAiModerationResponse;
  await recordUsageSafely({
    ...params.usage,
    model: data.model ?? requestedModel,
    requestId: data.id ?? null,
    estimatedCostUsd: estimateOpenAiCostUsd(data.model ?? requestedModel),
    pricingVersion: OPENAI_PRICING_VERSION,
    success: true,
  });
  return data;
}
