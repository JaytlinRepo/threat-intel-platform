import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import type { LegalDocumentId } from "@/lib/legal/catalog";
import type { Role } from "@/lib/types";

export async function recordUserLegalAcceptance(input: {
  tenantId: string;
  userId: string;
  documentId: LegalDocumentId;
  documentVersion: string;
  sourceIp?: string;
}): Promise<void> {
  await withTenantContext(input.tenantId, async () => {
    await getDb().userLegalAcceptance.upsert({
      where: {
        tenantId_userId_documentId_documentVersion: {
          tenantId: input.tenantId,
          userId: input.userId,
          documentId: input.documentId,
          documentVersion: input.documentVersion,
        },
      },
      create: {
        tenantId: input.tenantId,
        userId: input.userId,
        documentId: input.documentId,
        documentVersion: input.documentVersion,
        sourceIp: input.sourceIp ?? null,
      },
      update: {
        acceptedAt: new Date(),
        sourceIp: input.sourceIp ?? null,
      },
    });
  });
}

export async function recordTenantLegalAcceptance(input: {
  tenantId: string;
  acceptedByUserId: string;
  documentId: LegalDocumentId;
  documentVersion: string;
  sourceIp?: string;
}): Promise<void> {
  await withTenantContext(input.tenantId, async () => {
    await getDb().tenantLegalAcceptance.upsert({
      where: {
        tenantId_documentId_documentVersion: {
          tenantId: input.tenantId,
          documentId: input.documentId,
          documentVersion: input.documentVersion,
        },
      },
      create: {
        tenantId: input.tenantId,
        documentId: input.documentId,
        documentVersion: input.documentVersion,
        acceptedByUserId: input.acceptedByUserId,
        sourceIp: input.sourceIp ?? null,
      },
      update: {
        acceptedAt: new Date(),
        acceptedByUserId: input.acceptedByUserId,
        sourceIp: input.sourceIp ?? null,
      },
    });
  });
}

export async function listUserLegalAcceptances(tenantId: string, userId: string) {
  return withTenantContext(tenantId, () =>
    getDb().userLegalAcceptance.findMany({
      where: { tenantId, userId },
      orderBy: { acceptedAt: "desc" },
    })
  );
}

export async function listTenantLegalAcceptances(tenantId: string) {
  return withTenantContext(tenantId, () =>
    getDb().tenantLegalAcceptance.findMany({
      where: { tenantId },
      orderBy: { acceptedAt: "desc" },
    })
  );
}

export function isTenantAdmin(role: Role): boolean {
  return role === "admin";
}
