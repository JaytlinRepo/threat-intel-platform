// Three-layer scoring — implements §4.2 of the design doc.
// Layer 1: per-evidence contribution. Layer 2: independence-weighted aggregation.
// Layer 3: verdict assembly with completeness adjustment.

import type {
  ClaimType,
  Evidence,
  Indicator,
  Source,
  Verdict,
  VerdictFactor,
  Bucket,
  IndicatorType,
} from "./types";

// Inherent claim weight — different evidence types carry different weight.
const CLAIM_WEIGHTS: Record<ClaimType, number> = {
  human_analyst_assertion: 18,
  sandbox_detonation: 22,
  yara_match: 20,
  sigma_match: 16,
  network_telemetry: 24, // internal observation — heavily weighted
  ttp_observation: 14,
  campaign_association: 12,
  malware_association: 16,
  infrastructure_overlap: 8, // transitive-leaning
  victimology: 10,
  reputation_assertion: 6, // many feeds echo each other
  greynoise_classification: 20, // direct observation outweighs feed echoes
  passive_dns: 4,
  resolution: 3,
  whois_record: 3,
  tls_observation: 5,
};

// Claim-type-specific recency decay half-lives in days.
const RECENCY_HALF_LIFE: Record<ClaimType, number> = {
  network_telemetry: 14,
  sandbox_detonation: 60,
  yara_match: 365,
  sigma_match: 90,
  human_analyst_assertion: 180,
  ttp_observation: 365,
  campaign_association: 365,
  malware_association: 365,
  infrastructure_overlap: 90,
  victimology: 365,
  reputation_assertion: 21,
  greynoise_classification: 30,
  passive_dns: 30,
  resolution: 30,
  whois_record: 180,
  tls_observation: 30,
};

// Expected evidence schema per indicator type — drives completeness (§4.3).
export const EXPECTED_EVIDENCE: Record<IndicatorType, ClaimType[]> = {
  ip: [
    "passive_dns",
    "whois_record",
    "tls_observation",
    "reputation_assertion",
    "greynoise_classification",
    "network_telemetry",
    "human_analyst_assertion",
  ],
  domain: [
    "resolution",
    "whois_record",
    "tls_observation",
    "reputation_assertion",
    "passive_dns",
    "network_telemetry",
    "human_analyst_assertion",
  ],
  url: [
    "resolution",
    "reputation_assertion",
    "sandbox_detonation",
    "network_telemetry",
    "human_analyst_assertion",
  ],
  hash_sha256: [
    "sandbox_detonation",
    "yara_match",
    "reputation_assertion",
    "malware_association",
    "human_analyst_assertion",
  ],
  hash_md5: [
    "sandbox_detonation",
    "reputation_assertion",
    "malware_association",
    "human_analyst_assertion",
  ],
  email: ["reputation_assertion", "human_analyst_assertion", "ttp_observation"],
};

function recencyMultiplier(observedAt: string, claimType: ClaimType, now: Date): number {
  const observed = new Date(observedAt).getTime();
  const days = (now.getTime() - observed) / (1000 * 60 * 60 * 24);
  const halfLife = RECENCY_HALF_LIFE[claimType] ?? 90;
  // Exponential decay; floor at 0.1 so very old evidence doesn't vanish entirely.
  return Math.max(0.1, Math.pow(0.5, days / halfLife));
}

// Layer 1: signed contribution for one evidence record.
export function computeContribution(
  ev: Evidence,
  source: Source,
  now: Date = new Date()
): VerdictFactor {
  const baseWeight = CLAIM_WEIGHTS[ev.claimType] ?? 5;
  const recency = recencyMultiplier(ev.observedAt, ev.claimType, now);
  const reliability = source.reliability;
  const direction = ev.signal === "supporting" ? 1 : ev.signal === "contradicting" ? -1 : 0;
  const transitivePenalty = ev.isTransitive ? 0.4 : 1.0;
  const sourceConfidence = ev.sourceConfidence;

  const contribution =
    direction * baseWeight * reliability * recency * transitivePenalty * sourceConfidence;

  return {
    evidenceId: ev.id,
    claimType: ev.claimType,
    sourceId: ev.sourceId,
    contribution,
    weight: baseWeight,
    recencyMultiplier: recency,
    explanation: buildExplanation(ev, source, contribution),
  };
}

function buildExplanation(ev: Evidence, source: Source, contribution: number): string {
  const dir = contribution > 0 ? "supports threat" : contribution < 0 ? "contradicts threat" : "neutral";
  const transitive = ev.isTransitive ? " (transitive)" : "";
  return `${ev.claimType} from ${source.name}${transitive} — ${dir} by ${Math.abs(contribution).toFixed(1)}`;
}

