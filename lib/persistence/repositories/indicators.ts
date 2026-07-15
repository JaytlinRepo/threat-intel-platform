import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import { appendEvent } from "@/lib/events";
import { applyEnrichmentToIndicator } from "@/lib/enrichment/apply";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { AuditEntry, Evidence, Indicator, PlatformEvent } from "@/lib/types";
import {
  auditCreateData,
  evidenceCreateData,
  indicatorCreateData,
  indicatorUpdateData,
  platformEventCreateData,
  toAuditEntry,
  toEvidence,
  toIndicator,
  toPlatformEvent,
} from "../mappers";
import type { TenantContext } from "../types";

export interface SubmitIndicatorInput {
  indicator: Indicator;
  evidence: Evidence[];
  auditEntry: AuditEntry;
  platformEvent: PlatformEvent;
}

export async function submitIndicator(
  ctx: TenantContext,
  input: SubmitIndicatorInput
): Promise<void> {
  await runInTransaction(async (tx) => {
    await tx.indicator.create({ data: indicatorCreateData(ctx.tenantId, input.indicator) });
    if (input.evidence.length > 0) {
      await tx.evidence.createMany({
        data: input.evidence.map((e) => evidenceCreateData(ctx.tenantId, e)),
        skipDuplicates: true,
      });
    }
    await tx.auditEntry.create({ data: auditCreateData(ctx.tenantId, input.auditEntry) });
    await tx.platformEvent.create({
      data: platformEventCreateData(ctx.tenantId, input.platformEvent),
    });
  });
}

export async function promoteIndicator(
  ctx: TenantContext,
  input: {
    indicatorId: string;
    auditEntry: AuditEntry;
    platformEvent: PlatformEvent;
  }
): Promise<Indicator | null> {
  return runInTransaction(async (tx) => {
    const existing = await tx.indicator.findFirst({
      where: { id: input.indicatorId, tenantId: ctx.tenantId, deletedAt: null },
    });
    if (!existing) return null;

    const updated = await tx.indicator.update({
      where: { id: input.indicatorId },
      data: { state: "published" },
    });
    await tx.auditEntry.create({ data: auditCreateData(ctx.tenantId, input.auditEntry) });
    await tx.platformEvent.create({
      data: platformEventCreateData(ctx.tenantId, input.platformEvent),
    });
    return toIndicator(updated);
  });
}

export async function deprecateIndicator(
  ctx: TenantContext,
  input: {
    indicatorId: string;
    auditEntry: AuditEntry;
    platformEvent: PlatformEvent;
  }
): Promise<Indicator | null> {
  return runInTransaction(async (tx) => {
    const existing = await tx.indicator.findFirst({
      where: { id: input.indicatorId, tenantId: ctx.tenantId, deletedAt: null },
    });
    if (!existing) return null;

    const updated = await tx.indicator.update({
      where: { id: input.indicatorId },
      data: { state: "deprecated" },
    });
    await tx.auditEntry.create({ data: auditCreateData(ctx.tenantId, input.auditEntry) });
    await tx.platformEvent.create({
      data: platformEventCreateData(ctx.tenantId, input.platformEvent),
    });
    return toIndicator(updated);
  });
}

/** Soft-delete — keeps evidence history (FK is Restrict). */
export async function softDeleteIndicator(
  ctx: TenantContext,
  input: { indicatorId: string; deletedAt?: Date }
): Promise<Indicator | null> {
  const existing = await getDb().indicator.findFirst({
    where: { id: input.indicatorId, tenantId: ctx.tenantId, deletedAt: null },
  });
  if (!existing) return null;
  const updated = await getDb().indicator.update({
    where: { id: input.indicatorId },
    data: { deletedAt: input.deletedAt ?? new Date() },
  });
  return toIndicator(updated);
}

export async function updateIndicatorCuration(
  ctx: TenantContext,
  input: {
    indicator: Indicator;
    auditEntry: AuditEntry;
  }
): Promise<Indicator | null> {
  return runInTransaction(async (tx) => {
    const existing = await tx.indicator.findFirst({
      where: { id: input.indicator.id, tenantId: ctx.tenantId },
    });
    if (!existing) return null;

    const updated = await tx.indicator.update({
      where: { id: input.indicator.id },
      data: indicatorUpdateData(input.indicator),
    });
    await tx.auditEntry.create({ data: auditCreateData(ctx.tenantId, input.auditEntry) });
    return toIndicator(updated);
  });
}

