/** Verified text, structured output and image support; re-evaluate before changing. */
export const ACADEMY_AI_MODEL = "gpt-6-luna";

export function prepareOpenAiChatBody(
  body: Record<string, unknown>
): Record<string, unknown> {
  if (body.model !== ACADEMY_AI_MODEL) return body;
  const { max_tokens, temperature, top_p, ...rest } = body;
  return {
    ...rest,
    store: false,
    reasoning_effort: "none",
    // No hidden reasoning budget; keep each existing caller's output bound.
    max_completion_tokens: rest.max_completion_tokens ?? max_tokens ?? 700,
  };
}
