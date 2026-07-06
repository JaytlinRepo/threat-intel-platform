import type { IndicatorBriefSource } from "./indicator-brief-types";

/** When Azure is live, do not reuse week-long deterministic brief caches. */
export function shouldReuseCachedBrief(
  source: IndicatorBriefSource,
  stepsSource: IndicatorBriefSource,
  azureConfigured: boolean
): boolean {
  if (!azureConfigured) return true;
  return source === "azure" || stepsSource === "azure";
}
