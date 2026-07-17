/**
 * Prisma-backed OutcomeLedgerRepository — the production persistence for the
 * tenant-scoped verdict outcome ledger (`VerdictLedgerEntry`). The table is
 * RLS-isolated, so every query goes through `getDb()` and MUST run inside
 * `withTenantContext` (the snapshot + oracle-join jobs do). At reveal time it
 * also emits anonymized `ModelCalibrationSample` rows — the only cross-tenant
 * surface — via the raw client.
 */

import { getDb } from "@/lib/db/transaction-context";
import type { Bucket, IndicatorType } from "@/lib/types";
import type { ScoringParams } from "@/lib/scoring-params";
import type {
  LabeledOutcome,
  LedgeredVerdict,
  OracleOutcome,
  OutcomeDisposition,
} from "./ledger";
import type { OutcomeLedgerRepository } from "./repository";
import { recordCalibrationSamples, type CalibrationSampleInput } from "./calibration-samples";

type Row = {
  tenantId: string;
  indicatorId: string;
  indicatorType: string;
  value: string;
  scoredAt: Date;
  score: number;
  bucket: string;
  confidence: number;
  sourceCount: number;
  pinnedParams: unknown;
  outcomeDisposition: string | null;
  outcomeRevealedAt: Date | null;
  outcomeSources: string[];
  leadTimeDays?: number | null;
};

function rowToVerdict(row: Row): LedgeredVerdict {
  return {
    tenantId: row.tenantId,
    indicatorId: row.indicatorId,
    value: row.value,
    type: row.indicatorType as IndicatorType,
    scoredAt: row.scoredAt.toISOString(),
    score: row.score,
    bucket: row.bucket as Bucket,
    confidence: row.confidence,
    sourceCount: row.sourceCount,
    pinnedParams: row.pinnedParams as ScoringParams,
  };
}

export class PrismaOutcomeLedgerRepository implements OutcomeLedgerRepository {
  async record(v: LedgeredVerdict): Promise<void> {
    if (!v.tenantId) throw new Error("LedgeredVerdict.tenantId is required (RLS-scoped ledger)");
    const scoredAt = new Date(v.scoredAt);
    await getDb().verdictLedgerEntry.upsert({
      where: {
        tenantId_indicatorId_scoredAt: {
          tenantId: v.tenantId,
          indicatorId: v.indicatorId,
          scoredAt,
        },
      },
      create: {
        tenantId: v.tenantId,
        indicatorId: v.indicatorId,
        indicatorType: v.type,
        value: v.value,
        scoredAt,
        score: v.score,
        bucket: v.bucket,
        confidence: v.confidence,
        sourceCount: v.sourceCount,
        pinnedParams: v.pinnedParams as object,
        evidenceSnapshot: v.evidenceSnapshot ?? [],
      },
      // Never overwrite an already-attached outcome; refresh the score snapshot.
      update: {
        score: v.score,
        bucket: v.bucket,
        confidence: v.confidence,
        sourceCount: v.sourceCount,
        pinnedParams: v.pinnedParams as object,
      },
    });
  }

  async listUnrevealedScoredBefore(before: Date, limit = 1000): Promise<LedgeredVerdict[]> {
    const rows = await getDb().verdictLedgerEntry.findMany({
      where: { outcomeDisposition: null, scoredAt: { lte: before } },
      orderBy: { scoredAt: "asc" },
      take: limit,
    });
    return rows.map(rowToVerdict);
  }

  async applyOutcome(
    tenantId: string,
    indicatorId: string,
    outcome: OracleOutcome,
    leadTimeDays: number | null
  ): Promise<void> {
    // Defense in depth: filter by tenantId even though RLS also scopes the session.
    const rows = await getDb().verdictLedgerEntry.findMany({
      where: { tenantId, indicatorId, outcomeDisposition: null },
    });
    if (rows.length === 0) return;

    await getDb().verdictLedgerEntry.updateMany({
      where: { tenantId, indicatorId, outcomeDisposition: null },
      data: {
        outcomeDisposition: outcome.disposition,
        outcomeRevealedAt: outcome.revealedAt ? new Date(outcome.revealedAt) : null,
        outcomeSources: outcome.revealingSources,
        leadTimeDays,
      },
    });

    // Emit anonymized cross-tenant calibration samples for confirmed outcomes.
    if (outcome.disposition === "confirmed_malicious" || outcome.disposition === "confirmed_benign") {
      const samples: CalibrationSampleInput[] = rows.map((row) => ({
        indicatorType: row.indicatorType,
        scoredAt: row.scoredAt,
        score: row.score,
        bucket: row.bucket,
        confidence: row.confidence,
        disposition: outcome.disposition as "confirmed_malicious" | "confirmed_benign",
        leadTimeDays,
        revealedAt: outcome.revealedAt ? new Date(outcome.revealedAt) : null,
      }));
      await recordCalibrationSamples(samples);
    }
  }

  async getOutcome(tenantId: string, indicatorId: string): Promise<OracleOutcome | null> {
    const row = await getDb().verdictLedgerEntry.findFirst({
      where: { tenantId, indicatorId, NOT: { outcomeDisposition: null } },
    });
    if (!row || !row.outcomeDisposition) return null;
    return {
      indicatorId,
      disposition: row.outcomeDisposition as OutcomeDisposition,
      revealedAt: row.outcomeRevealedAt?.toISOString(),
      revealingSources: row.outcomeSources,
    };
  }

  async count(): Promise<{ total: number; labeled: number }> {
    const db = getDb();
    const [total, labeled] = await Promise.all([
      db.verdictLedgerEntry.count(),
      db.verdictLedgerEntry.count({ where: { NOT: { outcomeDisposition: null } } }),
    ]);
    return { total, labeled };
  }

  async listLabeled(limit = 50000): Promise<LabeledOutcome[]> {
    const rows = await getDb().verdictLedgerEntry.findMany({
      where: { NOT: { outcomeDisposition: null } },
      take: limit,
    });
    return rows.map((row) => ({
      verdict: rowToVerdict(row),
      outcome: {
        indicatorId: row.indicatorId,
        disposition: row.outcomeDisposition as OutcomeDisposition,
        revealedAt: row.outcomeRevealedAt?.toISOString(),
        revealingSources: row.outcomeSources,
      },
      leadTimeDays: row.leadTimeDays ?? undefined,
    }));
  }
}
