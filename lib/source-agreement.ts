// Source agreement — given the evidence for an indicator, which sources call it
// malicious vs push back, and HOW STRONGLY. The raw head-count ("2 of 3 flag
// malicious") is kept for back-compat and for scoring-consensus, but the headline
// and UI now read from a STRENGTH-aware view so the agreement can't overstate
// consensus relative to the weighted score (a lone strong feed + a weak minority
// VT is "leaning malicious, limited corroboration", not "malicious consensus").
//
// Pure aggregation. No store reads, no side effects.

import type { Evidence, Source } from "./types";

/** A single source's stance, weighted by how much it should count. */
export interface SourceStance {
  sourceId: string;
  name: string;
  reliability: number;
  /** Strength-view direction. Absence-of-data "clean" (e.g. AbuseIPDB 0% with
   *  zero reports) collapses to `neutral` — absence is not evidence of benign. */
  direction: "malicious" | "not_malicious" | "neutral";
  /** Per-claim confidence (signal strength) 0..1. */
  confidence: number;
  /** reliability × confidence for a directional stance; 0 for neutral. */
  weight: number;
  /** weight ≥ STRONG_STANCE_WEIGHT — a stance strong enough to stand on its own. */
  strong: boolean;
  claimType: string;
}

export interface SourceAgreement {
  // ---- legacy head-count view (unchanged — scoring-consensus depends on it) ----
  /** Distinct source IDs that touched this indicator. */
  total: number;
  /** Distinct sources whose latest claim direction is "supporting". */
  supporting: number;
  /** Distinct sources whose latest claim direction is "contradicting". */
  contradicting: number;
  /** Distinct sources whose latest claim direction is "neutral" (or unset). */
  neutral: number;
  supportingNames: string[];
  contradictingNames: string[];
  neutralNames: string[];
  // ---- strength-aware view (drives the headline + UI) ----
  /** Per-source stances, strongest weight first. */
  stances: SourceStance[];
  /** Summed weight of malicious stances. */
  maliciousWeight: number;
  /** Summed weight of not-malicious stances. */
  benignWeight: number;
  /** Malicious stances strong enough to stand alone. */
  strongMalicious: number;
  /** Not-malicious stances strong enough to stand alone. */
  strongBenign: number;
  /** Net weighted lean — what the headline and colour key off. */
  lean: "malicious" | "benign" | "contested" | "inconclusive";
}

/** A stance whose weight clears this bar can carry a verdict on its own; below it
 *  the signal is a weak minority / low-confidence read that needs corroboration. */
export const STRONG_STANCE_WEIGHT = 0.5;

/** Absence-of-data masquerading as a benign vote: AbuseIPDB reports 0% abuse with
 *  ZERO reports. That's "nobody has reported it", not "it's clean" — it must not
 *  count as a not-malicious stance. (isWhitelisted / VT-clean-consensus are real
 *  benign signals and are unaffected.) Tied to the AbuseIPDB claim summary format. */
function isNoDataBenignClaim(ev: Evidence): boolean {
  if (ev.signal !== "contradicting" || ev.claimType !== "reputation_assertion") return false;
  const v = ev.claimValue ?? "";
  return /\b0%\s*abuse/i.test(v) && /no reports/i.test(v);
}

/**
 * Compute source agreement for one indicator. A source's direction comes from its
 * latest *directional* claim (supporting / contradicting). Neutral telemetry
 * (passive DNS, network context) must not override a vendor reputation verdict.
 */