// Layer 2: aggregate with independence weighting — discounts correlated sources.
function aggregate(factors: VerdictFactor[], sources: Record<string, Source>): {
  total: number;
  effectiveN: number;
  uncertainty: number;
} {
  if (factors.length === 0) return { total: 0, effectiveN: 0, uncertainty: 50 };

  // Group by independent dimension. Each dimension contributes once at full weight,
  // additional sources in the same dimension contribute at diminishing weight.
  const byDimension: Record<string, VerdictFactor[]> = {};
  for (const f of factors) {
    const src = sources[f.sourceId];
    const dim = src?.independentDimension ?? f.sourceId;
    (byDimension[dim] ||= []).push(f);
  }

  let total = 0;
  let effectiveN = 0;
  for (const group of Object.values(byDimension)) {
    // Sort by absolute contribution descending so the strongest member fully counts.
    const sorted = [...group].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
    sorted.forEach((f, idx) => {
      const discount = idx === 0 ? 1 : Math.pow(0.5, idx); // 1.0, 0.5, 0.25, ...
      total += f.contribution * discount;
      effectiveN += discount;
    });
  }

  // Uncertainty shrinks with effectiveN, widens when factors disagree.
  const disagreement = computeDisagreement(factors);
  const uncertainty = Math.max(5, Math.min(45, 30 / Math.sqrt(Math.max(1, effectiveN)) + 15 * disagreement));

  return { total, effectiveN, uncertainty };
}

function computeDisagreement(factors: VerdictFactor[]): number {
  if (factors.length < 2) return 0;
  const pos = factors.filter((f) => f.contribution > 0).reduce((s, f) => s + f.contribution, 0);
  const neg = Math.abs(factors.filter((f) => f.contribution < 0).reduce((s, f) => s + f.contribution, 0));
  const total = pos + neg;
  if (total === 0) return 0;
  // Maximum disagreement = 1 when pos === neg.
  return Math.min(pos, neg) / total;
}

// Layer 3: verdict assembly with completeness adjustment.
export function computeVerdict(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>,
  now: Date = new Date()
): Verdict {
  const factors = evidence.map((ev) => computeContribution(ev, sources[ev.sourceId], now));
  const { total, uncertainty } = aggregate(factors, sources);

  // Map signed contribution total into a 0..100 verdict score.
  // Internal observation in §4.6 is the strongest signal; mass scanner classification
  // acts as a near-veto on the score (but doesn't suppress relevance — handled separately).
  let raw = 50 + total * 0.6;
  if (indicator.internalObservation) raw += 8;
  if (indicator.isMassScanner) raw = Math.min(raw, 35);

  const score = Math.max(0, Math.min(100, raw));
  const low = Math.max(0, score - uncertainty / 2);
  const high = Math.min(100, score + uncertainty / 2);

  const completeness = computeCompleteness(indicator, evidence);
  const flaggedLowConfidence = completeness < 0.5;

  return {
    indicatorId: indicator.id,
    score,
    uncertaintyLow: low,
    uncertaintyHigh: high,
    completeness,
    decomposition: factors,
    computedAt: now.toISOString(),
    modelVersion: "v0.1.0",
    flaggedLowConfidence,
  };
}

// Completeness = fraction of expected evidence types present (§4.3).
export function computeCompleteness(indicator: Indicator, evidence: Evidence[]): number {
  const expected = EXPECTED_EVIDENCE[indicator.type];
  if (!expected || expected.length === 0) return 1;
  const present = new Set(evidence.map((e) => e.claimType));
  const matches = expected.filter((c) => present.has(c)).length;
  return matches / expected.length;
}

export function bucketFromScore(score: number): Bucket {
  if (score >= 85) return "critical";
  if (score >= 70) return "high";
  if (score >= 45) return "medium";
  if (score >= 25) return "low";
  if (score >= 10) return "benign";
  return "unknown";
}

export function bucketLabel(b: Bucket): string {
  return {
    critical: "Critical",
    high: "High",
    medium: "Medium",
    low: "Low",
    benign: "Likely benign",
    unknown: "Insufficient",
  }[b];
}

// Adapter — spread into a design-system ScoreChip. Keeps the primitive ignorant
// of the Verdict domain object (per components/design-system/ rule).
export function verdictChipProps(v: Verdict) {
  return {
    score: v.score,
    uncertaintyLow: v.uncertaintyLow,
    uncertaintyHigh: v.uncertaintyHigh,
    completeness: v.completeness,
    severity: bucketFromScore(v.score),
  };
}
