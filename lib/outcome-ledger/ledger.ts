/**
 * Outcome ledger — the spine of self-supervised, triage-free calibration.
 *
 * Idea: every verdict is recorded with the exact params + evidence it used
 * (already pinned in `Verdict`). Later, the world's feeds reveal what the
 * indicator objectively BECAME — added to CISA KEV, a blocklist, VT-detection
 * growth, GreyNoise reclassification. The delta between the score-at-T and the
 * oracle-outcome-at-T+N is a label that needs NO analyst triage and covers the
 * low-scored blind spots triage never revisits.
 *
 * HELD-OUT ORACLE: the authority feeds used to reveal truth must be excluded
 * from scoring-at-T (`stripOracleEvidence`), otherwise the model is partly
 * trained to predict its own input (leakage). Score with everything EXCEPT the
 * oracle; grade with the oracle.
 */

import type { Bucket, Evidence, IndicatorType, Source } from "@/lib/types";
import type { ScoringParams } from "@/lib/scoring-params";

/** A verdict as recorded at scoring time (T). Params + evidence are pinned so it
 *  can be replayed and graded later. */
export interface LedgeredVerdict {
  /** Owning tenant — the raw ledger is RLS-isolated per tenant. */
  tenantId: string;
  indicatorId: string;
  value: string;
  type: IndicatorType;
  scoredAt: string; // ISO — T
  score: number;
  bucket: Bucket;
  confidence: number; // 0..1
  /** Distinct sources that contributed evidence at T (excludes oracle feeds). */
  sourceCount: number;
  pinnedParams: ScoringParams;
  /** Compact evidence summaries used at T (`source:claimType:signal`) — for
   *  replay/audit without re-fetching. */
  evidenceSnapshot?: string[];
}

export type OutcomeDisposition = "confirmed_malicious" | "confirmed_benign" | "unrevealed";

/** What the held-out oracle feeds revealed about the indicator by T+N. */
export interface OracleOutcome {
  indicatorId: string;
  disposition: OutcomeDisposition;
  /** ISO — first time an oracle feed confirmed the disposition (for lead time). */
  revealedAt?: string;
  revealingSources: string[];
}

export interface LabeledOutcome {
  verdict: LedgeredVerdict;
  outcome: OracleOutcome;
  /** Days the score preceded the oracle confirmation (positive = we were early). */
  leadTimeDays?: number;
}

/**
 * Held-out oracle feeds — high-authority, delayed-truth sources reserved for
 * GRADING, never used in scoring-at-T. Conservative by design: only sources
 * whose later state is a strong objective signal of ground truth.
 */
export const ORACLE_SOURCE_IDS: ReadonlySet<string> = new Set([
  // Malicious-confirming authorities (lagging, high-precision):
  "src_cisa_kev", // CISA Known Exploited Vulnerabilities
  "src_abuse_ch", // abuse.ch URLhaus/ThreatFox blocklist confirmation
  "src_sinkhole", // sinkhole / takedown confirmation
  "src_blocklist", // aggregated major blocklists
  // Benign-confirming authorities (the real "known-good" signal):
  "src_toplist", // Cisco Umbrella / Tranco top-sites membership
  "src_riot", // GreyNoise RIOT — known-benign common business services
]);

export function isOracleSource(sourceId: string): boolean {
  return ORACLE_SOURCE_IDS.has(sourceId);
}

/** Evidence usable for scoring-at-T — everything except the held-out oracle. */
export function stripOracleEvidence(evidence: Evidence[]): Evidence[] {
  return evidence.filter((e) => !isOracleSource(e.sourceId));
}

/** Sources usable for scoring-at-T (oracle feeds removed). */
export function stripOracleSources(sources: Record<string, Source>): Record<string, Source> {
  const out: Record<string, Source> = {};
  for (const [id, source] of Object.entries(sources)) {
    if (!isOracleSource(id)) out[id] = source;
  }
  return out;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Join recorded verdicts to their oracle outcomes, computing lead time. */
export function joinOutcomes(
  verdicts: LedgeredVerdict[],
  outcomes: OracleOutcome[]
): LabeledOutcome[] {
  const byId = new Map(outcomes.map((o) => [o.indicatorId, o]));
  return verdicts.map((verdict) => {
    const outcome = byId.get(verdict.indicatorId) ?? {
      indicatorId: verdict.indicatorId,
      disposition: "unrevealed" as const,
      revealingSources: [],
    };
    let leadTimeDays: number | undefined;
    if (outcome.revealedAt) {
      leadTimeDays =
        (new Date(outcome.revealedAt).getTime() - new Date(verdict.scoredAt).getTime()) / DAY_MS;
    }
    return { verdict, outcome, leadTimeDays };
  });
}