export function computeSourceAgreement(
  indicatorId: string,
  evidence: Evidence[],
  sourcesById: Record<string, Source>
): SourceAgreement {
  const bySource = new Map<string, Evidence[]>();
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    if (ev.subjectId !== indicatorId) continue;
    const rows = bySource.get(ev.sourceId) ?? [];
    rows.push(ev);
    bySource.set(ev.sourceId, rows);
  }

  const byAssertedAtDesc = (left: Evidence, right: Evidence) =>
    new Date(right.assertedAt).getTime() - new Date(left.assertedAt).getTime();

  function directionalClaimForSource(rows: Evidence[]): Evidence | undefined {
    const directional = rows.filter(
      (ev) => ev.signal === "supporting" || ev.signal === "contradicting"
    );
    if (directional.length > 0) {
      return [...directional].sort(byAssertedAtDesc)[0];
    }
    return [...rows].sort(byAssertedAtDesc)[0];
  }

  let supporting = 0;
  let contradicting = 0;
  let neutral = 0;
  const supportingList: { name: string; reliability: number }[] = [];
  const contradictingList: { name: string; reliability: number }[] = [];
  const neutralList: { name: string; reliability: number }[] = [];
  const stances: SourceStance[] = [];

  for (const [sourceId, rows] of bySource) {
    const ev = directionalClaimForSource(rows);
    if (!ev) continue;
    const source = sourcesById[sourceId];
    const name = source?.name ?? sourceId;
    const reliability = source?.reliability ?? 0;

    // --- legacy head-count (unchanged direction semantics) ---
    if (ev.signal === "supporting") {
      supporting += 1;
      supportingList.push({ name, reliability });
    } else if (ev.signal === "contradicting") {
      contradicting += 1;
      contradictingList.push({ name, reliability });
    } else {
      neutral += 1;
      neutralList.push({ name, reliability });
    }

    // --- strength stance (absence-of-data benign → neutral) ---
    const direction: SourceStance["direction"] =
      ev.signal === "supporting"
        ? "malicious"
        : ev.signal === "contradicting" && !isNoDataBenignClaim(ev)
          ? "not_malicious"
          : "neutral";
    const confidence = ev.sourceConfidence ?? 0.5;
    const weight = direction === "neutral" ? 0 : reliability * confidence;
    stances.push({
      sourceId,
      name,
      reliability,
      direction,
      confidence,
      weight,
      strong: weight >= STRONG_STANCE_WEIGHT,
      claimType: ev.claimType,
    });
  }

  const byReliabilityDesc = (a: { reliability: number }, b: { reliability: number }) =>
    b.reliability - a.reliability;
  supportingList.sort(byReliabilityDesc);
  contradictingList.sort(byReliabilityDesc);
  neutralList.sort(byReliabilityDesc);
  stances.sort((a, b) => b.weight - a.weight);

  const maliciousWeight = stances
    .filter((s) => s.direction === "malicious")
    .reduce((sum, s) => sum + s.weight, 0);
  const benignWeight = stances
    .filter((s) => s.direction === "not_malicious")
    .reduce((sum, s) => sum + s.weight, 0);
  const strongMalicious = stances.filter((s) => s.direction === "malicious" && s.strong).length;
  const strongBenign = stances.filter((s) => s.direction === "not_malicious" && s.strong).length;

  const directionalWeight = maliciousWeight + benignWeight;
  let lean: SourceAgreement["lean"];
  if (directionalWeight === 0) {
    lean = "inconclusive";
  } else {
    const r = maliciousWeight / directionalWeight;
    lean = r >= 0.6 ? "malicious" : r <= 0.4 ? "benign" : "contested";
  }

  return {
    total: bySource.size,
    supporting,
    contradicting,
    neutral,
    supportingNames: supportingList.map((s) => s.name),
    contradictingNames: contradictingList.map((s) => s.name),
    neutralNames: neutralList.map((s) => s.name),
    stances,
    maliciousWeight,
    benignWeight,
    strongMalicious,
    strongBenign,
    lean,
  };
}

function names(stances: SourceStance[], max = 3): string {
  return stances.slice(0, max).map((s) => s.name).join(", ");
}

/**
 * Analyst-facing headline — strength-aware so it stays coherent with the weighted
 * score. It conveys direction AND how well-corroborated it is: a lone strong feed
 * reads "leaning malicious, limited corroboration", not "malicious consensus".
 */
export function formatSourceAgreementHeadline(agreement: SourceAgreement): string {
  const { total, lean, stances } = agreement;
  if (total === 0) return "No sources yet";
  if (lean === "inconclusive") {
    return `${total} source${total === 1 ? "" : "s"} · no clear direction`;
  }

  const mal = stances.filter((s) => s.direction === "malicious");
  const ben = stances.filter((s) => s.direction === "not_malicious");

  if (lean === "contested") {
    return `Mixed signals — ${names(mal)} flag malicious, ${names(ben)} report clean`;
  }

  const leaningMal = lean === "malicious";
  const primary = leaningMal ? mal : ben;
  const strongCount = leaningMal ? agreement.strongMalicious : agreement.strongBenign;
  const dirWord = leaningMal ? "malicious" : "clean";
  const strongNames = primary.filter((s) => s.strong).map((s) => s.name);
  const weakNames = primary.filter((s) => !s.strong).map((s) => s.name);

  if (strongCount >= 2) {
    return `Strong ${dirWord} consensus — ${strongNames.slice(0, 3).join(", ")}`;
  }
  if (strongCount === 1) {
    const verb = leaningMal ? "flags it" : "reports it clean";
    if (weakNames.length > 0) {
      return `Leaning ${dirWord} — ${strongNames[0]} ${verb}; ${weakNames
        .slice(0, 2)
        .join(", ")} weaker. Limited corroboration.`;
    }
    return `Single ${dirWord} signal — ${strongNames[0]}. Limited corroboration.`;
  }
  // Only weak, low-confidence signals point this way.
  return `Weak ${dirWord} signal — ${weakNames.slice(0, 3).join(", ")} (low-confidence).`;
}

/** True conflict: a source with a STRONG malicious stance and another with a
 *  STRONG benign stance. Weak/absence disagreement no longer trips the badge. */
export function sourceAgreementHasContradiction(agreement: SourceAgreement): boolean {
  return agreement.strongMalicious > 0 && agreement.strongBenign > 0;
}
