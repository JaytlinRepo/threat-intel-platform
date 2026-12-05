// Deterministic indicator brief — instant fallback when Azure is unavailable.

import type { IndicatorIntelProfile } from "./indicator-intel-profile";
import type { IndicatorAgentBrief } from "./indicator-brief-types";
import { formatAgentBriefProse } from "./indicator-brief-prose";

export function buildDeterministicAgentBrief(
  profile: IndicatorIntelProfile
): IndicatorAgentBrief {
  return formatAgentBriefProse({
    headline: profile.assessment.headline,
    summary: profile.assessment.summary,
    bullets: profile.unifiedBullets,
    sourceLinks: profile.external.sourceLinks,
  });
}
