import { getDb } from "@/lib/db/transaction-context";
import type { ThreatGroup } from "@/lib/types";
import { threatGroupUpdateData, toThreatGroup } from "../mappers";
import type { TenantContext } from "../types";

export async function updateThreatGroup(
  ctx: TenantContext,
  group: ThreatGroup
): Promise<ThreatGroup | null> {
  const existing = await getDb().threatGroup.findFirst({
    where: { id: group.id, tenantId: ctx.tenantId },
  });
  if (!existing) return null;

  const row = await getDb().threatGroup.update({
    where: { id: group.id },
    data: threatGroupUpdateData(group),
  });
  return toThreatGroup(row);
}
