import {
  LEGAL_DOCUMENTS,
  legalDocumentMeta,
  tenantAdminAcceptanceDocuments,
  userAcceptanceDocuments,
  type LegalDocumentId,
} from "@/lib/legal/catalog";
import { legalAcceptanceRequired } from "@/lib/legal/acceptance-policy";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import {
  isTenantAdmin,
  listTenantLegalAcceptances,
  listUserLegalAcceptances,
} from "@/lib/persistence/repositories/legal-acceptance";
import type { Role } from "@/lib/types";

export interface PendingLegalDocument {
  id: LegalDocumentId;
  title: string;
  version: string;
  href: string;
  audience: "user" | "tenant_admin";
}

export interface LegalAcceptanceStatus {
  required: boolean;
  pending: PendingLegalDocument[];
  accepted: Array<{ id: LegalDocumentId; version: string; acceptedAt: string }>;
  clientStorage?: boolean;
}

const LOCAL_STORAGE_KEY = "tip:legal-acceptance:v1";

type StoredAcceptance = {
  documentId: LegalDocumentId;
  documentVersion: string;
  acceptedAt: string;
};

function readLocalAcceptances(): StoredAcceptance[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as StoredAcceptance[];
  } catch {
    return [];
  }
}

export function writeLocalAcceptance(documentId: LegalDocumentId, documentVersion: string): void {
  if (typeof window === "undefined") return;
  const existing = readLocalAcceptances().filter((row) => row.documentId !== documentId);
  existing.push({
    documentId,
    documentVersion,
    acceptedAt: new Date().toISOString(),
  });
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(existing));
}

export function pendingDocumentsForRole(
  role: Role,
  userAccepted: Array<{ documentId: string; documentVersion: string }>,
  tenantAccepted: Array<{ documentId: string; documentVersion: string }>
): PendingLegalDocument[] {
  const pending: PendingLegalDocument[] = [];

  for (const doc of userAcceptanceDocuments()) {
    const ok = userAccepted.some(
      (row) => row.documentId === doc.id && row.documentVersion === doc.version
    );
    if (!ok) {
      pending.push({
        id: doc.id,
        title: doc.title,
        version: doc.version,
        href: doc.href,
        audience: "user",
      });
    }
  }

  if (isTenantAdmin(role)) {
    for (const doc of tenantAdminAcceptanceDocuments()) {
      const ok = tenantAccepted.some(
        (row) => row.documentId === doc.id && row.documentVersion === doc.version
      );
      if (!ok) {
        pending.push({
          id: doc.id,
          title: doc.title,
          version: doc.version,
          href: doc.href,
          audience: "tenant_admin",
        });
      }
    }
  }

  return pending;
}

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

  const pending = pendingDocumentsForRole(input.role, userRows, tenantRows);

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
