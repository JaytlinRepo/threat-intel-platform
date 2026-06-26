import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import { getStoredIndicatorBrief } from "@/lib/indicator-brief-cache";
import type {
  IndicatorAgentBrief,
  IndicatorBriefSource,
} from "@/lib/indicator-brief-types";
import type { IndicatorSuggestedStep } from "@/lib/indicator-suggested-actions";

export const BRIEF_BEAT_INTERVAL_MS = 2800;
export const BRIEF_HOLDING_AFTER_BEATS_MS = 3200;

/** Stop waiting for vendor enrichment and write the brief anyway. */
export const INDICATOR_BRIEF_VENDOR_WAIT_MAX_MS = 15_000;

/** Fall back to deterministic brief if Azure synthesis hangs. */
export const INDICATOR_BRIEF_GENERATION_TIMEOUT_MS = 45_000;

export const BRIEF_CACHE_PROBE_BEATS = [
  "Checking whether we already wrote a brief for this indicator this week…",
  "Reviewing what we know from platform context and outside sources…",
  "If nothing is cached, I'll synthesize a fresh write-up in a moment.",
];

export function appendBriefBeat(text: string, beat: string): string {
  if (!text) return beat.trim();
  const normalized = beat.replace(/\s+/g, " ").trim();
  if (!normalized || text.includes(normalized)) return text;
  const trimmed = text.trimEnd();
  return `${trimmed} ${normalized}`;
}

export type BriefCacheSetters = {
  setBrief: (b: IndicatorAgentBrief | null) => void;
  setSuggestedSteps: (s: IndicatorSuggestedStep[]) => void;
  setSource: (s: IndicatorBriefSource) => void;
  setStepsSource: (s: IndicatorBriefSource) => void;
  setSynthesisLoading: (v: boolean) => void;
  setThinkingActive: (v: boolean) => void;
  setShowThinking: (v: boolean) => void;
  setThinkingTarget: (v: string) => void;
};

export function applyBriefCacheEntry(
  hit: ReturnType<typeof getStoredIndicatorBrief>,
  setters: BriefCacheSetters
): boolean {
  if (!hit) return false;
  setters.setBrief(hit.brief);
  setters.setSuggestedSteps(hit.suggestedSteps);
  setters.setSource(hit.source);
  setters.setStepsSource(hit.stepsSource);
  setters.setSynthesisLoading(false);
  setters.setThinkingActive(false);
  setters.setShowThinking(false);
  setters.setThinkingTarget("");
  return true;
}

export function waitMs(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export type BriefGenerationResult = GenerateIndicatorBriefResponse;
