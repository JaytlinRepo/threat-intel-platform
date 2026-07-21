/**
 * Inbound source documents (uploaded IOC reports) — provenance helpers.
 * Evidence carries `rawArtifactRef: source_document:<id>`; Indicator may
 * also hold `sourceDocumentId` for fast UI lookup. File bytes live in the
 * blob store behind `storageRef` (IndexedDB prototype / Azure later).
 */

import type { SourceDocument, SourceOfObservation } from "@/lib/types";
import { buildSourceDocumentStorageRef } from "@/lib/source-document-blob-store";

export { buildSourceDocumentStorageRef } from "@/lib/source-document-blob-store";

export const SOURCE_DOCUMENT_REF_PREFIX = "source_document:";
const TEXT_PREVIEW_CHARS = 2_000;

export function sourceDocumentArtifactRef(documentId: string): string {
  return `${SOURCE_DOCUMENT_REF_PREFIX}${documentId}`;
}

export function parseSourceDocumentArtifactRef(ref: string | undefined): string | null {
  if (!ref?.startsWith(SOURCE_DOCUMENT_REF_PREFIX)) return null;
  const id = ref.slice(SOURCE_DOCUMENT_REF_PREFIX.length).trim();
  return id.length > 0 ? id : null;
}

/** FNV-1a 32-bit hex — stable client/server fingerprint for prototype storage. */
export function fingerprintText(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function makeSourceDocument(input: {
  filename: string;
  text: string;
  uploadedBy: string;
  sourceOfObservation?: SourceOfObservation;
  mimeType?: string;
  id?: string;
  uploadedAt?: string;
  /** Original upload size (file.size); defaults to extracted-text byte length. */
  byteSize?: number;
  tenantId?: string;
  storageRef?: string;
}): SourceDocument {
  const uploadedAt = input.uploadedAt ?? new Date().toISOString();
  const text = input.text;
  const id = input.id ?? `sdoc_${Math.random().toString(36).slice(2, 10)}`;
  const storageRef =
    input.storageRef ??
    (input.tenantId ? buildSourceDocumentStorageRef(input.tenantId, id) : undefined);

  return {
    id,
    filename: input.filename.trim() || "untitled-report",
    mimeType: input.mimeType,
    byteSize: input.byteSize ?? new TextEncoder().encode(text).length,
    contentFingerprint: fingerprintText(text),
    uploadedBy: input.uploadedBy,
    uploadedAt,
    sourceOfObservation: input.sourceOfObservation ?? "external_report",
    indicatorIds: [],
    textPreview:
      text.length > TEXT_PREVIEW_CHARS
        ? `${text.slice(0, TEXT_PREVIEW_CHARS)}…`
        : text || undefined,
    ...(storageRef ? { storageRef } : {}),
  };
}

export function formatSourceDocumentClaim(
  doc: Pick<SourceDocument, "filename" | "contentFingerprint">
): string {
  return `Imported from report “${doc.filename}” (fingerprint ${doc.contentFingerprint}).`;
}
