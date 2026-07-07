/**
 * Regression contract for IDE lookup brief synthesis.
 * Enforced by tests/ide-brief-guardrails.test.ts — do not weaken without revisiting
 * the 2026-07 stuck-thinking incidents (blocking server-action probe, hidden tabs).
 */

/** Enterprise cache-probe copy — must never appear in IDE lookup thinking UI. */
export const ENTERPRISE_BRIEF_CACHE_PROBE_SNIPPET =
  "Checking whether we already wrote a brief for this indicator";

/** IDE lookup thinking always opens with this prefix. */
export const IDE_LOOKUP_THINKING_PREFIX = "Looking at";

/**
 * Imports / identifiers forbidden in `use-ide-brief.ts`.
 * IDE briefs must use `/api/lookup/brief` immediately — not a blocking server-action probe.
 */
export const IDE_BRIEF_FORBIDDEN_HOOK_IMPORTS = [
  "getIndicatorBriefAzureStatusAction",
  "BRIEF_CACHE_PROBE_BEATS",
  "getIndicatorBriefAzureStatus",
  "ideGetSessionAction",
  "synthesisStartedRef",
] as const;

/** `use-ide-brief.ts` must schedule HTTP brief synthesis via this client helper. */
export const IDE_BRIEF_REQUIRED_HOOK_IMPORT = "requestLookupBriefGeneration";

/** `use-ide-brief.ts` must use the soft-timeout scheduler (never Promise.race the API). */
export const IDE_BRIEF_REQUIRED_SCHEDULER = "scheduleBriefSynthesisWithSoftTimeout";

/**
 * Enterprise indicator hook effect deps must stay narrow — do not re-add `externalLoading`
 * or synthesis invalidates on every enrichment tick.
 */
export const ENTERPRISE_BRIEF_FORBIDDEN_EFFECT_DEPS = ["externalLoading", "profileReady"] as const;
