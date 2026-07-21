/**
 * Prototype blob store for uploaded source reports (IndexedDB).
 * Metadata stays on SourceDocument (+ sessionStorage); bytes live here.
 * storageRef shape is Azure-ready: tenant/{tenantId}/source-documents/{docId}
 */

import { BRAND_API_NAMESPACE } from "@/lib/brand";

const DB_NAME = `${BRAND_API_NAMESPACE}:source-document-blobs`;
const DB_VERSION = 1;
const STORE_NAME = "blobs";

export interface SourceDocumentBlobRecord {
  storageRef: string;
  tenantId: string;
  documentId: string;
  filename: string;
  mimeType?: string;
  /** Original file bytes. */
  data: ArrayBuffer;
  storedAt: string;
}

/** Logical object key — swap `idb:` for Azure Blob URI in production. */
export function buildSourceDocumentStorageRef(
  tenantId: string,
  documentId: string
): string {
  return `idb:tenant/${tenantId}/source-documents/${documentId}`;
}

export function isIndexedDbStorageRef(storageRef: string | undefined): boolean {
  return Boolean(storageRef?.startsWith("idb:"));
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available in this environment."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "storageRef" });
      }
    };
  });
}

export async function putSourceDocumentBlob(
  record: SourceDocumentBlobRecord
): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed"));
      tx.objectStore(STORE_NAME).put(record);
    });
  } finally {
    db.close();
  }
}

export async function getSourceDocumentBlob(
  storageRef: string
): Promise<SourceDocumentBlobRecord | null> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const request = tx.objectStore(STORE_NAME).get(storageRef);
      request.onsuccess = () =>
        resolve((request.result as SourceDocumentBlobRecord | undefined) ?? null);
      request.onerror = () => reject(request.error ?? new Error("IndexedDB read failed"));
    });
  } finally {
    db.close();
  }
}

export async function deleteSourceDocumentBlob(storageRef: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB delete failed"));
      tx.objectStore(STORE_NAME).delete(storageRef);
    });
  } finally {
    db.close();
  }
}

/** Trigger a browser download for a stored report blob. */
export async function downloadSourceDocumentBlob(storageRef: string): Promise<boolean> {
  const record = await getSourceDocumentBlob(storageRef);
  if (!record) return false;
  const blob = new Blob([record.data], {
    type: record.mimeType || "application/octet-stream",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = record.filename || "source-report";
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  return true;
}
