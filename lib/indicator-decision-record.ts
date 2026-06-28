// Hub decision record — one deterministic bundle for ranking, lists, and detail.

import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { computeIndicatorRecommendation, type IndicatorRecommendation } from "./indicator-recommendation";
import { correlateIndicatorToAssets } from "./org-context";
import {
  computeIndicatorCveSignal,
  type IndicatorCveSignal,
} from "@/lib/vulnerabilities/cve-indicator-signals";
import type {
  Evidence,
  Indicator,
  IndicatorCveLink,
  IndicatorOrgContext,
  RelevanceComponents,
  Source,
  TenantAsset,
  Verdict,
  Vulnerability,
} from "./types";

export interface IndicatorHubSignals {
  irMatchCount: number;
  hasInternalObservation: boolean;
  isMassScanner: boolean;
  hasOrgExposure: boolean;
  hasKevLinkedCve: boolean;
  partnerBreadth?: number;
}

export interface IndicatorDecisionRecord {
  verdict: Verdict;
  recommendation: IndicatorRecommendation;
  orgContext: IndicatorOrgContext;
  cveSignal: IndicatorCveSignal | null;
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
  indicatorCveLinks?: IndicatorCveLink[];
  vulnerabilities?: Vulnerability[];
}): IndicatorDecisionRecord {
  const { indicator, evidence, sources, tenantAssets = [], irMatchIds = [] } = input;
  const cveSignal = computeIndicatorCveSignal({
    indicatorId: indicator.id,
    indicatorCveLinks: input.indicatorCveLinks ?? [],
    vulnerabilities: input.vulnerabilities ?? [],
    evidence,
    tenantAssets,
  });
  const verdict = computeIndicatorVerdict(indicator, evidence, sources, null, undefined, cveSignal);
  const orgContext = correlateIndicatorToAssets(indicator, tenantAssets);
  const recommendation = computeIndicatorRecommendation(
    indicator,
    verdict,
    evidence,
    sources,
    orgContext,
    cveSignal
  );

  const headline =
    cveSignal && (cveSignal.kevLinked || cveSignal.exploitationLinked)
      ? cveSignal.decisionRationale
      : recommendation.reasons[0]?.text ?? recommendation.actionLabel;

  return {
    verdict,
    recommendation,
    orgContext,
    cveSignal,
    hubSignals: {
      irMatchCount: irMatchIds.length,
      hasInternalObservation: Boolean(indicator.internalObservation),
      isMassScanner: Boolean(indicator.isMassScanner),
      hasOrgExposure: orgContext.matchedAssets.length > 0,
      hasKevLinkedCve: Boolean(cveSignal?.kevLinked),
      partnerBreadth: input.partnerBreadth,
    },
    headline,
  };
}
