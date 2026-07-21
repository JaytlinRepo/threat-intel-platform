/**
 * Scheduled job — grade matured ledger verdicts against the held-out oracle
 * feeds, writing back triage-free labels. Runs nightly, after the verdict
 * snapshot. The raw ledger is RLS-isolated, so the join runs PER TENANT inside
 * `withTenantContext`; anonymized calibration samples are emitted at reveal time
 * (cross-tenant, non-identifying). The `LiveOracleFeed` deps default to the real
 * public feeds (Feodo / MalwareBazaar / URLhaus), which are tenant-agnostic.
 */

import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import {
  applyOracleOutcomes,
  listMaturedForJoin,
  lookupOracleOutcomes,
} from "@/lib/outcome-ledger/join-job";
import { LiveOracleFeed, type LiveOracleFeedDeps } from "@/lib/outcome-ledger/oracle-feed-live";
import { buildLiveOracleDeps } from "@/lib/outcome-ledger/oracle-sources";
import { PrismaOutcomeLedgerRepository } from "@/lib/outcome-ledger/prisma-repository";

export interface OracleJoinJobResult {
  tenants: number;
  examined: number;
  labeled: number;
  confirmedMalicious: number;
  confirmedBenign: number;
}

export async function runOracleJoinJob(
  deps: LiveOracleFeedDeps = buildLiveOracleDeps()
): Promise<OracleJoinJobResult> {
  const now = new Date();
  const tenants = await getDb().tenant.findMany({ select: { id: true } });
  const total: OracleJoinJobResult = {
    tenants: tenants.length,
    examined: 0,
    labeled: 0,
    confirmedMalicious: 0,
    confirmedBenign: 0,
  };
  const repo = new PrismaOutcomeLedgerRepository();
  const feed = new LiveOracleFeed(deps);

  for (const tenant of tenants) {
    // List (short tx) → oracle-feed HTTP lookups (outside any tx, so a slow
    // feed can't hold a DB connection) → apply write-back (short tx).
    const matured = await withTenantContext(tenant.id, () =>
      listMaturedForJoin({ repo, now, maturationDays: 14, limit: 5000 })
    );
    const results = await lookupOracleOutcomes({ feed, matured, now });
    const result = await withTenantContext(tenant.id, () =>
      applyOracleOutcomes({ repo, results, examined: matured.length })
    );
    total.examined += result.examined;
    total.labeled += result.labeled;
    total.confirmedMalicious += result.confirmedMalicious;
    total.confirmedBenign += result.confirmedBenign;
  }
  return total;
}
