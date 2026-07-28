// Sandbox-detonation display context — surfaces the parsed detonation behaviors
// as a first-class hash dimension, exactly as AbuseIPDB is surfaced for IPs.
//
// This is a pure DISPLAY layer: it reuses the scoring contract's parser and
// grader from lib/scoring-detonation (parseDetonationBehaviors / detonationGrade),
// so it introduces NO new thresholds and cannot drift from the score. The
// behaviors, verdict, family and extracted-C2 count it exposes are exactly the
// ones the malicious-evidence floor keys on — the panel and the score read the
// same canonical `[[det …]]` tail.

import {
  parseDetonationBehaviors,
  detonationGrade,
  type DetonationBehavior,
  type DetonationEvidenceGrade,
  type DetonationVerdict,
} from "../scoring-detonation";
import type { EnrichmentResult } from "./types";

export interface DetonationIndicatorContext {
  /** Malicious-evidence grade the strongest supporting detonation carries, or
   *  null when the run observed nothing threat-grade (clean / evasion-shaped). */
  grade: DetonationEvidenceGrade | null;
  /** Verdict of the strongest detonation row — behavior-derived, never the
   *  vendor's opaque summary score. */
  verdict: DetonationVerdict;
  /** High-severity behaviors observed (subset of DETONATION_BEHAVIORS). */
  behaviors: DetonationBehavior[];
  /** Malware family labels, lowercased. */
  families: string[];
  /** Count of extracted C2 endpoints (decoded config — the strongest single
   *  signal, distinct from a merely contacted host). */
  c2IocCount: number;
  /** Display name of the reporting sandbox (e.g. "Hatching Triage"). */
  vendorLabel: string;
}

/** Rank so the strongest detonation wins when several rows are present. */
function verdictRank(verdict: DetonationVerdict): number {
  return verdict === "malicious" ? 2 : verdict === "suspicious" ? 1 : 0;
}

/**
 * Extract the strongest sandbox-detonation row from enrichment as a display
 * context. Source-agnostic: ANY connector that stamps the canonical `[[det …]]`
 * tail on a `sandbox_detonation` claim participates (Hatching Triage today).
 *
 * Returns null when no detonation evidence is present so the caller can treat
 * absence as its own signal ("VT consensus only, no detonation on file").
 */
export function detonationContextFromEnrichment(
  enrichment: EnrichmentResult | null
): DetonationIndicatorContext | null {
  if (!enrichment) return null;

  let best: DetonationIndicatorContext | null = null;

  for (const source of enrichment.sources) {
    if (source.status !== "success") continue;
    for (const claim of source.claims) {
      if (claim.claimType !== "sandbox_detonation") continue;
      const parsed = parseDetonationBehaviors(claim.claimSummary);
      if (!parsed) continue;

      const candidate: DetonationIndicatorContext = {
        grade: detonationGrade(parsed),
        verdict: parsed.verdict,
        behaviors: parsed.behaviors,
        families: parsed.families,
        c2IocCount: parsed.c2IocCount,
        vendorLabel: source.displayName,
      };

      if (best === null || isStronger(candidate, best)) best = candidate;
    }
  }

  return best;
}

/** Strength order: verdict, then observed-behavior count, then extracted-C2 count. */
function isStronger(a: DetonationIndicatorContext, b: DetonationIndicatorContext): boolean {
  const rankA = verdictRank(a.verdict);
  const rankB = verdictRank(b.verdict);
  if (rankA !== rankB) return rankA > rankB;
  if (a.behaviors.length !== b.behaviors.length) return a.behaviors.length > b.behaviors.length;
  return a.c2IocCount > b.c2IocCount;
}

const BEHAVIOR_LABELS: Record<DetonationBehavior, string> = {
  payload_drop: "dropped payload",
  c2: "C2",
  persistence: "persistence",
  injection: "process injection",
  credential_access: "credential access",
  ransomware: "ransomware",
};

/** Human-readable behavior phrase for panel/bullet display (order preserved). */
export function detonationBehaviorLabels(behaviors: DetonationBehavior[]): string[] {
  return behaviors.map((b) => BEHAVIOR_LABELS[b]);
}
