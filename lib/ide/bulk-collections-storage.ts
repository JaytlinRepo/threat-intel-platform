import {
  bulkCollectionDisplayTitle,
  bulkLookupRowFromSession,
  mapWithConcurrency,
  summarizeBulkLookupRows,
  BULK_LOOKUP_CONCURRENCY,
  type IdeBulkLookupRow,
} from "@/lib/ide/bulk-lookup";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";

export const BULK_COLLECTIONS_STORAGE_PREFIX = "tip:ide-bulk-collections";
export const MAX_SAVED_BULK_COLLECTIONS = 30;

export type PersistedBulkCollection = {
  id: string;
  createdAt: string;
  customTitle?: string;
  results: Array<Omit<IdeBulkLookupRow, "session" | "pending">>;
};

export type SavedBulkCollection = {
  id: string;
  createdAt: string;
  title: string;
  customTitle?: string;
  results: IdeBulkLookupRow[];
  succeeded: number;
  failed: number;
};

export function bulkCollectionsStorageKey(userId: string | undefined): string {
  return `${BULK_COLLECTIONS_STORAGE_PREFIX}:${userId ?? "anonymous"}`;
}

export function stripBulkCollectionForStorage(
  collection: SavedBulkCollection
): PersistedBulkCollection | null {
  const stableResults = collection.results.filter((row) => !row.pending);
  if (stableResults.length === 0) return null;
  return {
    id: collection.id,
    createdAt: collection.createdAt,
    customTitle: collection.customTitle,
    results: stableResults.map(({ session: _session, pending: _pending, ...row }) => row),
  };
}

export function reviveBulkCollection(entry: PersistedBulkCollection): SavedBulkCollection {
  const results: IdeBulkLookupRow[] = entry.results.map((row) => ({ ...row }));
  const { succeeded, failed } = summarizeBulkLookupRows(results);
  return {
    id: entry.id,
    createdAt: entry.createdAt,
    customTitle: entry.customTitle,
    title: bulkCollectionDisplayTitle(results.length, entry.customTitle),
    results,
    succeeded,
    failed,
  };
}

export function parsePersistedBulkCollections(raw: string): PersistedBulkCollection[] {
  const parsed = JSON.parse(raw) as unknown;
  if (!Array.isArray(parsed)) return [];

  return parsed
    .map((item): PersistedBulkCollection | null => {
      if (!item || typeof item !== "object") return null;
      const record = item as Partial<PersistedBulkCollection>;
      if (typeof record.id !== "string" || typeof record.createdAt !== "string") return null;
      if (!Array.isArray(record.results)) return null;
      const entry: PersistedBulkCollection = {
        id: record.id,
        createdAt: record.createdAt,
        results: record.results.filter(
          (row): row is Omit<IdeBulkLookupRow, "session" | "pending"> =>
            Boolean(row && typeof row === "object" && typeof (row as IdeBulkLookupRow).line === "number")
        ),
      };
      if (typeof record.customTitle === "string") {
        entry.customTitle = record.customTitle;
      }
      return entry;
    })
    .filter((entry): entry is PersistedBulkCollection => entry != null)
    .slice(0, MAX_SAVED_BULK_COLLECTIONS);
}

export function loadSavedBulkCollections(userId: string | undefined): SavedBulkCollection[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(bulkCollectionsStorageKey(userId));
    if (!raw) return [];
    return parsePersistedBulkCollections(raw).map(reviveBulkCollection);
  } catch {
    return [];
  }
}

export function saveSavedBulkCollections(
  userId: string | undefined,
  collections: SavedBulkCollection[]
): void {
  if (typeof window === "undefined") return;
  const payload = collections
    .slice(0, MAX_SAVED_BULK_COLLECTIONS)
    .map(stripBulkCollectionForStorage)
    .filter((entry): entry is PersistedBulkCollection => entry != null);
  window.localStorage.setItem(
    bulkCollectionsStorageKey(userId),
    JSON.stringify(payload)
  );
}

export function bulkCollectionNeedsSessionHydration(rows: IdeBulkLookupRow[]): boolean {
  return rows.some((row) => Boolean(row.sessionId && !row.session && !row.error));
}

export async function hydrateBulkCollectionRows(
  rows: IdeBulkLookupRow[],
  fetchSession: (sessionId: string) => Promise<LookupSessionWithVerdict | null>
): Promise<IdeBulkLookupRow[]> {
  return mapWithConcurrency(rows, BULK_LOOKUP_CONCURRENCY, async (row) => {
    if (row.session || row.error || !row.sessionId) return row;
    const session = await fetchSession(row.sessionId);
    if (!session) return row;
    return bulkLookupRowFromSession(row.line, row.value, session);
  });
}