export async function getIndicatorLastManualEnrichmentAt(
  tenantId: string,
  indicatorId: string
): Promise<Date | null> {
  const row = await getDb().indicator.findFirst({
    where: { id: indicatorId, tenantId },
    select: { lastManualEnrichmentAt: true },
  });
  return row?.lastManualEnrichmentAt ?? null;
}

export async function indicatorHasStoredEnrichmentEvidence(
  tenantId: string,
  indicatorId: string
): Promise<boolean> {
  const rows = await getDb().evidence.findMany({
    where: { tenantId, subjectId: indicatorId },
    select: { chainOfCustody: true },
    take: 100,
  });

  return rows.some((row) => {
    if (!Array.isArray(row.chainOfCustody)) return false;
    return (row.chainOfCustody as { action?: string }[]).some(
      (entry) => entry.action === "enriched"
    );
  });
}

export async function recordManualEnrichmentRefresh(
  tenantId: string,
  indicatorId: string,
  at: Date = new Date()
): Promise<void> {
  await getDb().indicator.updateMany({
    where: { id: indicatorId, tenantId },
    data: { lastManualEnrichmentAt: at },
  });
}

export async function applyIndicatorEnrichment(
  ctx: TenantContext,
  input: {
    indicatorId: string;
    enrichment: EnrichmentResult;
    auditEntry?: AuditEntry;
    platformEvent?: PlatformEvent;
  }
): Promise<{ evidenceCreated: number; indicator: Indicator | null }> {
  return runInTransaction(async (tx) => {
    const row = await tx.indicator.findFirst({
      where: { id: input.indicatorId, tenantId: ctx.tenantId },
    });
    if (!row) return { evidenceCreated: 0, indicator: null };

    const indicator = toIndicator(row);
    const subjectEvidence = (await tx.evidence.findMany({
      where: { tenantId: ctx.tenantId, subjectId: input.indicatorId },
    })).map(toEvidence);

    const applied = applyEnrichmentToIndicator(indicator, subjectEvidence, input.enrichment);

    await tx.indicator.update({
      where: { id: input.indicatorId },
      data: indicatorUpdateData(applied.indicator),
    });

    if (applied.newEvidence.length > 0) {
      await tx.evidence.createMany({
        data: applied.newEvidence.map((e) => evidenceCreateData(ctx.tenantId, e)),
        skipDuplicates: true,
      });
    }

    if (input.auditEntry) {
      await tx.auditEntry.create({ data: auditCreateData(ctx.tenantId, input.auditEntry) });
    }
    if (input.platformEvent) {
      await tx.platformEvent.create({
        data: platformEventCreateData(ctx.tenantId, input.platformEvent),
      });
    }

    return { evidenceCreated: applied.evidenceCreated, indicator: applied.indicator };
  });
}

/** Build platform event rows using the same helper as the in-memory store. */
export function buildAppendedEvent(
  events: PlatformEvent[],
  input: Omit<PlatformEvent, "id" | "at"> & { at?: string }
): PlatformEvent {
  return appendEvent(events, input)[0];
}

import type { Indicator as PrismaIndicator } from "@prisma/client";

export async function listIndicatorsForApi(
  tenantId: string,
  opts: { limit: number; cursor?: string }
): Promise<{
  rows: Array<{
    indicator: PrismaIndicator;
    evidenceCount: number;
    updatedAt: string;
  }>;
  hasMore: boolean;
  nextCursor?: string;
}> {
  const take = opts.limit + 1;
  const rows = await getDb().indicator.findMany({
    where: {
      tenantId,
      deletedAt: null,
      ...(opts.cursor ? { id: { lt: opts.cursor } } : {}),
    },
    orderBy: { id: "desc" },
    take,
    include: { _count: { select: { evidence: true } } },
  });

  const hasMore = rows.length > opts.limit;
  const page = hasMore ? rows.slice(0, opts.limit) : rows;

  return {
    rows: page.map((row) => ({
      indicator: row,
      evidenceCount: row._count.evidence,
      updatedAt: row.updatedAt.toISOString(),
    })),
    hasMore,
    nextCursor: hasMore ? page[page.length - 1]!.id : undefined,
  };
}

export async function getIndicatorForApi(tenantId: string, indicatorId: string) {
  const indicator = await getDb().indicator.findFirst({
    where: { id: indicatorId, tenantId },
  });
  if (!indicator) return null;

  const evidence = await getDb().evidence.findMany({
    where: { tenantId, subjectId: indicatorId },
    orderBy: { assertedAt: "desc" },
  });

  return {
    indicator,
    evidence,
    updatedAt: indicator.updatedAt.toISOString(),
  };
}
