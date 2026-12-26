/**
 * Actor-keyed bulk Lookup — shared by the web action and the remote MCP server.
 */

import { consumeUsageAllowance } from "@/lib/ide/usage";
import { IDE_PLAN_LIMITS } from "@/lib/ide/plans";
import { getIdeTenantContext } from "@/lib/ide/usage";
import { findLookupSessionsByNormalizedValues } from "@/lib/ide/lookup-repository";
import { performLookup, type LookupActor } from "@/lib/ide/lookup-ops";
import { countChargeableLookupInputs, parseLookupInput } from "@/lib/ide/lookup-quota";
import {
  BULK_LOOKUP_CONCURRENCY,
  BULK_LOOKUP_MAX_SIZE,
  bulkLookupRowFromError,
  bulkLookupRowFromSession,
  mapWithConcurrency,
  sortBulkLookupRows,
  summarizeBulkLookupRows,
  type IdeBulkLookupRow,
} from "@/lib/ide/bulk-lookup";

async function countChargeableLookups(
  tenantId: string,
  userId: string,
  rawValues: string[]
): Promise<number> {
  const seen = new Set<string>();
  const uniqueValues: string[] = [];
  for (const raw of rawValues) {
    const { value } = parseLookupInput(raw);
    if (seen.has(value)) continue;
    seen.add(value);
    uniqueValues.push(value);
  }

  if (uniqueValues.length === 0) return 0;

  const sessions = await findLookupSessionsByNormalizedValues(
    tenantId,
    userId,
    uniqueValues
  );
  const existingNormalized = new Set(sessions.map((s) => s.normalizedValue));
  return countChargeableLookupInputs(rawValues, existingNormalized);
}

export async function assertBulkLookupQuotaForActor(
  actor: LookupActor,
  rawValues: string[]
): Promise<void> {
  const chargeable = await countChargeableLookups(
    actor.tenantId,
    actor.userId,
    rawValues
  );
  if (chargeable > 0) {
    const { assertUsageAllowed } = await import("@/lib/ide/usage");
    await assertUsageAllowed(actor.userId, "lookup", chargeable);
  }
}

export async function performBulkLookup(
  actor: LookupActor,
  lines: string[]
): Promise<{ results: IdeBulkLookupRow[]; summary: ReturnType<typeof summarizeBulkLookupRows> }> {
  const ctx = await getIdeTenantContext(actor.userId);
  if (!ctx || ctx.tenantId !== actor.tenantId) {
    throw new Error("Lookup account required for bulk triage");
  }
  if (!IDE_PLAN_LIMITS[ctx.plan].bulkLookup) {
    throw new Error("Bulk lookup requires Pro or Max plan");
  }

  const values = lines
    .map((line, index) => ({ line: index + 1, raw: line.trim() }))
    .filter((row) => row.raw.length > 0);

  if (values.length === 0) throw new Error("Paste at least one indicator");
  if (values.length > BULK_LOOKUP_MAX_SIZE) {
    throw new Error(`Maximum ${BULK_LOOKUP_MAX_SIZE} indicators per bulk run`);
  }

  const rawValues = values.map((row) => row.raw);
  const chargeable = await countChargeableLookups(
    actor.tenantId,
    actor.userId,
    rawValues
  );
  if (chargeable > 0) {
    await consumeUsageAllowance(actor.userId, "lookup", chargeable, {
      bulk: true,
      count: chargeable,
    });
  }

  const groupByNormalizedValue = new Map<string, typeof values>();
  for (const row of values) {
    const { value } = parseLookupInput(row.raw);
    const group = groupByNormalizedValue.get(value);
    if (group) group.push(row);
    else groupByNormalizedValue.set(value, [row]);
  }

  type LookupGroup = (typeof values)[number][];
  type GroupOutcome =
    | { ok: true; group: LookupGroup; record: Awaited<ReturnType<typeof performLookup>> }
    | { ok: false; group: LookupGroup; error: string };

  const groupOutcomes: GroupOutcome[] = await mapWithConcurrency(
    [...groupByNormalizedValue.values()],
    BULK_LOOKUP_CONCURRENCY,
    async (group): Promise<GroupOutcome> => {
      const leader = group[0]!;
      try {
        const record = await performLookup(actor, {
          value: leader.raw,
          prepaid: true,
          persist: false,
        });
        return { ok: true, group, record };
      } catch (error) {
        return {
          ok: false,
          group,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    }
  );

  const results: IdeBulkLookupRow[] = [];
  for (const outcome of groupOutcomes) {
    for (const row of outcome.group) {
      results.push(
        outcome.ok
          ? bulkLookupRowFromSession(row.line, row.raw, outcome.record)
          : bulkLookupRowFromError(row.line, row.raw, outcome.error)
      );
    }
  }
  results.sort((a, b) => a.line - b.line);

  return {
    results,
    summary: summarizeBulkLookupRows(results),
  };
}

export function rankBulkLookupForTriage(rows: IdeBulkLookupRow[]): IdeBulkLookupRow[] {
  return sortBulkLookupRows(rows, "score");
}
