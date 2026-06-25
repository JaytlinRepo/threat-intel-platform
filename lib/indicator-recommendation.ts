// Decision record — maps verdict + evidence to an actionable recommendation
// analysts can accept or challenge. Pure logic; no store or UI dependencies.

import type { Evidence, Indicator, IndicatorOrgContext, Source, Verdict } from "./types";
import {
  hasTenantThreatSignal,
  hasVendorBenignSignal,
  tenantVendorThreatConflict,
} from "@/lib/scoring-signals";
import {
  isMassScannerWithoutInternalObservation,
  verdictPresentation,
} from "@/lib/indicator-verdict";
import {
  SCORE_FLOOR_CRITICAL,
  SCORE_FLOOR_HIGH,
  SCORE_FLOOR_MEDIUM,
  SCORE_MAX,
} from "./scoring";

/** Minimum recommendation confidence when the verdict bucket is already decisive. */
const CONFIDENCE_FLOOR_HIGH = 65;
const CONFIDENCE_FLOOR_CRITICAL = 75;

export type RecommendationAction = "block" | "monitor" | "allow";

export interface RecommendationReason {
  id: string;
  text: string;
  evidenceId?: string;
}

export interface IndicatorRecommendation {
  action: RecommendationAction;
  actionLabel: string;
  confidencePct: number;
  reasons: RecommendationReason[];
  evidenceIds: string[];
  orgContext?: IndicatorOrgContext;
}

const ACTION_NOUN: Record<Indicator["type"], string> = {
  ip: "IP",
  domain: "domain",
  url: "URL",
  hash_sha256: "hash",
  hash_md5: "hash",
  email: "sender",
};

const HIGH_RISK_ACTIVITY = new Set([
  "c2",
  "phishing_infrastructure",
  "credential_harvesting",
  "malware_distribution",
  "lateral_movement",
  "exfiltration",
]);

function actionLabel(indicator: Indicator, action: RecommendationAction): string {
  const noun = ACTION_NOUN[indicator.type];
  if (action === "block") return `Block this ${noun}`;
  if (action === "monitor") return `Monitor this ${noun}`;
  return `Allow this ${noun}`;
}

function topFactors(verdict: Verdict, limit = 2): Verdict["decomposition"] {
  return [...verdict.decomposition]
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
    .slice(0, limit);
}

