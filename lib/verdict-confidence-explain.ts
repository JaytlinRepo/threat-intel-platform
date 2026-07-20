/**
 * Deterministic, factual explanation of a verdict's CONFIDENCE — the real
 * drivers, so the agent (deterministic path and LLM synthesis grounding) never
 * invents a mechanism. Confidence is a function of evidence coverage
 * (completeness), source agreement (uncertainty band), and the number of
 * independent sources — NOT of activity classification, which has no term in
 * `computeScoreConfidence`.
 */

import { scoreConfidencePct } from "./scoring";
import type { Verdict } from "./types";

/** One-line factual confidence rationale for a verdict — safe to hand to the
 *  synthesis prompt as a claim so the model explains the real drivers. */
export function describeVerdictConfidence(verdict: Verdict): string {
  const pct = scoreConfidencePct(verdict);
  const coverage = Math.round(verdict.completeness * 100);
  const halfBand = Math.round((verdict.uncertaintyHigh - verdict.uncertaintyLow) / 2);
  const sources = verdict.aggregation.effectiveN;
  const sourcesText = `${sources.toFixed(sources < 10 ? 1 : 0)} independent source${sources === 1 ? "" : "s"}`;

  // Completeness is forced to full when a decisive clean consensus (benign-consensus
  // ceiling or a dominant clean AV majority) is the driver — so the coverage % is
  // certainty, not a literal count of expected sources present. Say so, otherwise
  // the explainer misreports "100% of expected sources present".
  const knownInfra = verdict.assembly.knownInfraCeiling != null;
  const certaintyDriven =
    verdict.assembly.benignConsensusCeiling != null ||
    verdict.assembly.cleanConsensusCertainty ||
    knownInfra;

  let driver: string;
  if (verdict.assembly.benignConsensusCeiling != null) {
    driver =
      "high because detection-grade sources classify it clean and the malicious signals are soft attribution/community noise — the low score is a confident benign verdict, not thin data";
  } else if (verdict.assembly.cleanConsensusCertainty) {
    driver =
      "high because an overwhelming clean AV majority is decisive about the true state — completeness reads full from that certainty, not from every expected source returning data";
  } else if (knownInfra) {
    driver =
      "high because this is known shared infrastructure (a public resolver, DNS/NTP host, or captive-portal check host) — the soft external signals are reputation noise on shared infra, so the low score is a confident relevance call, not thin data";
  } else if (verdict.flaggedLowConfidence) {
    driver =
      "capped because coverage is partial: some expected external sources returned no data (a real gap on a routable indicator), not because of the activity type";
  } else {
    driver = "set by how complete and consistent the evidence is";
  }

  const coverageText = knownInfra
    ? "coverage (treated as complete from the known-infrastructure identity, not a literal source count)"
    : certaintyDriven
      ? "coverage (treated as complete from a decisive clean consensus, not a literal source count)"
      : `coverage (${coverage}% of expected sources present)`;

  return `Confidence is **${pct}%** — ${driver}. It combines evidence quality — ${coverageText}, source agreement (±${halfBand} uncertainty band), and ${sourcesText} — with how accurate the scoring model has been at this verdict level (model reliability caps confidence). Activity classification does not affect the score or confidence.`;
}
