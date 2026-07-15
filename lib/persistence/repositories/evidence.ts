/**
 * Evidence mutation surface — append-only except one-shot retraction stamps.
 */

import { getDb } from "@/lib/db/transaction-context";
import { toEvidence } from "@/lib/persistence/mappers";
import type { Evidence } from "@/lib/types";
import type { TenantContext } from "../types";

export async function listEvidenceForApi(
  tenantId: string,
  opts: { limit: number; cursor?: string; indicatorId?: string }
): Promise<{
  rows: Evidence[];
  hasMore: boolean;
  nextCursor?: string;
}> {
  const take = opts.limit + 1;
  const rows = await getDb().evidence.findMany({
    where: {
      tenantId,
      ...(opts.indicatorId ? { subjectId: opts.indicatorId } : {}),
      ...(opts.cursor ? { id: { lt: opts.cursor } } : {}),
    },
    orderBy: { id: "desc" },
    take,
  });

  const hasMore = rows.length > opts.limit;
  const page = hasMore ? rows.slice(0, opts.limit) : rows;

  return {
    rows: page.map(toEvidence),
    hasMore,
    nextCursor: hasMore ? page[page.length - 1]!.id : undefined,
  };
}

/** Stamp retractedAt once; claim body stays immutable (DB trigger enforces). */
export async function retractEvidence(
  ctx: TenantContext,
  input: { evidenceId: string; retractedBy: string; retractedAt?: Date }
): Promise<Evidence | null> {
  const existing = await getDb().evidence.findFirst({
    where: { id: input.evidenceId, tenantId: ctx.tenantId },
  });
  if (!existing || existing.retractedAt) return existing ? toEvidence(existing) : null;

  const updated = await getDb().evidence.update({
    where: { id: input.evidenceId },
    data: {
      retractedAt: input.retractedAt ?? new Date(),
      retractedBy: input.retractedBy,
    },
  });
  return toEvidence(updated);
}
