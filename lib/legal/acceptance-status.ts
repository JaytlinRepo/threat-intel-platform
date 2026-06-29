import {
  LEGAL_DOCUMENTS,
  legalDocumentMeta,
  type LegalDocumentId,
} from "@/lib/legal/catalog";
import { legalAcceptanceRequired } from "@/lib/legal/acceptance-policy";
import { pendingDocumentsForRole } from "@/lib/legal/acceptance-client";
import type { LegalAcceptanceStatus } from "@/lib/legal/acceptance-client";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import {
  listTenantLegalAcceptances,
  listUserLegalAcceptances,
} from "@/lib/persistence/repositories/legal-acceptance";
import type { Role } from "@/lib/types";

export type { LegalAcceptanceStatus, PendingLegalDocument } from "@/lib/legal/acceptance-client";
export { pendingDocumentsForRole } from "@/lib/legal/acceptance-client";

export async function getLegalAcceptanceStatus(input: {
  tenantId: string;
  userId: string;
  role: Role;
}): Promise<LegalAcceptanceStatus> {
  const required = legalAcceptanceRequired();

  if (!required) {
    return { required: false, pending: [], accepted: [] };
  }

  if (!isPersistenceEnabled()) {
    const pending = pendingDocumentsForRole(input.role, [], []);
    return {
      required: true,
      pending,
      accepted: [],
      clientStorage: true as const,
    };
  }

  const [userRows, tenantRows] = await Promise.all([
    listUserLegalAcceptances(input.tenantId, input.userId),
    listTenantLegalAcceptances(input.tenantId),
  ]);

  const userAccepted = userRows.map((row) => ({
    documentId: row.documentId,
    documentVersion: row.documentVersion,
  }));
  const tenantAccepted = tenantRows.map((row) => ({
    documentId: row.documentId,
    documentVersion: row.documentVersion,
  }));

  const pending = pendingDocumentsForRole(input.role, userAccepted, tenantAccepted);

  const accepted = [
    ...userRows.map((row) => ({
      id: row.documentId as LegalDocumentId,
      version: row.documentVersion,
      acceptedAt: row.acceptedAt.toISOString(),
    })),
    ...tenantRows.map((row) => ({
      id: row.documentId as LegalDocumentId,
      version: row.documentVersion,
      acceptedAt: row.acceptedAt.toISOString(),
    })),
  ];

  return { required, pending, accepted };
}

export function isValidLegalDocumentId(id: string): id is LegalDocumentId {
  return Boolean(legalDocumentMeta(id));
}

export function allLegalDocuments() {
  return LEGAL_DOCUMENTS;
}
