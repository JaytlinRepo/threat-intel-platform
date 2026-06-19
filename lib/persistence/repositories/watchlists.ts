import { prisma } from "@/lib/db/client";
import type { Watchlist } from "@/lib/types";
import { toWatchlist, watchlistCreateData } from "../mappers";
import type { TenantContext } from "../types";

export async function createWatchlist(
  ctx: TenantContext,
  watchlist: Watchlist
): Promise<Watchlist> {
  const row = await prisma.watchlist.create({
    data: watchlistCreateData(ctx.tenantId, watchlist),
  });
  return toWatchlist(row);
}

export async function removeWatchlist(ctx: TenantContext, id: string): Promise<void> {
  await prisma.watchlist.deleteMany({
    where: { id, tenantId: ctx.tenantId },
  });
}
