// Composite relevance score — implements §2.7.
// Activity volume is explicitly NOT a signal. Internal observation is the strongest single signal.
// Computed per-tenant and per-analyst (the user param is the analyst).

import type {
  Indicator,
  IntelligenceRequirement,
  RelevanceComponents,
  User,
  Verdict,
} from "./types";
import { SCORE_BASE, SCORE_MAX } from "./scoring";

interface RelevanceInput {
  indicator: Indicator;
  verdict?: Verdict;
  activeIRs: IntelligenceRequirement[];
  analyst: User;
  irMatches: string[]; // IR ids this indicator aligns to
  assetCriticality: number; // 0..1, customer-side asset weighting
  threatGroupFit: number; // 0..1, how well group aligns to analyst's tracked groups
  sourceAgreement: number; // 0..1, from scoring layer 2
  /** Hub-only: fraction of partner workspaces that observed this IOC (0..1). */
  partnerBreadth?: number;
  /** CVE / KEV linkage urgency (0..1). */
  cveUrgency?: number;
}

export function computeRelevance(input: RelevanceInput): RelevanceComponents {
  const { indicator, verdict, activeIRs, irMatches, assetCriticality, threatGroupFit, sourceAgreement, partnerBreadth, cveUrgency = 0 } = input;

  // Internal observation is the strongest single signal.
  const internalObservation = indicator.internalObservation ? 1.0 : 0;

  // IR alignment — weighted by priority of matched IRs.
  const matchedIRs = activeIRs.filter((ir) => irMatches.includes(ir.id));
  const irAlignment = matchedIRs.length === 0
    ? 0
    : matchedIRs.reduce((s, ir) => s + (ir.priority === "p0" ? 1 : ir.priority === "p1" ? 0.7 : 0.4), 0) / matchedIRs.length;

  // Threat profile fit comes from the analyst's tracked groups vs the indicator's.
  const threatProfileFit = threatGroupFit;

  // Activity character — c2, lateral movement, exfiltration weight high; scanning weights low.
  const activityCharacter = activityCharacterWeight(indicator.activityClass);

  // Recency — half-life of 21 days on the indicator submission date.
  const ageDays = (Date.now() - new Date(indicator.createdAt).getTime()) / (1000 * 60 * 60 * 24);
  const recency = Math.max(0.1, Math.pow(0.5, ageDays / 21));

  // Asset criticality — caller computes; we just consume.
  // Source agreement — feeds into IR's weight on the verdict.

  // Verdict floor — if computed verdict is critical/high, that boosts relevance.
  // But mass scanner classification suppresses relevance unless internally observed.
  // Normalize the verdict contribution to a real 0..1 fraction of the score
  // scale. (Dividing by SCORE_BASE was a bug: SCORE_BASE is 0, so every score>0
  // produced Infinity and pinned the whole relevance sum to 1.0 — which
  // flattened the ranking so every indicator read "100". Clamped so it can
  // never go negative or exceed 1.)
  const verdictBoost = verdict
    ? clamp((verdict.score - SCORE_BASE) / (SCORE_MAX - SCORE_BASE), 0, 1)
    : 0;
  const massScannerSuppression = indicator.isMassScanner && !indicator.internalObservation ? -0.4 : 0;

  // Weighted sum. Internal observation gets the largest single weight.
  const total = clamp(
    0.30 * internalObservation +
      0.16 * irAlignment +
      0.10 * threatProfileFit +
      0.10 * activityCharacter +
      0.08 * recency +
      0.08 * assetCriticality +
      0.06 * sourceAgreement +
      0.07 * cveUrgency +
      0.07 * verdictBoost +
      0.08 * (partnerBreadth ?? 0) +
      massScannerSuppression,
    0,
    1
  );

  return {
    internalObservation,
    irAlignment,
    threatProfileFit,
    activityCharacter,
    recency,
    assetCriticality,
    sourceAgreement,
    cveUrgency,
    total,
  };
}

function activityCharacterWeight(a: Indicator["activityClass"]): number {
  switch (a) {
    case "c2":
    case "exfiltration":
    case "lateral_movement":
      return 1.0;
    case "credential_harvesting":
    case "malware_distribution":
    case "exploit_kit":
    case "phishing_infrastructure":
      return 0.8;
    case "ddos":
      return 0.5;
    case "scanning":
      return 0.2;
    case "unknown":
      return 0.3;
  }
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}
