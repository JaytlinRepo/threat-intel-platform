import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import type { Watchlist } from "@/lib/types";
import { toWatchlist, watchlistCreateData } from "../mappers";
import type { TenantContext } from "../types";

export async function createWatchlist(
  ctx: TenantContext,
  watchlist: Watchlist
): Promise<Watchlist> {
  const row = await getDb().watchlist.create({
    data: watchlistCreateData(ctx.tenantId, watchlist),
  });
  return toWatchlist(row);
}

export async function removeWatchlist(ctx: TenantContext, id: string): Promise<void> {
  await getDb().watchlist.deleteMany({
    where: { id, tenantId: ctx.tenantId },
  });
}
