/**
 * Append-only SourceHistory writes + sourcesAsOf loader.
 */

import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import { sourceUpdateData, toSource } from "@/lib/persistence/mappers";
import { sourcesAsOf } from "@/lib/sources-as-of";
import type { Source } from "@/lib/types";

export type SourceHistoryReason =
  | "seed"
  | "manual"
  | "disposition_feedback"
  | "calibration";

function sourcePayloadJson(source: Source): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(source)) as Prisma.InputJsonValue;
}

export async function appendSourceHistory(input: {
  tenantId: string;
  sourceId: string;
  payload: Source;
  effectiveFrom?: Date;
  reason?: SourceHistoryReason | string;
  changedBy?: string;
}): Promise<void> {
  await getDb().sourceHistory.create({
    data: {
      id: `sh_${randomUUID()}`,
      tenantId: input.tenantId,
      sourceId: input.sourceId,
      payload: sourcePayloadJson(input.payload),
      effectiveFrom: input.effectiveFrom ?? new Date(),
      reason: input.reason ?? null,
      changedBy: input.changedBy ?? null,
    },
  });
}

/** Update Source.payload and append a history snapshot in one transaction. */
export async function updateSourceWithHistory(input: {
  tenantId: string;
  source: Source;
  reason: SourceHistoryReason | string;
  changedBy?: string;
  effectiveFrom?: Date;
}): Promise<Source> {
  return runInTransaction(async (tx) => {
    const updated = await tx.source.update({
      where: { id: input.source.id },
      data: sourceUpdateData(input.source),
    });
    await tx.sourceHistory.create({
      data: {
        id: `sh_${randomUUID()}`,
        tenantId: input.tenantId,
        sourceId: input.source.id,
        payload: sourcePayloadJson(input.source),
        effectiveFrom: input.effectiveFrom ?? new Date(),
        reason: input.reason,
        changedBy: input.changedBy ?? null,
      },
    });
    return toSource(updated);
  });
}

export async function listSourceHistoryForTenant(
  tenantId: string
): Promise<
  { sourceId: string; payload: Source; effectiveFrom: Date; reason: string | null }[]
> {
  const rows = await getDb().sourceHistory.findMany({
    where: { tenantId },
    orderBy: [{ sourceId: "asc" }, { effectiveFrom: "asc" }],
  });
  return rows.map((row) => ({
    sourceId: row.sourceId,
    payload: { ...(row.payload as unknown as Source), id: row.sourceId },
    effectiveFrom: row.effectiveFrom,
    reason: row.reason,
  }));
}

export async function sourcesAsOfForTenant(
  tenantId: string,
  asOf: Date
): Promise<Record<string, Source>> {
  const rows = await listSourceHistoryForTenant(tenantId);
  return sourcesAsOf(rows, asOf);
}