export function computeIndicatorRecommendation(
  indicator: Indicator,
  verdict: Verdict,
  evidence: Evidence[],
  sources: Record<string, Source>,
  orgContext?: IndicatorOrgContext | null
): IndicatorRecommendation {
  const disagreement = verdict.aggregation.disagreement;
  const tenantThreat = hasTenantThreatSignal(indicator, evidence);
  const vendorBenign = hasVendorBenignSignal(evidence, sources);
  const tenantVendorConflict = tenantVendorThreatConflict(indicator, evidence, sources);
  const highRiskActivity = HIGH_RISK_ACTIVITY.has(indicator.activityClass);
  const massScannerNoise = isMassScannerWithoutInternalObservation(indicator);
  const presentation = verdictPresentation(indicator, verdict, evidence);

  let action: RecommendationAction;
  if (verdict.score >= SCORE_FLOOR_HIGH && highRiskActivity) {
    action = "block";
  } else if (verdict.score >= SCORE_FLOOR_HIGH) {
    action = "block";
  } else if (tenantVendorConflict) {
    action = "monitor";
  } else if (massScannerNoise && !tenantThreat && vendorBenign) {
    action = "allow";
  } else if (massScannerNoise && !tenantThreat) {
    action = "monitor";
  } else if (verdict.score >= SCORE_FLOOR_MEDIUM || verdict.flaggedLowConfidence) {
    action = "monitor";
  } else if (disagreement > 0.35) {
    action = "monitor";
  } else {
    action = "allow";
  }

  if (massScannerNoise && !tenantThreat && action === "block") {
    action = "monitor";
  }
  if (tenantVendorConflict && action === "block") {
    action = "monitor";
  }

  const scoreFactor = verdict.score / SCORE_MAX;
  const agreementFactor = 1 - disagreement * 0.5;
  let confidencePct = Math.round(
    Math.min(92, Math.max(35, scoreFactor * 100 * verdict.completeness * agreementFactor))
  );
  if (verdict.score >= SCORE_FLOOR_CRITICAL) {
    confidencePct = Math.max(confidencePct, CONFIDENCE_FLOOR_CRITICAL);
  } else if (verdict.score >= SCORE_FLOOR_HIGH) {
    confidencePct = Math.max(confidencePct, CONFIDENCE_FLOOR_HIGH);
  }
  if (orgContext?.criticalServiceHit) {
    confidencePct = Math.min(95, confidencePct + 5);
  }
  if (tenantThreat) {
    confidencePct = Math.min(95, confidencePct + 8);
  }
  if (tenantVendorConflict) {
    confidencePct = Math.max(confidencePct, 55);
  } else if (vendorBenign && action === "allow" && !tenantThreat) {
    confidencePct = Math.min(68, Math.max(confidencePct, confidencePct + 6));
  }

  const reasons: RecommendationReason[] = [];

  if (action === "block") {
    reasons.push({
      id: "bucket",
      text: `${presentation.bucketLabel} threat score (${verdict.score}) from ${evidence.length} evidence record${evidence.length === 1 ? "" : "s"}`,
    });
  } else if (action === "monitor") {
    reasons.push({
      id: "bucket",
      text: `${presentation.bucketLabel} score (${verdict.score}) — warrants monitoring before enforcement`,
    });
  } else if (massScannerNoise && vendorBenign) {
    reasons.push({
      id: "mass-scanner",
      text: `Vendor enrichment suggests internet noise — ${presentation.bucketLabel} threat score (${verdict.score}); no enforcement recommended without tenant sightings`,
    });
  } else {
    reasons.push({
      id: "bucket",
      text: `${presentation.bucketLabel} threat score (${verdict.score}) — no enforcement recommended`,
    });
  }

  for (const factor of topFactors(verdict)) {
    if (Math.abs(factor.contribution) < 2) continue;
    reasons.push({
      id: factor.evidenceId,
      text: factor.explanation,
      evidenceId: factor.evidenceId,
    });
  }

  if (tenantVendorConflict) {
    reasons.push({
      id: "tenant-vendor-conflict",
      text: "Your environment observed this IOC while external vendors classify it as benign — prioritize internal telemetry",
    });
  } else if (tenantThreat) {
    reasons.push({
      id: "production",
      text: "Observed in your environment — tenant telemetry outweighs vendor-only context",
    });
  } else if (massScannerNoise && vendorBenign) {
    reasons.push({
      id: "vendor-benign",
      text: "Vendor enrichment classifies this as benign internet noise (weighted, not decisive)",
    });
  } else if (massScannerNoise) {
    reasons.push({
      id: "mass-scanner-detail",
      text: "Classified mass scanner — suppressed unless seen inside your network",
    });
  } else if (orgContext && orgContext.matchedAssets.length > 0) {
    reasons.push({
      id: "org-exposure",
      text: orgContext.exposureSummary,
    });
    for (const match of orgContext.matchedAssets.slice(0, 2)) {
      reasons.push({
        id: `asset-${match.asset.id}`,
        text: `${match.asset.name} (${match.asset.businessService}) — ${match.matchReason}`,
      });
    }
  } else if (vendorBenign) {
    reasons.push({
      id: "vendor-context",
      text: "External vendor context lowers the score but does not override absent tenant sightings",
    });
  } else {
    reasons.push({
      id: "no-dependency",
      text: "No known business dependency detected in tenant telemetry",
    });
  }

  if (disagreement > 0.25) {
    reasons.push({
      id: "disagreement",
      text: "Sources disagree — review contradicting evidence before acting",
    });
  }

  const supportingSources = new Set(
    evidence.filter((e) => e.signal === "supporting").map((e) => sources[e.sourceId]?.name ?? e.sourceId)
  );
  if (supportingSources.size > 0 && action !== "allow") {
    reasons.push({
      id: "sources",
      text: `Supporting sources: ${[...supportingSources].slice(0, 3).join(", ")}`,
    });
  }

  const evidenceIds = [
    ...new Set(
      reasons
        .map((r) => r.evidenceId)
        .filter((id): id is string => Boolean(id))
    ),
  ];

  return {
    action,
    actionLabel: actionLabel(indicator, action),
    confidencePct,
    reasons: reasons.slice(0, 7),
    evidenceIds,
    orgContext: orgContext ?? undefined,
  };
}

export function buildChallengeCaseNote(input: {
  recommendation: IndicatorRecommendation;
  indicator: Indicator;
  evidence: Evidence[];
  sources: Record<string, Source>;
  analystRationale: string;
}): string {
  const { recommendation, indicator, evidence, sources, analystRationale } = input;
  const reasonLines = recommendation.reasons.map((r) => `• ${r.text}`).join("\n");
  const trail = evidence
    .slice()
    .sort((a, b) => (a.observedAt < b.observedAt ? 1 : -1))
    .slice(0, 8)
    .map((e) => {
      const src = sources[e.sourceId]?.name ?? e.sourceId;
      const value = e.claimValue.length > 120 ? `${e.claimValue.slice(0, 117)}…` : e.claimValue;
      return `• [${e.claimType}] ${src} — ${value} (${e.signal})`;
    })
    .join("\n");

  return [
    `Challenged platform recommendation: ${recommendation.actionLabel} (${recommendation.confidencePct}% confidence).`,
    "",
    "Analyst rationale:",
    analystRationale.trim(),
    "",
    "Recommendation reasons at challenge time:",
    reasonLines,
    "",
    `Evidence trail (${evidence.length} record${evidence.length === 1 ? "" : "s"}, showing ${Math.min(8, evidence.length)}):`,
    trail || "• No evidence on record",
    "",
    `Indicator: ${indicator.type} · ${indicator.value}`,
  ].join("\n");
}
