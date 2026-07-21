import type { SourceDocument } from "./types";
import { BRAND_API_NAMESPACE } from "./brand";
import { seedSourceDocuments } from "./seed";
import { sourceDocumentArrivalKind } from "./source-document";

const STORAGE_KEY_PREFIX = `${BRAND_API_NAMESPACE}:source-documents:`;

function normalizeSourceDocument(doc: SourceDocument): SourceDocument {
  return {
    ...doc,
    arrivalKind: sourceDocumentArrivalKind(doc),
    indicatorIds: Array.isArray(doc.indicatorIds) ? doc.indicatorIds : [],
  };
}

/** Merge seeded co-arrival batches with any tenant uploads (stored wins on id collision). */
export function mergeSourceDocumentsWithSeed(stored: SourceDocument[]): SourceDocument[] {
  const byId = new Map(seedSourceDocuments.map((doc) => [doc.id, normalizeSourceDocument(doc)]));
  for (const doc of stored) {
    byId.set(doc.id, normalizeSourceDocument(doc));
  }
  return [...byId.values()].sort(
    (a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
  );
}

export function loadSourceDocuments(tenantId: string): SourceDocument[] {
  if (typeof window === "undefined") return [...seedSourceDocuments];
  try {
    const raw = sessionStorage.getItem(`${STORAGE_KEY_PREFIX}${tenantId}`);
    if (!raw) return mergeSourceDocumentsWithSeed([]);
    const parsed = JSON.parse(raw) as unknown;
    const stored = Array.isArray(parsed) ? (parsed as SourceDocument[]) : [];
    return mergeSourceDocumentsWithSeed(stored);
  } catch {
    return mergeSourceDocumentsWithSeed([]);
  }
}

export function saveSourceDocuments(tenantId: string, documents: SourceDocument[]): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(`${STORAGE_KEY_PREFIX}${tenantId}`, JSON.stringify(documents));
  } catch {
    // sessionStorage quota or private mode — ignore
  }
}
