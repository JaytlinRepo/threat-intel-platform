/**
 * Scheduled job — record a verdict snapshot for every indicator into the outcome
 * ledger, so real verdicts accumulate for self-supervised calibration. The
 * nightly oracle-join job later grades them against held-out feeds.
 */

import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import { toEvidence, toIndicator, toSource } from "@/lib/persistence/mappers";
import { PrismaOutcomeLedgerRepository } from "@/lib/outcome-ledger/prisma-repository";
import { recordVerdictSnapshot, type VerdictSnapshotResult } from "@/lib/outcome-ledger/snapshot";
import type { Source } from "@/lib/types";

/** Snapshot one tenant's indicators into the ledger (tenant-scoped via RLS). */
export async function runVerdictLedgerSnapshotForTenant(
  tenantId: string,
  scoredAt: Date = new Date()
): Promise<VerdictSnapshotResult> {
  return withTenantContext(tenantId, async () => {
    const db = getDb();
    const [indicatorRows, evidenceRows, sourceRows] = await Promise.all([
      db.indicator.findMany({ where: { tenantId, deletedAt: null } }),
      db.evidence.findMany({ where: { tenantId } }),
      db.source.findMany({ where: { tenantId } }),
    ]);
    const sources: Record<string, Source> = {};
    for (const row of sourceRows) {
      const source = toSource(row);
      sources[source.id] = source;
    }
    return recordVerdictSnapshot(
      {
        indicators: indicatorRows.map(toIndicator),
        evidence: evidenceRows.map(toEvidence),
        sources,
      },
      new PrismaOutcomeLedgerRepository(),
      scoredAt,
      tenantId
    );
  });
}

export interface VerdictLedgerSnapshotJobResult {
  tenants: number;
  recorded: number;
  scoredAt: string;
}

/** Snapshot every tenant — the scheduled entry point. */
export async function runVerdictLedgerSnapshotJob(): Promise<VerdictLedgerSnapshotJobResult> {
  const scoredAt = new Date();
  const tenants = await getDb().tenant.findMany({ select: { id: true } });
  let recorded = 0;
  for (const tenant of tenants) {
    const result = await runVerdictLedgerSnapshotForTenant(tenant.id, scoredAt);
    recorded += result.recorded;
  }
  return { tenants: tenants.length, recorded, scoredAt: scoredAt.toISOString() };
}
