import { getDb } from "@/lib/db/transaction-context";
import type { Disposition } from "@/lib/types";
import { dispositionCreateData, toDisposition } from "../mappers";
import type { TenantContext } from "../types";

export async function listDispositionsForApi(
  tenantId: string,
  opts: { limit: number; cursor?: string; indicatorId?: string }
): Promise<{
  rows: Disposition[];
  hasMore: boolean;
  nextCursor?: string;
}> {
  const take = opts.limit + 1;
  const rows = await getDb().disposition.findMany({
    where: {
      tenantId,
      ...(opts.cursor ? { id: { lt: opts.cursor } } : {}),
      ...(opts.indicatorId
        ? { payload: { path: ["indicatorId"], equals: opts.indicatorId } }
        : {}),
    },
    orderBy: { id: "desc" },
    take,
  });

  const hasMore = rows.length > opts.limit;
  const page = hasMore ? rows.slice(0, opts.limit) : rows;

  return {
    rows: page.map(toDisposition),
    hasMore,
    nextCursor: hasMore ? page[page.length - 1]!.id : undefined,
  };
}

export async function createDisposition(
  ctx: TenantContext,
  disposition: Disposition
): Promise<void> {
  await getDb().disposition.create({
    data: dispositionCreateData(ctx.tenantId, disposition),
  });
}
