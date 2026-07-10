import {
  tenantAdminAcceptanceDocuments,
  userAcceptanceDocuments,
  type LegalDocumentId,
} from "@/lib/legal/catalog";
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

export function readLocalAcceptances(): StoredAcceptance[] {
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

  if (role === "admin") {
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

/** Pending docs whose id+version already appear in a stored acceptance list. */
export function documentIdsCoveredByAcceptances(
  pending: PendingLegalDocument[],
  accepted: Array<{ documentId: string; documentVersion: string }>
): LegalDocumentId[] {
  return pending
    .filter((doc) =>
      accepted.some(
        (row) => row.documentId === doc.id && row.documentVersion === doc.version
      )
    )
    .map((doc) => doc.id);
}

/** Documents the server still wants, but this browser already accepted (localStorage). */
export function pendingCoveredByLocalStorage(
  pending: PendingLegalDocument[]
): LegalDocumentId[] {
  return documentIdsCoveredByAcceptances(pending, readLocalAcceptances());
}

/** Apply client-stored acceptances when the API is in localStorage mode. */
export function resolveClientPending(
  status: LegalAcceptanceStatus,
  role: Role
): PendingLegalDocument[] {
  if (!status.clientStorage) return status.pending;
  const local = readLocalAcceptances();
  return pendingDocumentsForRole(role, local, local);
}
