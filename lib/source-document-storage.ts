import type { SourceDocument } from "./types";
import { BRAND_API_NAMESPACE } from "./brand";

const STORAGE_KEY_PREFIX = `${BRAND_API_NAMESPACE}:source-documents:`;

export function loadSourceDocuments(tenantId: string): SourceDocument[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(`${STORAGE_KEY_PREFIX}${tenantId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as SourceDocument[]) : [];
  } catch {
    return [];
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
