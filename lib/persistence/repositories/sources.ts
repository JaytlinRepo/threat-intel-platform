import { getDb } from "@/lib/db/transaction-context";
import { toSource } from "@/lib/persistence/mappers";
import type { Source } from "@/lib/types";

export async function listSourcesForApi(
  tenantId: string,
  opts: { limit: number; cursor?: string }
): Promise<{
  rows: Source[];
  hasMore: boolean;
  nextCursor?: string;
}> {
  const take = opts.limit + 1;
  const rows = await getDb().source.findMany({
    where: {
      tenantId,
      ...(opts.cursor ? { id: { lt: opts.cursor } } : {}),
    },
    orderBy: { id: "desc" },
    take,
  });

  const hasMore = rows.length > opts.limit;
  const page = hasMore ? rows.slice(0, opts.limit) : rows;

  return {
    rows: page.map(toSource),
    hasMore,
    nextCursor: hasMore ? page[page.length - 1]!.id : undefined,
  };
}
