import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { ENV } from "../_core/env";
import { analyzeLexai, LexaiAnalysisError } from "../_core/lexai";
import {
  parseStoredLexaiResult,
  type LexaiFlow,
  type LexaiLanguage,
} from "../../shared/lexai";
import { loadLexaiImage, LexaiImageError } from "./lexai-image.service";
import {
  claimLexaiRequest,
  readLexaiRequest,
  replayLexaiRequest,
  startLexaiProvider,
  failLexaiRequest,
  completeLexaiRequest,
  LexaiRequestError,
} from "./lexai-request.service";

export type LexaiAnalysisInput = {
  requestKey?: string;
  sessionKey?: string;
  parentRequestKey?: string;
  imageUrl?: string;
  timeframe?: string;
  userAnalysis?: string;
  language: LexaiLanguage;
};
export const LEXAI_CONTEXT_MAX_AGE_MS = 4 * 60 * 60 * 1000;
export async function runLexaiAnalysis(
  deps: {
    database: D1Database;
    bucket?: Pick<R2Bucket, "get">;
    userId: number;
    subscriptionId: number;
  },
  flow: LexaiFlow,
  input: LexaiAnalysisInput
) {
  const requestKey = input.requestKey ?? crypto.randomUUID();
  let sessionKey = input.sessionKey ?? requestKey;
  let parent: Awaited<ReturnType<typeof readLexaiRequest>> = null;
  let parentResult: ReturnType<typeof parseStoredLexaiResult> = null;
  if (flow === "h4") {
    if (!input.parentRequestKey) throw new LexaiRequestError("parent");
    parent = await readLexaiRequest(
      deps.database,
      deps.userId,
      input.parentRequestKey
    );
    parentResult = parseStoredLexaiResult(parent?.analysisResult);
    if (
      !parent ||
      parent.state !== "completed" ||
      parent.flow !== "m15" ||
      parent.subscription_id !== deps.subscriptionId ||
      !parentResult?.instrument ||
      parentResult.timeframe !== "M15" ||
      parentResult.inputKind !== "candlestick_chart" ||
      parentResult.outcome === "needs_image"
    )
      throw new LexaiRequestError("parent");
    sessionKey = input.sessionKey ?? parent.session_key;
    if (sessionKey !== parent.session_key)
      throw new LexaiRequestError("parent");
  }
  const payload = JSON.stringify({
    flow,
    imageUrl: input.imageUrl ?? null,
    timeframe: input.timeframe ?? null,
    userAnalysis: input.userAnalysis ?? null,
    language: input.language,
    parentRequestKey: input.parentRequestKey ?? null,
  });
  const requestHash = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload))
    )
  )
    .map(v => v.toString(16).padStart(2, "0"))
    .join("");
  const claim = await claimLexaiRequest(deps.database, {
    userId: deps.userId,
    requestKey,
    requestHash,
    sessionKey,
    subscriptionId: deps.subscriptionId,
    flow,
    parentRequestKey: flow === "h4" ? input.parentRequestKey! : null,
  });
  if (!claim.owned) return replayLexaiRequest(claim.row);
  const row = claim.row;
  let providerStarted = false;
  try {
    // Cached replay above remains valid; a new combined analysis needs recent
    // context (one H4 period), never an arbitrary message from old history.
    if (
      parent &&
      (!Number.isFinite(Date.parse(parent.created_at)) ||
        Date.now() - Date.parse(parent.created_at) > LEXAI_CONTEXT_MAX_AGE_MS)
    )
      throw new LexaiRequestError("parent");
    let inlineImage: string | undefined;
    if (input.imageUrl) {
      if (!deps.bucket) throw new LexaiImageError("image_missing");
      inlineImage = await loadLexaiImage(
        deps.bucket,
        input.imageUrl,
        deps.userId,
        ENV.r2BucketUrl
      );
    }
    await startLexaiProvider(deps.database, row);
    providerStarted = true;
    const analysis = await analyzeLexai({
      flow,
      language: input.language,
      timeframe:
        flow === "m15" ? "M15" : flow === "h4" ? "H4" : input.timeframe,
      imageUrl: inlineImage,
      userAnalysis: input.userAnalysis,
      parentInstrument: parentResult?.instrument ?? undefined,
      // Keep the comparison categorical. Even free text can repeat M15 prices.
      previousAnalysis: parentResult
        ? JSON.stringify({
            instrument: parentResult.instrument,
            timeframe: parentResult.timeframe,
            outcome: parentResult.outcome,
            reason: parentResult.reason,
            side: parentResult.setup?.side ?? null,
          })
        : undefined,
      usage: {
        userId: deps.userId,
        endpoint: `lexai.${flow === "m15" ? "analyzeM15" : flow === "h4" ? "analyzeH4" : flow === "single" ? "analyzeSingle" : flow === "feedback" ? "analyzeFeedback" : "analyzeFeedbackWithImage"}`,
        featureName: "lexai",
        flowType: flow === "m15" || flow === "h4" ? "specialized" : flow,
        flowId: requestKey,
        actionType: flow,
      },
    });
    return await completeLexaiRequest(deps.database, row, {
      text: analysis.text,
      result: analysis.result,
      providerId: analysis.id,
      userContent:
        input.userAnalysis ??
        (flow === "single"
          ? (input.timeframe ?? "Single timeframe")
          : flow.toUpperCase()),
      imageUrl: input.imageUrl,
    });
  } catch (error) {
    const uncertain =
      error instanceof LexaiAnalysisError
        ? error.uncertain
        : providerStarted && !(error instanceof LexaiRequestError);
    const code =
      error instanceof LexaiAnalysisError
        ? error.code
        : error instanceof LexaiImageError
          ? "image_unavailable"
          : error instanceof LexaiRequestError
            ? error.code
            : "unknown";
    // If finalization committed but its network response was lost, this CAS
    // cannot overwrite completed. The client can recover the stored result.
    const diagnostic =
      error instanceof LexaiAnalysisError && error.diagnostic
        ? `invalid_output:${error.diagnostic}`
        : code;
    await failLexaiRequest(deps.database, row, diagnostic, uncertain).catch(
      () => {}
    );
    if (error instanceof LexaiRequestError) throw error;
    throw new LexaiRequestError(uncertain ? "unknown" : "failed", code);
  }
}
