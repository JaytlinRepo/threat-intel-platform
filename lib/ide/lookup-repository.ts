import { Prisma } from "@prisma/client";
import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import type { ActivityClass, IndicatorType } from "@/lib/types";

export interface LookupSessionRecord {
  id: string;
  indicatorType: IndicatorType;
  value: string;
  normalizedValue: string;
  enrichment: EnrichmentResult | null;
  brief: GenerateIndicatorBriefResponse | null;
  mitreTechniqueIds: string[];
  inferredActivityClass: ActivityClass | null;
  notes: string | null;
  /** Private disposition — what this lookup turned out to be. */
  analystOutcome: string | null;
  lastManualEnrichmentAt: string | null;
  createdAt: string;
  lastViewedAt: string;
}

/** Lookup record plus the derived view data (computed, never persisted). */
export type LookupSessionWithVerdict = LookupSessionRecord & {
  verdict: import("@/lib/types").Verdict | null;
  verdictEvidence: import("@/lib/types").Evidence[];
  verdictSources: import("@/lib/types").Source[];
  verdictChip: {
    score: number;
    uncertaintyLow: number;
    uncertaintyHigh: number;
    completeness: number;
    confidence: number;
    severity: import("@/lib/types").Bucket;
  } | null;
  traits: import("@/lib/indicator-traits").IndicatorTrait[];
  tags: string[];
  intelProfile: import("@/lib/indicator-intel-profile").IndicatorIntelProfile | null;
  /** One-glance factor narrative — top lifts + holdback from Layer-1 math. */
  glanceWhy: import("@/lib/verdict-glance").VerdictGlance | null;
};

/**
 * Sidebar / typeahead history row — identity only. Enrichment stays on the
 * full session opened via `ideGetSessionAction`.
 */
export type LookupHistoryEntry = {
  id: string;
  indicatorType: IndicatorType;
  value: string;
  normalizedValue: string;
  createdAt: string;
  lastViewedAt: string;
  verdictChip: LookupSessionWithVerdict["verdictChip"];
};

function mapRow(row: {
  id: string;
  indicatorType: string;
  value: string;
  normalizedValue: string;
  enrichmentJson: unknown;
  briefJson: unknown;
  mitreTechniqueIds: string[];
  inferredActivityClass: string | null;
  notes: string | null;
  analystOutcome?: string | null;
  createdAt: Date;
  lastViewedAt: Date;
  lastManualEnrichmentAt?: Date | null;
}): LookupSessionRecord {
  return {
    id: row.id,
    indicatorType: row.indicatorType as IndicatorType,
    value: row.value,
    normalizedValue: row.normalizedValue,
    enrichment: (row.enrichmentJson as EnrichmentResult | null) ?? null,
    brief: (row.briefJson as GenerateIndicatorBriefResponse | null) ?? null,
    mitreTechniqueIds: row.mitreTechniqueIds,
    inferredActivityClass: (row.inferredActivityClass as ActivityClass | null) ?? null,
    notes: row.notes,
    analystOutcome: row.analystOutcome ?? null,
    lastManualEnrichmentAt: row.lastManualEnrichmentAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    lastViewedAt: row.lastViewedAt.toISOString(),
  };
}

export async function createLookupSession(input: {
  tenantId: string;
  userId: string;
  indicatorType: IndicatorType;
  value: string;
  normalizedValue: string;
  enrichment: EnrichmentResult;
  mitreTechniqueIds: string[];
  inferredActivityClass: ActivityClass;
}): Promise<LookupSessionRecord> {
  return withTenantContext(input.tenantId, async () => {
    const row = await getDb().lookupSession.create({
      data: {
        tenantId: input.tenantId,
        userId: input.userId,
        indicatorType: input.indicatorType,
        value: input.value,
        normalizedValue: input.normalizedValue,
        enrichmentJson: input.enrichment as unknown as Prisma.InputJsonValue,
        mitreTechniqueIds: input.mitreTechniqueIds,
        inferredActivityClass: input.inferredActivityClass,
      },
    });
    return mapRow(row);
  });
}

