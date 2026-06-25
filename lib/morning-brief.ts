// Morning brief — top priorities for the Live dashboard. Decisions, not feeds.

import { buildIndicatorDecisionRecord } from "@/lib/indicator-decision-record";
import { matchingIRs } from "@/lib/ir-match";
import { buildIndicatorThreatActorContext } from "@/lib/indicator-threat-actor-context";
import type {
  Campaign,
  Evidence,
  Indicator,
  IndicatorOrgContext,
  IntelligenceRequirement,
  RelevanceComponents,
  Source,
  TenantAsset,
  ThreatGroup,
  Verdict,
} from "./types";
import type { IndicatorRecommendation } from "./indicator-recommendation";
import type { IndicatorHubSignals } from "./indicator-decision-record";

export interface RankedIndicatorRow {
  i: Indicator;
  verdict: Verdict;
  relevance: RelevanceComponents;
}

export interface MorningBriefPriority {
  rank: number;
  indicator: Indicator;
  verdict: Verdict;
  relevance: RelevanceComponents;
  recommendation: IndicatorRecommendation;
  orgContext: IndicatorOrgContext;
  hubSignals: IndicatorHubSignals;
  irMatches: IntelligenceRequirement[];
  headline: string;
  threatActorSummary?: string;
}

export function priorityHeadline(
  indicator: Indicator,
  recommendation: IndicatorRecommendation,
  groups: ThreatGroup[],
  orgContext?: IndicatorOrgContext
): string {
  const activity = indicator.activityClass.replace(/_/g, " ");
  const actor = groups.find((g) => indicator.threatGroupIds.includes(g.id))?.canonicalName;
  const criticalAsset = orgContext?.matchedAssets.find((m) => m.asset.criticality === "critical");

  if (criticalAsset && recommendation.action === "block") {
    return `Threat intersects ${criticalAsset.asset.name} — ${activity}`;
  }
  if (indicator.internalObservation && recommendation.action === "block") {
    return `${activity} observed on production${actor ? ` · ${actor}` : ""}`;
  }
  if (recommendation.action === "block") {
    return `High-confidence ${activity}${actor ? ` linked to ${actor}` : ""}`;
  }
  if (recommendation.action === "monitor") {
    return `Emerging ${activity} — monitor before enforcing`;
  }
  return `Lower-priority ${activity} — review when capacity allows`;
}

export function buildMorningBrief(
  ranked: RankedIndicatorRow[],
  evidence: Evidence[],
  sources: Record<string, Source>,
  groups: ThreatGroup[],
  assets: TenantAsset[],
  intelligenceRequirements: IntelligenceRequirement[],
  campaigns: Campaign[] = [],
  allIndicators: Indicator[] = [],
  limit = 3
): MorningBriefPriority[] {
  return ranked.slice(0, limit).map((row, index) => {
    const ev = evidence.filter((e) => e.subjectId === row.i.id);
    const irMatches = matchingIRs(row.i, intelligenceRequirements);
    const record = buildIndicatorDecisionRecord({
      indicator: row.i,
      evidence: ev,
      sources,
      tenantAssets: assets,
      irMatchIds: irMatches.map((ir) => ir.id),
    });
    const actorContext = buildIndicatorThreatActorContext(
      row.i,
      ev,
      sources,
      groups,
      campaigns,
      allIndicators.length > 0 ? allIndicators : ranked.map((r) => r.i)
    );

    return {
      rank: index + 1,
      indicator: row.i,
      verdict: row.verdict,
      relevance: row.relevance,
      recommendation: record.recommendation,
      orgContext: record.orgContext,
      hubSignals: record.hubSignals,
      irMatches,
      headline: priorityHeadline(row.i, record.recommendation, groups, record.orgContext),
      threatActorSummary: actorContext.hasContext ? actorContext.summaryLine : undefined,
    };
  });
}
