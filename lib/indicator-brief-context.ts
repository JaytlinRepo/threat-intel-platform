// Build serializable tool context for the indicator brief agent.

import type { IndicatorIntelProfile } from "./indicator-intel-profile";
import { runBriefAgentTools } from "./indicator-brief-agent-tools";
import { buildEnrichmentAgentToolContext } from "./enrichment/enrichment-agent-tools";
import type { IndicatorBriefToolContext } from "./indicator-brief-types";
import type { IndicatorRecommendation } from "./indicator-recommendation";
import { suggestedStepsToLabels } from "./indicator-suggested-actions";
import type { Evidence, Indicator, IndicatorOrgContext, Source, ThreatGroup } from "./types";
import type { SourceAgreement } from "./source-agreement";
import {
  buildVendorEnrichmentBriefFacts,
  vendorEnrichmentSourceLinks,
} from "./vendor-enrichment-brief";

export function buildIndicatorBriefToolContext(input: {
  indicator: Indicator;
  intelProfile: IndicatorIntelProfile;
  recommendation: IndicatorRecommendation;
  orgContext: IndicatorOrgContext;
  sourceAgreement: SourceAgreement;
  evidence: Evidence[];
  sources: Record<string, Source>;
  threatGroups: ThreatGroup[];
  workflow?: IndicatorBriefToolContext["platform"]["workflow"];
}): IndicatorBriefToolContext {
  const {
    indicator,
    intelProfile,
    recommendation,
    orgContext,
    sourceAgreement,
    evidence,
    sources,
    threatGroups,
    workflow,
  } = input;

  const suggestedSteps = intelProfile.suggestedSteps;

  const vendorEnrichmentFacts = buildVendorEnrichmentBriefFacts(
    intelProfile.enrichmentResult,
    indicator.type,
    indicator.value
  );
  const mergedSourceLinks = [
    ...intelProfile.external.sourceLinks,
    ...vendorEnrichmentSourceLinks(vendorEnrichmentFacts),
  ].filter(
    (link, index, arr) => arr.findIndex((l) => l.href === link.href) === index
  );

  return {
    indicator: {
      id: indicator.id,
      type: indicator.type,
      value: indicator.value,
      state: indicator.state,
      activityClass: indicator.activityClass,
      internalObservation: indicator.internalObservation,
      tags: indicator.tags,
    },
    platform: {
      narrativeSummary: intelProfile.assessment.summary,
      verdictLine: intelProfile.assessment.verdictLine,
      scoreReasoning: intelProfile.assessment.reasoning.slice(0, 5),
      recommendation: {
        action: recommendation.action,
        actionLabel: recommendation.actionLabel,
        confidencePct: recommendation.confidencePct,
        reasons: recommendation.reasons.map((r) => r.text).slice(0, 6),
      },
      sourceAgreement:
        sourceAgreement.total > 0
          ? {
              supporting: sourceAgreement.supporting,
              contradicting: sourceAgreement.contradicting,
              total: sourceAgreement.total,
            }
          : undefined,
      orgExposure:
        orgContext.matchedAssets.length > 0 ? orgContext.exposureSummary : undefined,
      platformLinks: intelProfile.platform.links.map((l) => ({
        label: l.label,
        detail: l.detail,
      })),
      suggestedActions: suggestedStepsToLabels(suggestedSteps),
      workflow,
    },
    externalToolFacts: intelProfile.external.bullets,
    vendorEnrichmentFacts,
    sourceLinks: mergedSourceLinks,
    agentTools: runBriefAgentTools({
      indicator,
      threatGroups,
      evidence,
      sources,
      enrichmentTools: buildEnrichmentAgentToolContext({
        indicatorType: indicator.type,
        enrichment: intelProfile.enrichmentResult,
      }),
    }),
  };
}
