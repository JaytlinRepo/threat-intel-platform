/**
 * Deposit a Lookup (external-scope) verdict into the outcome ledger without
 * re-scoring through the inventory path. The score analysts see from
 * `buildLookupVerdict` is the one we grade later — oracle feeds stay held out
 * of the evidence snapshot; anonymized ModelCalibrationSample rows are written
 * later by the oracle-join job at reveal time.
 */

import { withTenantContext } from "@/lib/db/tenant-context";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { bucketFromScore, computeScoreConfidence } from "@/lib/scoring";
import { snapshotScoringParams } from "@/lib/scoring-params";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import { stripOracleEvidence, type LedgeredVerdict } from "./ledger";
import { isOutcomeLedgerLiveEnabled } from "./live-config";
import { PrismaOutcomeLedgerRepository } from "./prisma-repository";
import type { OutcomeLedgerRepository } from "./repository";

/** UTC midnight for the scored day — idempotent (tenant, session, day). */
export function utcDayBucket(date: Date = new Date()): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
}

/**
 * Package the already-returned Lookup verdict for the ledger.
 * Does not call computeIndicatorVerdict — Lookup is external-scope enrichment.
 */
export function buildLookupLedgeredVerdict(
  tenantId: string,
  session: LookupSessionWithVerdict,
  scoredAt: Date = utcDayBucket()
): LedgeredVerdict | null {
  if (!session.verdict) return null;

  const evidence = stripOracleEvidence(session.verdictEvidence);
  return {
    tenantId,
    indicatorId: session.id,
    value: session.normalizedValue,
    type: session.indicatorType,
    scoredAt: scoredAt.toISOString(),
    score: session.verdict.score,
    bucket: bucketFromScore(session.verdict.score),
    confidence:
      session.verdictChip?.confidence ?? computeScoreConfidence(session.verdict),
    sourceCount: new Set(evidence.map((row) => row.sourceId)).size,
    pinnedParams: session.verdict.scoringParams ?? snapshotScoringParams(),
    evidenceSnapshot: evidence.map(
      (row) => `${row.sourceId}:${row.claimType}:${row.signal}`
    ),
  };
}

export interface LookupVerdictSnapshotResult {
  recorded: number;
  scoredAt: string;
}

/** Persist one Lookup-scored verdict (testable via injected repo). */
export async function recordLookupVerdictSnapshot(
  tenantId: string,
  session: LookupSessionWithVerdict,
  repo: OutcomeLedgerRepository,
  scoredAt: Date = utcDayBucket()
): Promise<LookupVerdictSnapshotResult> {
  const ledgered = buildLookupLedgeredVerdict(tenantId, session, scoredAt);
  if (!ledgered) {
    return { recorded: 0, scoredAt: scoredAt.toISOString() };
  }
  await repo.record(ledgered);
  return { recorded: 1, scoredAt: ledgered.scoredAt };
}

/**
 * Opt-in: OUTCOME_LEDGER_LIVE=1. Fire-and-forget deposit after Lookup
 * enrichment writes only (not session get / recovery). Never blocks the
 * response. Writes VerdictLedgerEntry under RLS; ModelCalibrationSample comes
 * later from the oracle-join job.
 */
export function scheduleLookupLedgerSnapshot(
  tenantId: string,
  session: LookupSessionWithVerdict
): void {
  if (!isOutcomeLedgerLiveEnabled()) return;
  if (!isPersistenceEnabled()) return;
  if (!session.verdict) return;

  void withTenantContext(tenantId, async () => {
    const repo = new PrismaOutcomeLedgerRepository();
    await recordLookupVerdictSnapshot(tenantId, session, repo);
  }).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[outcome-ledger] lookup snapshot failed: ${message}`);
  });
}
