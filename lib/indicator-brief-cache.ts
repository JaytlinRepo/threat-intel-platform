// Session-scoped LRU cache for Azure indicator briefs — avoids repeat LLM calls
// when reopening the same indicator. Bounded to keep client memory light.

import type {
  IndicatorAgentBrief,
  IndicatorBriefSource,
  IndicatorBriefToolContext,
} from "./indicator-brief-types";
import type { IndicatorSuggestedStep } from "./indicator-suggested-actions";

const MAX_ENTRIES = 20;

type CacheEntry = {
  brief: IndicatorAgentBrief;
  suggestedSteps: IndicatorSuggestedStep[];
  source: IndicatorBriefSource;
  stepsSource: IndicatorBriefSource;
};

const cache = new Map<string, CacheEntry>();

/** Compact fingerprint — not a full JSON snapshot of tool context. */
export function indicatorBriefCacheKey(ctx: IndicatorBriefToolContext): string {
  return [
    ctx.indicator.id,
    ctx.platform.recommendation.action,
    String(ctx.platform.recommendation.confidencePct),
    ctx.platform.verdictLine,
    ctx.externalToolFacts.join("\n"),
    ctx.platform.suggestedActions.join("\n"),
    ctx.agentTools?.mitre.techniques.map((t) => t.id).join(","),
    ctx.agentTools?.documents.evidenceNotes.map((n) => n.summary).join("\n"),
  ].join("\x1e");
}

export function getCachedIndicatorBrief(key: string): CacheEntry | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  // Touch for LRU ordering.
  cache.delete(key);
  cache.set(key, hit);
  return hit;
}

export function setCachedIndicatorBrief(
  key: string,
  brief: IndicatorAgentBrief,
  suggestedSteps: IndicatorSuggestedStep[],
  source: IndicatorBriefSource,
  stepsSource: IndicatorBriefSource
): void {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, { brief, suggestedSteps, source, stepsSource });
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export function clearIndicatorBriefCache(): void {
  cache.clear();
}

/** @internal test helper */
export function indicatorBriefCacheSize(): number {
  return cache.size;
}
