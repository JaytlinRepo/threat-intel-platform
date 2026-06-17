import { prisma } from "@/lib/db/client";
import type { AuditEntry, Case, PlatformEvent } from "@/lib/types";
import { auditCreateData, caseCreateData, caseUpdateData, platformEventCreateData } from "../mappers";
import type { TenantContext } from "../types";

export async function createCase(
  ctx: TenantContext,
  input: { case: Case; auditEntry: AuditEntry; platformEvent: PlatformEvent }
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.case.create({ data: caseCreateData(ctx.tenantId, input.case) });
    await tx.auditEntry.create({ data: auditCreateData(ctx.tenantId, input.auditEntry) });
    await tx.platformEvent.create({
      data: platformEventCreateData(ctx.tenantId, input.platformEvent),
    });
  });
}

export async function updateCase(
  ctx: TenantContext,
  input: {
    case: Case;
    auditEntry: AuditEntry;
    platformEvents: PlatformEvent[];
  }
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.case.findFirst({
      where: { id: input.case.id, tenantId: ctx.tenantId },
    });
    if (!existing) return;

    await tx.case.update({
      where: { id: input.case.id },
      data: caseUpdateData(input.case),
    });
    await tx.auditEntry.create({ data: auditCreateData(ctx.tenantId, input.auditEntry) });
    for (const event of input.platformEvents) {
      await tx.platformEvent.create({
        data: platformEventCreateData(ctx.tenantId, event),
      });
    }
  });
}
