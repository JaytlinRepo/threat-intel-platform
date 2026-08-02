// Build a slim indicator brief tool context for Analyst IDE sessions.

import type { IndicatorBriefToolContext } from "@/lib/indicator-brief-types";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import type { IndicatorRecommendation } from "@/lib/indicator-recommendation";
import type { ActivityClass, IndicatorType } from "@/lib/types";
import {
  buildVendorEnrichmentBriefFacts,
  vendorEnrichmentSourceLinks,
} from "@/lib/vendor-enrichment-brief";
import { buildEnrichmentAgentToolContext } from "@/lib/enrichment/enrichment-agent-tools";
import type { InfrastructurePivot } from "@/lib/indicator-brief-agent-tools";

export function buildIdeBriefToolContext(input: {
  sessionId: string;
  indicatorType: IndicatorType;
  indicatorValue: string;
  activityClass: ActivityClass;
  intelProfile: IndicatorIntelProfile;
  /** Real block/monitor/allow decision from the lookup verdict. When absent,
   *  falls back to a neutral "review vendor context" prompt. */
  recommendation?: IndicatorRecommendation | null;
  /** One-hop infrastructure corroboration for thin single-source subjects. */
  infrastructurePivot?: InfrastructurePivot | null;
  /** Ranked response-guidance lines (composed from the verdict + enrichment) so
   *  the synthesized brief reasons about "what this means for you / what to do". */
  responseGuidance?: string[];
}): IndicatorBriefToolContext {
  const vendorEnrichmentFacts = buildVendorEnrichmentBriefFacts(
    input.intelProfile.enrichmentResult,
    input.indicatorType,
    input.indicatorValue
  );
  const mergedSourceLinks = [
    ...input.intelProfile.external.sourceLinks,
    ...vendorEnrichmentSourceLinks(vendorEnrichmentFacts),
  ].filter(
    (link, index, arr) => arr.findIndex((l) => l.href === link.href) === index
  );

  return {
    indicator: {
      id: input.sessionId,
      type: input.indicatorType,
      value: input.indicatorValue,
      state: "published",
      activityClass: input.activityClass,
      internalObservation: false,
      tags: [],
    },
    platform: {
      narrativeSummary: input.intelProfile.assessment.summary,
      verdictLine: input.intelProfile.assessment.verdictLine,
      scoreReasoning: input.intelProfile.assessment.reasoning.slice(0, 5),
      recommendation: input.recommendation
        ? {
            action: input.recommendation.action,
            actionLabel: input.recommendation.actionLabel,
            confidencePct: input.recommendation.confidencePct,
            reasons: input.recommendation.reasons.map((r) => r.text).slice(0, 4),
          }
        : {
            action: "review",
            actionLabel: "Review vendor context",
            confidencePct: 50,
            reasons: input.intelProfile.unifiedBullets.slice(0, 4),
          },
      platformLinks: [],
      suggestedActions: input.intelProfile.suggestedSteps.map((s) => s.title).slice(0, 4),
      ...(input.responseGuidance && input.responseGuidance.length > 0
        ? { responseGuidance: input.responseGuidance }
        : {}),
    },
    externalToolFacts: input.intelProfile.unifiedBullets.slice(0, 6),
    vendorEnrichmentFacts: vendorEnrichmentFacts,
    sourceLinks: mergedSourceLinks,
    agentTools: {
      mitre: { techniques: [], byTactic: [] },
      documents: { evidenceNotes: [] },
      enrichment: buildEnrichmentAgentToolContext({
        indicatorType: input.indicatorType,
        enrichment: input.intelProfile.enrichmentResult,
      }),
      ...(input.infrastructurePivot
        ? { infrastructurePivot: input.infrastructurePivot }
        : {}),
    },
  };
}
