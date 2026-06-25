// Internet noise suppression — keeps customer views focused on tenant-relevant
// threats. Visibility rules live in indicator-threat-focus.ts (aligned with scoring).

import type { Evidence, Indicator, Source } from "@/lib/types";
import {
  applyThreatFocusViewFilter,
  evaluateIndicatorThreatFocus,
  INTERNET_NOISE_TAG,
  isExactIndicatorValueLookup,
} from "@/lib/indicator-threat-focus";

export { INTERNET_NOISE_TAG };

export type { InternetNoiseReason } from "@/lib/indicator-threat-focus";

export interface InternetNoiseClassification {
  suppressByDefault: boolean;
  reason: InternetNoiseReason;
  summary: string;
}

export function classifyInternetNoise(input: {
  indicator: Indicator;
  evidence: Evidence[];
  sources: Record<string, Source>;
}): InternetNoiseClassification {
  const decision = evaluateIndicatorThreatFocus(input);
  return {
    suppressByDefault: decision.suppressInThreatFocusView,
    reason: decision.suppressReason,
    summary: decision.summary,
  };
}

export function partitionIndicatorsByInternetNoise(
  indicators: Indicator[],
  evidence: Evidence[],
  sources: Record<string, Source>,
  options?: { exactLookupValue?: string; massScannersOnly?: boolean }
): {
  threatFocused: Indicator[];
  suppressed: Indicator[];
  suppressedCount: number;
} {
  const { visible, suppressed, suppressedCount } = applyThreatFocusViewFilter(
    indicators,
    evidence,
    sources,
    {
      focusOnThreats: true,
      exactLookupValue: options?.exactLookupValue,
      massScannersOnly: options?.massScannersOnly,
    }
  );
  return {
    threatFocused: visible,
    suppressed,
    suppressedCount,
  };
}

export { isExactIndicatorValueLookup };

/** Tag vendor-ingested mass scanners so browse filters stay stable before enrichment. */
export function internetNoiseTagsForVendorClaim(input: {
  existingTags: string[];
  isMassScanner?: boolean;
  signal: "supporting" | "contradicting" | "neutral";
}): string[] {
  if (!input.isMassScanner || input.signal !== "contradicting") {
    return input.existingTags;
  }
  if (input.existingTags.includes(INTERNET_NOISE_TAG)) {
    return input.existingTags;
  }
  return [...input.existingTags, INTERNET_NOISE_TAG];
}
