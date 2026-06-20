import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import type { IntelligenceRequirement } from "@/lib/types";
import {
  intelligenceRequirementCreateData,
  intelligenceRequirementUpdateData,
  toIntelligenceRequirement,
} from "../mappers";
import type { TenantContext } from "../types";

export async function createIntelligenceRequirement(
  ctx: TenantContext,
  ir: IntelligenceRequirement
): Promise<IntelligenceRequirement> {
  const row = await getDb().intelligenceRequirement.create({
    data: intelligenceRequirementCreateData(ctx.tenantId, ir),
  });
  return toIntelligenceRequirement(row);
}

export async function updateIntelligenceRequirement(
  ctx: TenantContext,
  ir: IntelligenceRequirement
): Promise<IntelligenceRequirement | null> {
  const existing = await getDb().intelligenceRequirement.findFirst({
    where: { id: ir.id, tenantId: ctx.tenantId },
  });
  if (!existing) return null;

  const row = await getDb().intelligenceRequirement.update({
    where: { id: ir.id },
    data: intelligenceRequirementUpdateData(ir),
  });
  return toIntelligenceRequirement(row);
}