export async function updateLookupSession(input: {
  tenantId: string;
  sessionId: string;
  userId: string;
  enrichment?: EnrichmentResult;
  /** Pass `null` to clear a stale brief (e.g. after enrichment is refreshed). */
  brief?: GenerateIndicatorBriefResponse | null;
  notes?: string;
  /** Pass `null` to clear. */
  analystOutcome?: string | null;
  mitreTechniqueIds?: string[];
  inferredActivityClass?: ActivityClass;
  lastManualEnrichmentAt?: Date | null;
}): Promise<LookupSessionRecord> {
  return withTenantContext(input.tenantId, async () => {
    const row = await getDb().lookupSession.update({
      where: { id: input.sessionId },
      data: {
        lastViewedAt: new Date(),
        ...(input.enrichment !== undefined
          ? { enrichmentJson: input.enrichment as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.brief !== undefined
          ? {
              briefJson:
                input.brief === null
                  ? Prisma.DbNull
                  : (input.brief as unknown as Prisma.InputJsonValue),
            }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.analystOutcome !== undefined
          ? { analystOutcome: input.analystOutcome }
          : {}),
        ...(input.mitreTechniqueIds !== undefined
          ? { mitreTechniqueIds: input.mitreTechniqueIds }
          : {}),
        ...(input.inferredActivityClass !== undefined
          ? { inferredActivityClass: input.inferredActivityClass }
          : {}),
        ...(input.lastManualEnrichmentAt !== undefined
          ? { lastManualEnrichmentAt: input.lastManualEnrichmentAt }
          : {}),
      },
    });
    if (row.userId !== input.userId) throw new Error("Lookup session not found");
    return mapRow(row);
  });
}

export async function getLookupSession(
  tenantId: string,
  userId: string,
  sessionId: string
): Promise<LookupSessionRecord | null> {
  return withTenantContext(tenantId, async () => {
    const row = await getDb().lookupSession.findFirst({
      where: { id: sessionId, tenantId, userId },
    });
    return row ? mapRow(row) : null;
  });
}

export async function findLookupSessionByValue(
  tenantId: string,
  userId: string,
  normalizedValue: string
): Promise<LookupSessionRecord | null> {
  return withTenantContext(tenantId, async () => {
    const row = await getDb().lookupSession.findFirst({
      where: { tenantId, userId, normalizedValue },
      orderBy: { lastViewedAt: "desc" },
    });
    return row ? mapRow(row) : null;
  });
}

/** Batch lookup of existing sessions by normalized value (quota / chargeable count). */
export async function findLookupSessionsByNormalizedValues(
  tenantId: string,
  userId: string,
  values: string[]
): Promise<Array<{ normalizedValue: string }>> {
  if (values.length === 0) return [];
  return withTenantContext(tenantId, async () => {
    return getDb().lookupSession.findMany({
      where: {
        tenantId,
        userId,
        normalizedValue: { in: values },
      },
      select: { normalizedValue: true },
      distinct: ["normalizedValue"],
    });
  });
}

export async function searchLookupHistoryByPrefix(input: {
  tenantId: string;
  userId: string;
  prefix: string;
  limit: number;
}): Promise<
  Array<{ indicatorType: IndicatorType; value: string; normalizedValue: string }>
> {
  const prefix = input.prefix.trim().toLowerCase();
  if (!prefix) return [];

  return withTenantContext(input.tenantId, async () => {
    const rows = await getDb().lookupSession.findMany({
      where: {
        tenantId: input.tenantId,
        userId: input.userId,
        normalizedValue: { contains: prefix, mode: "insensitive" },
      },
      select: {
        indicatorType: true,
        value: true,
        normalizedValue: true,
      },
      orderBy: { lastViewedAt: "desc" },
      take: input.limit,
    });
    return rows.map((row) => ({
      indicatorType: row.indicatorType as IndicatorType,
      value: row.value,
      normalizedValue: row.normalizedValue,
    }));
  });
}

export async function listLookupHistory(input: {
  tenantId: string;
  userId: string;
  limit?: number;
}): Promise<LookupHistoryEntry[]> {
  // Retention is plan-scoped by the caller (Free = last 10; Analyst = full).
  // Sidebar only needs identity + timestamps — skip enrichment/brief payloads.
  return withTenantContext(input.tenantId, async () => {
    const rows = await getDb().lookupSession.findMany({
      where: { tenantId: input.tenantId, userId: input.userId },
      orderBy: { lastViewedAt: "desc" },
      take: input.limit ?? 50,
      select: {
        id: true,
        indicatorType: true,
        value: true,
        normalizedValue: true,
        createdAt: true,
        lastViewedAt: true,
      },
    });
    return rows.map((row) => ({
      id: row.id,
      indicatorType: row.indicatorType as IndicatorType,
      value: row.value,
      normalizedValue: row.normalizedValue,
      createdAt: row.createdAt.toISOString(),
      lastViewedAt: row.lastViewedAt.toISOString(),
      verdictChip: null,
    }));
  });
}

export async function deleteLookupSession(input: {
  tenantId: string;
  userId: string;
  sessionId: string;
}): Promise<boolean> {
  return withTenantContext(input.tenantId, async () => {
    const row = await getDb().lookupSession.findFirst({
      where: { id: input.sessionId, tenantId: input.tenantId, userId: input.userId },
      select: { id: true },
    });
    if (!row) return false;
    await getDb().lookupSession.delete({ where: { id: row.id } });
    return true;
  });
}
