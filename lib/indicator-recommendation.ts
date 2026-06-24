// Decision record — maps verdict + evidence to an actionable recommendation
// analysts can accept or challenge. Pure logic; no store or UI dependencies.

import type { Evidence, Indicator, IndicatorOrgContext, Source, Verdict } from "./types";
import {
  SCORE_FLOOR_CRITICAL,
  SCORE_FLOOR_HIGH,
  SCORE_FLOOR_MEDIUM,
  SCORE_MAX,
  bucketFromScore,
  bucketLabel,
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

function hasProductionObservation(indicator: Indicator, evidence: Evidence[]): boolean {
  if (indicator.internalObservation) return true;
  return evidence.some(
    (e) => e.claimType === "network_telemetry" && e.signal === "supporting"
  );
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
  const productionObs = hasProductionObservation(indicator, evidence);
  const highRiskActivity = HIGH_RISK_ACTIVITY.has(indicator.activityClass);

  let action: RecommendationAction;
  if (indicator.isMassScanner && !indicator.internalObservation) {
    action = "allow";
  } else if (verdict.score >= SCORE_FLOOR_HIGH && highRiskActivity) {
    action = "block";
  } else if (verdict.score >= SCORE_FLOOR_HIGH) {
    action = "block";
  } else if (verdict.score >= SCORE_FLOOR_MEDIUM || verdict.flaggedLowConfidence) {
    action = "monitor";
  } else if (disagreement > 0.35) {
    action = "monitor";
  } else {
    action = "allow";
  }

  if (indicator.isMassScanner && !indicator.internalObservation && action === "block") {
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

  const reasons: RecommendationReason[] = [];
  const bucket = bucketFromScore(verdict.score);

  if (action === "block") {
    reasons.push({
      id: "bucket",
      text: `${bucketLabel(bucket)} threat score (${verdict.score}) from ${evidence.length} evidence record${evidence.length === 1 ? "" : "s"}`,
    });
  } else if (action === "monitor") {
    reasons.push({
      id: "bucket",
      text: `${bucketLabel(bucket)} score — warrants monitoring before enforcement`,
    });
  } else {
    reasons.push({
      id: "bucket",
      text: `Low threat score (${verdict.score}) — no enforcement recommended`,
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

  if (indicator.isMassScanner && !indicator.internalObservation) {
    reasons.push({
      id: "mass-scanner",
      text: "Classified mass scanner — relevance suppressed unless internally observed",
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
  } else if (productionObs) {
    reasons.push({
      id: "production",
      text: "Observed on at least one production endpoint",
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
