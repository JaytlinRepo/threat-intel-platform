import { getDb } from "@/lib/db/transaction-context";
import { toEvidence } from "@/lib/persistence/mappers";
import type { Evidence } from "@/lib/types";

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
