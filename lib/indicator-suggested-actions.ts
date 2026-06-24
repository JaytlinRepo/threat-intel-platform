// Actionable next steps for indicator detail — deterministic, tied to recommendation
// and platform context. Shown in their own UI section (not the narrative brief).

import type { IndicatorRecommendation } from "./indicator-recommendation";
import { bucketFromScore, bucketLabel } from "./scoring";
import type { IntelligenceRequirement, Indicator, Verdict } from "./types";
import type { SourceAgreement } from "./source-agreement";
import type { IndicatorOrgContext } from "./types";
import type { RelatedIndicators } from "./indicator-relations";

export type SuggestedStepKind = "enforce" | "investigate" | "validate" | "correlate" | "govern";

export interface IndicatorSuggestedStep {
  id: string;
  kind: SuggestedStepKind;
  title: string;
  detail?: string;
}

const KIND_ORDER: Record<SuggestedStepKind, number> = {
  enforce: 0,
  govern: 1,
  investigate: 2,
  validate: 3,
  correlate: 4,
};

function pushStep(
  steps: IndicatorSuggestedStep[],
  seen: Set<string>,
  step: IndicatorSuggestedStep
) {
  const key = `${step.kind}:${step.title}`;
  if (seen.has(key)) return;
  seen.add(key);
  steps.push(step);
}

function enforceStep(
  recommendation: IndicatorRecommendation,
  indicator: Indicator
): IndicatorSuggestedStep {
  const { action, actionLabel, confidencePct } = recommendation;
  if (action === "block") {
    return {
      id: "enforce-block",
      kind: "enforce",
      title: actionLabel,
      detail: `${confidencePct}% platform confidence — apply blocking controls and verify no partner or CDN false positive.`,
    };
  }
  if (action === "monitor") {
    return {
      id: "enforce-monitor",
      kind: "enforce",
      title: actionLabel,
      detail: `${confidencePct}% confidence — alert on new sessions and gather internal corroboration before blocking.`,
    };
  }
  return {
    id: "enforce-allow",
    kind: "enforce",
    title: actionLabel,
    detail:
      indicator.isMassScanner && !indicator.internalObservation
        ? "Mass-scanner classification — suppress noise unless production telemetry contradicts."
        : `${confidencePct}% confidence — document allow rationale if stakeholders question the decision.`,
  };
}

function externalValidationHint(externalBullets: string[]): string | undefined {
  const joined = externalBullets.join(" ").toLowerCase();
  if (/\d+\s*of\s*\d+\s*virustotal engines/i.test(joined)) {
    return "Vendor engines flagged this IOC — align enforcement with internal sightings.";
  }
  if (/\d+% abuseipdb confidence/i.test(joined)) {
    return "High AbuseIPDB confidence — pair with SIEM/EDR before sole reliance on community reports.";
  }
  if (joined.includes("tor exit")) {
    return "Tor exit node — expect mixed traffic; prioritize internal session context.";
  }
  return undefined;
}

