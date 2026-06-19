import { prisma } from "@/lib/db/client";
import type { SavedSearch } from "@/lib/types";
import { savedSearchCreateData, toSavedSearch } from "../mappers";
import type { TenantContext } from "../types";

export async function createSavedSearch(
  ctx: TenantContext,
  search: SavedSearch
): Promise<SavedSearch> {
  const row = await prisma.savedSearch.create({
    data: savedSearchCreateData(ctx.tenantId, search),
  });
  return toSavedSearch(row);
}

export async function removeSavedSearch(ctx: TenantContext, id: string): Promise<void> {
  await prisma.savedSearch.deleteMany({
    where: { id, tenantId: ctx.tenantId },
  });
}
