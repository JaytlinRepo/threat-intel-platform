// Hub decision record — one deterministic bundle for ranking, lists, and detail.

import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { computeIndicatorRecommendation, type IndicatorRecommendation } from "./indicator-recommendation";
import { correlateIndicatorToAssets } from "./org-context";
import type {
  Evidence,
  Indicator,
  IndicatorOrgContext,
  RelevanceComponents,
  Source,
  TenantAsset,
  Verdict,
} from "./types";

export interface IndicatorHubSignals {
  irMatchCount: number;
  hasInternalObservation: boolean;
  isMassScanner: boolean;
  hasOrgExposure: boolean;
  partnerBreadth?: number;
}

export interface IndicatorDecisionRecord {
  verdict: Verdict;
  recommendation: IndicatorRecommendation;
  orgContext: IndicatorOrgContext;
  hubSignals: IndicatorHubSignals;
  /** Top-line rationale for list rows and tooltips */
  headline: string;
}

export function buildIndicatorDecisionRecord(input: {
  indicator: Indicator;
  evidence: Evidence[];
  sources: Record<string, Source>;
  tenantAssets?: TenantAsset[];
  irMatchIds?: string[];
  relevance?: RelevanceComponents;
  partnerBreadth?: number;
}): IndicatorDecisionRecord {
  const { indicator, evidence, sources, tenantAssets = [], irMatchIds = [] } = input;
  const verdict = computeIndicatorVerdict(indicator, evidence, sources);
  const orgContext = correlateIndicatorToAssets(indicator, tenantAssets);
  const recommendation = computeIndicatorRecommendation(
    indicator,
    verdict,
    evidence,
    sources,
    orgContext
  );

  const headline = recommendation.reasons[0]?.text ?? recommendation.actionLabel;

  return {
    verdict,
    recommendation,
    orgContext,
    hubSignals: {
      irMatchCount: irMatchIds.length,
      hasInternalObservation: Boolean(indicator.internalObservation),
      isMassScanner: Boolean(indicator.isMassScanner),
      hasOrgExposure: orgContext.matchedAssets.length > 0,
      partnerBreadth: input.partnerBreadth,
    },
    headline,
  };
}
