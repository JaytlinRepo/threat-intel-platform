// Deterministic indicator brief — instant fallback when Azure is unavailable.

import type { IndicatorIntelProfile } from "./indicator-intel-profile";
import type { IndicatorAgentBrief } from "./indicator-brief-types";

export function buildDeterministicAgentBrief(
  profile: IndicatorIntelProfile
): IndicatorAgentBrief {
  return {
    headline: profile.assessment.headline,
    summary: profile.assessment.summary,
    bullets: profile.unifiedBullets,
    sourceLinks: profile.external.sourceLinks,
  };
}
