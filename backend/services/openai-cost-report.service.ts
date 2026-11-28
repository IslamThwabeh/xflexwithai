import { OPENAI_TOKEN_PRICES } from "../../shared/openAiPricing";

/** Fixed, internal identifiers only. Reprice legacy rows without rewriting the event ledger. */
export function openAiReportCostSql(): string {
  const column = (name: string) => `"openai_usage_events"."${name}"`;
  const model = column("model");
  const prompt = column("prompt_tokens");
  const output = column("completion_tokens");
  const cached = column("cached_prompt_tokens");
  const written = column("cache_write_prompt_tokens");
  const valid = `${prompt} >= 0 AND ${output} >= 0 AND ${prompt}=CAST(${prompt} AS INTEGER) AND ${output}=CAST(${output} AS INTEGER)
    AND COALESCE(${cached},0)=CAST(COALESCE(${cached},0) AS INTEGER) AND COALESCE(${written},0)=CAST(COALESCE(${written},0) AS INTEGER)
    AND COALESCE(${cached},0)>=0 AND COALESCE(${written},0)>=0 AND COALESCE(${cached},0)+COALESCE(${written},0)<=${prompt}`;
  const cases = Object.entries(OPENAI_TOKEN_PRICES)
    .sort(([a], [b]) => b.length - a.length)
    .map(([key, rates]) => {
      const long = key === "gpt-6-luna";
      const inputMultiplier = long
        ? `CASE WHEN ${prompt}>272000 THEN 2 ELSE 1 END`
        : "1";
      const outputMultiplier = long
        ? `CASE WHEN ${prompt}>272000 THEN 1.5 ELSE 1 END`
        : "1";
      return `WHEN (${model}='${key}' OR ${model} GLOB '${key}-[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]') AND ${valid} ${long ? "" : `AND COALESCE(${written},0)=0`}
      THEN ((${prompt}-COALESCE(${cached},0)-COALESCE(${written},0))*${rates.input}*(${inputMultiplier}) + COALESCE(${written},0)*${rates.input}*1.25*(${inputMultiplier}) + COALESCE(${cached},0)*${rates.cached}*(${inputMultiplier}) + ${output}*${rates.output}*(${outputMultiplier}))/1000000.0`;
    });
  return `CASE WHEN ${column("success")}<>1 THEN NULL
    WHEN ${model}='omni-moderation-latest' OR ${model} GLOB 'omni-moderation-[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' THEN 0
    WHEN ${column("pricing_version")} IS NOT NULL THEN ${column("estimated_cost_usd")}
    ${cases.join("\n")} ELSE NULL END`;
}
