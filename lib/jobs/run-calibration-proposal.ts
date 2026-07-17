/**
 * Scheduled job (weekly) — the human-gated calibration proposal.
 *
 * Calibration is a GLOBAL model property, so it reads the anonymized, cross-tenant
 * `ModelCalibrationSample` table (no tenant/value/evidence) — never the raw
 * per-tenant ledger. It emits: observed per-bucket reliability, a PROPOSED
 * MODEL_BUCKET_CALIBRATION (min-sample gated), and calibration health (brier,
 * monotonicity, blind spots, false positives). Nothing is applied — a human
 * reviews and approves.
 *
 * The anti-selection-bias blind-spot re-check operates on the raw ledger, so it
 * runs PER TENANT under `withTenantContext` and returns only an aggregate count
 * (never cross-tenant indicator ids).
 */

import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import { proposeCalibrationUpdate } from "@/lib/outcome-ledger/calibrate-from-ledger";
import { proposeScoreCalibration } from "@/lib/outcome-ledger/score-calibration";
import { selectBlindSpotSample } from "@/lib/outcome-ledger/blind-spot-sampler";
import { summarizeLedger } from "@/lib/outcome-ledger/metrics";
import { loadCalibrationSamplesAsLabeled } from "@/lib/outcome-ledger/calibration-samples";
import { PrismaOutcomeLedgerRepository } from "@/lib/outcome-ledger/prisma-repository";

export async function runCalibrationProposalJob() {
  // Cross-tenant, anonymized — the only legitimate global-calibration surface.
  const labeled = await loadCalibrationSamplesAsLabeled();
  const summary = summarizeLedger(labeled);
  const proposal = proposeCalibrationUpdate(labeled);
  // Score arm: which indicator classes systematically under/over-score vs oracle.
  const scoreProposal = proposeScoreCalibration(labeled);

  // Anti-selection-bias: per-tenant, sample low-scored matured-unrevealed verdicts
  // to re-check against the oracle. Aggregate the count only — indicator ids stay
  // inside each tenant's RLS scope.
  const tenants = await getDb().tenant.findMany({ select: { id: true } });
  let blindSpotReCheckCount = 0;
  for (const tenant of tenants) {
    blindSpotReCheckCount += await withTenantContext(tenant.id, async () => {
      const repo = new PrismaOutcomeLedgerRepository();
      const unrevealedMaturedLow = await repo.listUnrevealedScoredBefore(new Date(), 50000);
      return selectBlindSpotSample(unrevealedMaturedLow, { rate: 0.05 }).length;
    });
  }

  return {
    labeledCount: labeled.length,
    health: {
      revealed: summary.revealed,
      confirmedMalicious: summary.confirmedMalicious,
      confirmedBenign: summary.confirmedBenign,
      brier: summary.brier,
      calibrationMonotonicity: summary.calibrationMonotonicity,
      blindSpots: summary.blindSpotCount,
      falsePositives: summary.falsePositiveCount,
    },
    // Human-gated — review and approve before applying to MODEL_BUCKET_CALIBRATION.
    proposal,
    // Human-gated — directional score-bias findings per indicator class; drives
    // a targeted, corpus-validated weight retune (never auto-applied).
    scoreProposal,
    blindSpotReCheckCount,
  };
}
