import { describe, expect, it, beforeEach } from "vitest";
import {
  clearIndicatorBriefCache,
  getCachedIndicatorBrief,
  indicatorBriefCacheKey,
  indicatorBriefCacheSize,
  setCachedIndicatorBrief,
} from "@/lib/indicator-brief-cache";
import type { IndicatorBriefToolContext } from "@/lib/indicator-brief-types";

function makeContext(id: string, facts: string[] = []): IndicatorBriefToolContext {
  return {
    indicator: {
      id,
      type: "ip",
      value: "203.0.113.1",
      state: "published",
      activityClass: "c2",
      internalObservation: false,
      tags: [],
    },
    platform: {
      narrativeSummary: "Test summary",
      verdictLine: "Score 800/1000.",
      scoreReasoning: [],
      recommendation: {
        action: "block",
        actionLabel: "Block this IP",
        confidencePct: 80,
        reasons: [],
      },
      platformLinks: [],
      suggestedActions: [],
    },
    externalToolFacts: facts,
    sourceLinks: [],
    agentTools: {
      mitre: { techniques: [], byTactic: [] },
      documents: { evidenceNotes: [] },
    },
  };
}

describe("indicator brief cache", () => {
  beforeEach(() => {
    clearIndicatorBriefCache();
  });

  it("stores and retrieves a brief by fingerprint key", () => {
    const ctx = makeContext("ind_1", ["Russia hosting"]);
    const key = indicatorBriefCacheKey(ctx);
    const brief = {
      headline: "Block this IP",
      summary: "Test",
      bullets: ["Russia hosting"],
      sourceLinks: [],
    };
    setCachedIndicatorBrief(key, brief, [], "azure", "deterministic");
    expect(getCachedIndicatorBrief(key)?.brief).toEqual(brief);
  });

  it("evicts oldest entries beyond the LRU cap", () => {
    for (let i = 0; i < 22; i++) {
      const key = indicatorBriefCacheKey(makeContext(`ind_${i}`));
      setCachedIndicatorBrief(
        key,
        { headline: `h${i}`, summary: "s", bullets: [], sourceLinks: [] },
        [],
        "deterministic",
        "deterministic"
      );
    }
    expect(indicatorBriefCacheSize()).toBe(20);
    expect(getCachedIndicatorBrief(indicatorBriefCacheKey(makeContext("ind_0")))).toBeUndefined();
    expect(getCachedIndicatorBrief(indicatorBriefCacheKey(makeContext("ind_21")))).toBeDefined();
  });
});
