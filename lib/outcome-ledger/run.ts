/**
 * Scoring bridge — turn outcome cases into ledgered verdicts by scoring each at
 * its T with the REAL engine, oracle evidence held out. The pinned params come
 * straight off the Verdict, so each ledger row is replayable.
 */

import { bucketFromScore, computeScoreConfidence, computeVerdictAsOf } from "@/lib/scoring";
import { snapshotScoringParams } from "@/lib/scoring-params";
import type { Source } from "@/lib/types";
import { stripOracleEvidence, stripOracleSources, type LedgeredVerdict } from "./ledger";
import type { OutcomeCase } from "./synthetic-outcomes";

export function ledgerCase(oc: OutcomeCase, sources: Record<string, Source>): LedgeredVerdict {
  const scoringEvidence = stripOracleEvidence(oc.evidence);
  const scoringSources = stripOracleSources(sources);
  const verdict = computeVerdictAsOf(
    oc.indicator,
    scoringEvidence,
    scoringSources,
    new Date(oc.scoredAt),
    { scoringScope: "external" }
  );
  return {
    // Synthetic corpus bridge (never persisted to the RLS ledger).
    tenantId: "tenant_synthetic",
    indicatorId: oc.indicator.id,
    value: oc.indicator.value,
    type: oc.indicator.type,
    scoredAt: oc.scoredAt,
    score: verdict.score,
    bucket: bucketFromScore(verdict.score),
    confidence: computeScoreConfidence(verdict),
    sourceCount: new Set(scoringEvidence.map((e) => e.sourceId)).size,
    pinnedParams: verdict.scoringParams ?? snapshotScoringParams(),
    evidenceSnapshot: scoringEvidence.map((e) => `${e.sourceId}:${e.claimType}:${e.signal}`),
  };
}

export function ledgerCorpus(
  cases: OutcomeCase[],
  sources: Record<string, Source>
): LedgeredVerdict[] {
  return cases.map((oc) => ledgerCase(oc, sources));
}
