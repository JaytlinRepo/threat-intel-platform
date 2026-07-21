/**
 * Verdict-snapshot recording — the production path that starts accumulating real
 * verdicts in the ledger. For each indicator, compute its verdict with the
 * canonical `computeIndicatorVerdict` (oracle feeds held out) and record it.
 *
 * Runs as a scheduled job (symmetric with the oracle-join job). Pure over the
 * repository interface, so it's testable without a DB.
 */

import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { bucketFromScore, computeScoreConfidence } from "@/lib/scoring";
import { snapshotScoringParams } from "@/lib/scoring-params";
import type { Evidence, Indicator, Source } from "@/lib/types";
import { stripOracleEvidence, stripOracleSources, type LedgeredVerdict } from "./ledger";
import type { OutcomeLedgerRepository } from "./repository";

export interface ScoringGraph {
  indicators: Indicator[];
  evidence: Evidence[];
  sources: Record<string, Source>;
}

/** Compute + package one indicator's verdict for the ledger (oracle held out). */
export function buildLedgeredVerdict(
  indicator: Indicator,
  allEvidence: Evidence[],
  sources: Record<string, Source>,
  scoredAt: Date,
  tenantId: string
): LedgeredVerdict {
  const indicatorEvidence = stripOracleEvidence(
    allEvidence.filter((e) => e.subjectKind === "indicator" && e.subjectId === indicator.id)
  );
  const scoringSources = stripOracleSources(sources);
  // Record the REAL, user-facing verdict — exactly the score analysts see
  // (`computeIndicatorVerdict` auto-picks full vs external scope the same way the
  // app does). Calibration must measure the model users actually experience.
  // Indicators the external oracle can't confirm simply stay unrevealed/censored;
  // the internal track is graded later by analyst dispositions.
  const verdict = computeIndicatorVerdict(indicator, indicatorEvidence, scoringSources, null, scoredAt);
  return {
    tenantId,
    indicatorId: indicator.id,
    value: indicator.value,
    type: indicator.type,
    scoredAt: scoredAt.toISOString(),
    score: verdict.score,
    bucket: bucketFromScore(verdict.score),
    confidence: computeScoreConfidence(verdict),
    sourceCount: new Set(indicatorEvidence.map((e) => e.sourceId)).size,
    pinnedParams: verdict.scoringParams ?? snapshotScoringParams(),
    evidenceSnapshot: indicatorEvidence.map((e) => `${e.sourceId}:${e.claimType}:${e.signal}`),
  };
}

export interface VerdictSnapshotResult {
  recorded: number;
  scoredAt: string;
}

/** Group evidence by subject once, instead of re-scanning the full evidence
 *  array per indicator (O(N*M) → O(N+M)). */
function groupEvidenceByIndicator(evidence: Evidence[]): Map<string, Evidence[]> {
  const byIndicator = new Map<string, Evidence[]>();
  for (const item of evidence) {
    if (item.subjectKind !== "indicator") continue;
    const group = byIndicator.get(item.subjectId);
    if (group) group.push(item);
    else byIndicator.set(item.subjectId, [item]);
  }
  return byIndicator;
}

/** Record a verdict for every indicator in the scoring graph in one batched
 *  write, idempotent per (indicatorId, scoredAt) via the repository. */
export async function recordVerdictSnapshot(
  graph: ScoringGraph,
  repo: OutcomeLedgerRepository,
  scoredAt: Date = new Date(),
  tenantId: string
): Promise<VerdictSnapshotResult> {
  const evidenceByIndicator = groupEvidenceByIndicator(graph.evidence);
  const verdicts = graph.indicators.map((indicator) =>
    buildLedgeredVerdict(
      indicator,
      evidenceByIndicator.get(indicator.id) ?? [],
      graph.sources,
      scoredAt,
      tenantId
    )
  );
  await repo.recordMany(verdicts);
  return { recorded: verdicts.length, scoredAt: scoredAt.toISOString() };
}
