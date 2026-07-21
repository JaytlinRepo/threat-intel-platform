/**
 * Outcome-ledger persistence. Interface + in-memory implementation (used by the
 * join job and tests). Production is Prisma-backed against `VerdictLedgerEntry`
 * via `getDb()` inside `withTenantContext` (RLS). Keys are always tenant-scoped.
 */

import type { LabeledOutcome, LedgeredVerdict, OracleOutcome } from "./ledger";

export interface OutcomeLedgerRepository {
  /** Record a verdict at scoring time T (idempotent on tenantId + indicatorId + scoredAt). */
  record(verdict: LedgeredVerdict): Promise<void>;
  /** Batched form of `record` — the snapshot job's primary write path, since it
   *  records every tenant indicator in one pass. Same idempotency contract. */
  recordMany(verdicts: LedgeredVerdict[]): Promise<void>;
  /** Unrevealed entries scored on or before `before` — i.e. matured enough that
   *  the oracle has had time to reveal truth. Oldest first. Within the current
   *  tenant context only (RLS / in-memory tenant key). */
  listUnrevealedScoredBefore(before: Date, limit?: number): Promise<LedgeredVerdict[]>;
  /** Attach an oracle outcome (write-back after the join). Tenant-scoped. */
  applyOutcome(
    tenantId: string,
    indicatorId: string,
    outcome: OracleOutcome,
    leadTimeDays: number | null
  ): Promise<void>;
  getOutcome(tenantId: string, indicatorId: string): Promise<OracleOutcome | null>;
  count(): Promise<{ total: number; labeled: number }>;
  /** All labeled entries — for calibration + metrics (current tenant / memory). */
  listLabeled(limit?: number): Promise<LabeledOutcome[]>;
}

interface StoredEntry {
  verdict: LedgeredVerdict;
  outcome: OracleOutcome | null;
  leadTimeDays: number | null;
}

function entryKey(tenantId: string, indicatorId: string): string {
  return `${tenantId}\0${indicatorId}`;
}

export class InMemoryOutcomeLedgerRepository implements OutcomeLedgerRepository {
  private readonly byTenantIndicator = new Map<string, StoredEntry>();

  async record(verdict: LedgeredVerdict): Promise<void> {
    if (!verdict.tenantId) {
      throw new Error("LedgeredVerdict.tenantId is required");
    }
    const key = entryKey(verdict.tenantId, verdict.indicatorId);
    const existing = this.byTenantIndicator.get(key);
    // Idempotent: keep the outcome if already labeled; refresh the verdict snapshot.
    this.byTenantIndicator.set(key, {
      verdict,
      outcome: existing?.outcome ?? null,
      leadTimeDays: existing?.leadTimeDays ?? null,
    });
  }

  async recordMany(verdicts: LedgeredVerdict[]): Promise<void> {
    for (const verdict of verdicts) await this.record(verdict);
  }

  async listUnrevealedScoredBefore(before: Date, limit = Infinity): Promise<LedgeredVerdict[]> {
    const beforeMs = before.getTime();
    return Array.from(this.byTenantIndicator.values())
      .filter((e) => e.outcome === null && new Date(e.verdict.scoredAt).getTime() <= beforeMs)
      .sort((a, b) => a.verdict.scoredAt.localeCompare(b.verdict.scoredAt))
      .slice(0, limit)
      .map((e) => e.verdict);
  }

  async applyOutcome(
    tenantId: string,
    indicatorId: string,
    outcome: OracleOutcome,
    leadTimeDays: number | null
  ): Promise<void> {
    const entry = this.byTenantIndicator.get(entryKey(tenantId, indicatorId));
    if (!entry) return;
    entry.outcome = outcome;
    entry.leadTimeDays = leadTimeDays;
  }

  async getOutcome(tenantId: string, indicatorId: string): Promise<OracleOutcome | null> {
    return this.byTenantIndicator.get(entryKey(tenantId, indicatorId))?.outcome ?? null;
  }

  async count(): Promise<{ total: number; labeled: number }> {
    const all = Array.from(this.byTenantIndicator.values());
    return { total: all.length, labeled: all.filter((e) => e.outcome !== null).length };
  }

  async listLabeled(limit = Infinity): Promise<LabeledOutcome[]> {
    return this.labeled().slice(0, limit);
  }

  /** Test/analysis helper — the full labeled set for metrics. */
  labeled(): LabeledOutcome[] {
    return Array.from(this.byTenantIndicator.values())
      .filter((e) => e.outcome !== null)
      .map((e) => ({
        verdict: e.verdict,
        outcome: e.outcome as OracleOutcome,
        leadTimeDays: e.leadTimeDays ?? undefined,
      }));
  }
}