export function buildIndicatorSuggestedSteps(input: {
  indicator: Indicator;
  verdict: Verdict;
  recommendation: IndicatorRecommendation;
  orgContext: IndicatorOrgContext;
  sourceAgreement: SourceAgreement;
  matchedIrs: IntelligenceRequirement[];
  cases: Array<{ id: string; title: string; status: string }>;
  related: RelatedIndicators | null;
  memberClusterCount: number;
  discoveredAssociationCount: number;
  externalBullets?: string[];
}): IndicatorSuggestedStep[] {
  const {
    indicator,
    verdict,
    recommendation,
    orgContext,
    sourceAgreement,
    matchedIrs,
    cases,
    related,
    memberClusterCount,
    discoveredAssociationCount,
    externalBullets = [],
  } = input;

  const steps: IndicatorSuggestedStep[] = [];
  const seen = new Set<string>();
  const bucket = bucketFromScore(verdict.score);
  const openCases = cases.filter((c) => c.status === "open" || c.status === "in_progress");

  pushStep(steps, seen, enforceStep(recommendation, indicator));

  const criticalAsset = orgContext.matchedAssets.find((m) => m.asset.criticality === "critical");
  if (criticalAsset && recommendation.action === "block") {
    pushStep(steps, seen, {
      id: "govern-critical-asset",
      kind: "govern",
      title: `Confirm blast radius on ${criticalAsset.asset.name}`,
      detail: `${criticalAsset.asset.businessService} — ${criticalAsset.matchReason}`,
    });
  } else if (orgContext.matchedAssets.length > 0 && recommendation.action !== "allow") {
    pushStep(steps, seen, {
      id: "govern-org-exposure",
      kind: "govern",
      title: "Review business exposure before enforcement",
      detail: orgContext.exposureSummary,
    });
  }

  if (indicator.state === "provisional") {
    pushStep(steps, seen, {
      id: "investigate-provisional",
      kind: "investigate",
      title: "Peer-review and promote this submission",
      detail: "Provisional IOC — validate narrative and evidence before downstream consumers act.",
    });
  }

  if (indicator.internalObservation && bucket !== "low") {
    pushStep(steps, seen, {
      id: "investigate-production",
      kind: "investigate",
      title: "Prioritize triage — observed in your environment",
      detail: `Production telemetry supports ${bucketLabel(bucket)} ${indicator.activityClass.replace(/_/g, " ")} activity.`,
    });
  }

  if (openCases.length > 0) {
    pushStep(steps, seen, {
      id: "investigate-open-case",
      kind: "investigate",
      title: `Continue in open case: ${openCases[0]!.title}`,
      detail:
        openCases.length > 1
          ? `${openCases.length} linked cases — coordinate dispositions across investigations.`
          : undefined,
    });
  } else if (
    indicator.internalObservation &&
    (bucket === "high" || bucket === "critical") &&
    recommendation.action !== "allow"
  ) {
    pushStep(steps, seen, {
      id: "investigate-open-case-new",
      kind: "investigate",
      title: "Open a case to track investigation",
      detail: "High-severity internal hit with no linked case — capture dispositions and analyst notes.",
    });
  }

  if (sourceAgreement.contradicting > 0) {
    pushStep(steps, seen, {
      id: "validate-disagreement",
      kind: "validate",
      title: "Reconcile contradicting sources",
      detail: `${sourceAgreement.contradicting} source${sourceAgreement.contradicting === 1 ? "" : "s"} contradict the majority — review Evidence before enforcing.`,
    });
  }

  const externalHint = externalValidationHint(externalBullets);
  if (externalHint && recommendation.action !== "allow") {
    pushStep(steps, seen, {
      id: "validate-vendor",
      kind: "validate",
      title: "Corroborate external vendor signals",
      detail: externalHint,
    });
  }

  if (matchedIrs.length > 0) {
    pushStep(steps, seen, {
      id: "correlate-ir",
      kind: "correlate",
      title: `Validate against ${matchedIrs[0]!.pir}`,
      detail:
        matchedIrs.length > 1
          ? `Also matches: ${matchedIrs
              .slice(1, 3)
              .map((ir) => ir.pir)
              .join(", ")}`
          : matchedIrs[0]!.description,
    });
  }

  if (discoveredAssociationCount > 0) {
    pushStep(steps, seen, {
      id: "correlate-discovered",
      kind: "correlate",
      title: "Review discovered associations",
      detail: `${discoveredAssociationCount} emergent link${discoveredAssociationCount === 1 ? "" : "s"} from vendor-shaped evidence — see Associations tab.`,
    });
  } else if (memberClusterCount > 0) {
    pushStep(steps, seen, {
      id: "correlate-clusters",
      kind: "correlate",
      title: "Review group membership",
      detail: `Member of ${memberClusterCount} evidence-backed cluster${memberClusterCount === 1 ? "" : "s"} — inspect peer IOCs before isolated enforcement.`,
    });
  } else if (related && related.totalDistinct > 0) {
    pushStep(steps, seen, {
      id: "correlate-related",
      kind: "correlate",
      title: `Review ${related.totalDistinct} related indicator${related.totalDistinct === 1 ? "" : "s"}`,
      detail: "Peers share attribution, campaign, or cluster membership.",
    });
  }

  return steps
    .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind])
    .slice(0, 5);
}

/** Flat labels for agent tool context and legacy consumers. */
export function suggestedStepsToLabels(steps: IndicatorSuggestedStep[]): string[] {
  return steps.map((s) => (s.detail ? `${s.title} — ${s.detail}` : s.title));
}

export function suggestedStepKindLabel(kind: SuggestedStepKind): string {
  switch (kind) {
    case "enforce":
      return "Enforce";
    case "govern":
      return "Govern";
    case "investigate":
      return "Investigate";
    case "validate":
      return "Validate";
    case "correlate":
      return "Correlate";
  }
}
