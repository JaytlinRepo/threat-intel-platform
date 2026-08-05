import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import { getStoredIndicatorBrief } from "@/lib/indicator-brief-cache";
import type {
  IndicatorAgentBrief,
  IndicatorBriefSource,
} from "@/lib/indicator-brief-types";
import type { IndicatorSuggestedStep } from "@/lib/indicator-suggested-actions";

export const BRIEF_BEAT_INTERVAL_MS = 2800;
export const BRIEF_HOLDING_AFTER_BEATS_MS = 3200;

/** Cap how long we block Assessment on Azure-status / Postgres brief cache probes. */
export const BRIEF_CACHE_PROBE_TIMEOUT_MS = 4_000;

/** Stop waiting for vendor enrichment and write the brief anyway. */
export const INDICATOR_BRIEF_VENDOR_WAIT_MAX_MS = 15_000;

/**
 * Soft client deadline before showing a deterministic brief while Azure
 * synthesis continues. Keep this short — Assessment must not sit on a
 * typewriter probe line for a minute. Late Azure still upgrades via
 * `scheduleBriefSynthesisWithSoftTimeout`.
 *
 * Regression contract: tests/indicator-brief-hook-helpers.test.ts,
 * tests/ide-brief-guardrails.test.ts, tests/use-indicator-agent-brief.test.tsx
 */
export const INDICATOR_BRIEF_GENERATION_TIMEOUT_MS = 12_000;

export type BriefSynthesisSource = "azure" | "deterministic";

export type ScheduleBriefSynthesisWithSoftTimeoutOptions<T extends { source: BriefSynthesisSource }> = {
  generationPromise: Promise<T>;
  timeoutMs?: number;
  interimFallback: () => T;
  isStale: () => boolean;
  reveal: (result: T, meta: { interim: boolean }) => void | Promise<void>;
  onGenerationError?: (error: unknown) => void | Promise<void>;
};

/**
 * Runs brief synthesis with a soft client timeout.
 *
 * **Do not replace this with `Promise.race`.** Racing the generation promise
 * against the timeout discards late Azure responses when synthesis finishes
 * just after the deadline (seen in prod/dev at ~47s vs 45s).
 *
 * Behavior:
 * - Before timeout: only the server result is revealed.
 * - After timeout (if server still pending): reveal interim deterministic once.
 * - When server resolves: always reveal; upgrades interim deterministic → azure.
 * - Never downgrade azure → deterministic once azure was shown.
 */
export function scheduleBriefSynthesisWithSoftTimeout<T extends { source: BriefSynthesisSource }>(
  options: ScheduleBriefSynthesisWithSoftTimeoutOptions<T>
): void {
  const timeoutMs = options.timeoutMs ?? INDICATOR_BRIEF_GENERATION_TIMEOUT_MS;
  let serverResolved = false;
  let revealedSource: BriefSynthesisSource | null = null;

  const guardedReveal = async (result: T, meta: { interim: boolean }) => {
    if (options.isStale()) return;
    if (meta.interim && serverResolved) return;
    if (revealedSource === "azure" && result.source === "deterministic") return;
    await options.reveal(result, meta);
    revealedSource = result.source;
  };

  void waitMs(timeoutMs).then(() => {
    if (options.isStale() || serverResolved) return;
    void guardedReveal(options.interimFallback(), { interim: true });
  });

  void options.generationPromise
    .then((result) => {
      serverResolved = true;
      return guardedReveal(result, { interim: false });
    })
    .catch(async (error: unknown) => {
      if (options.isStale()) return;
      serverResolved = true;
      if (options.onGenerationError) {
        await options.onGenerationError(error);
        return;
      }
      await guardedReveal(options.interimFallback(), { interim: false });
    });
}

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

/** Resolve `promise` or `fallback` when `timeoutMs` elapses — never leave Assessment hung on a probe. */
export function raceWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  fallback: T
): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: T) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    void promise.then(finish, () => finish(fallback));
    void waitMs(timeoutMs).then(() => finish(fallback));
  });
}

export type BriefGenerationResult = GenerateIndicatorBriefResponse;
