"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { ideBulkLookupAction, ideGetSessionAction } from "@/lib/ide/actions";
import {
  bulkCollectionNeedsSessionHydration,
  hydrateBulkCollectionRows,
  loadSavedBulkCollections,
  saveSavedBulkCollections,
  type SavedBulkCollection,
} from "@/lib/ide/bulk-collections-storage";
import { collectLookupSegments } from "@/lib/ide/lookup-search-input";
import {
  bulkCollectionDisplayTitle,
  bulkLookupPendingRow,
  BULK_LOOKUP_MAX_SIZE,
  maxBulkLookupLine,
  normalizeBulkCollectionTitle,
  partitionBulkAddSegments,
  remapBulkLookupLines,
  type IdeBulkLookupRow,
} from "@/lib/ide/bulk-lookup";
import type {
  BulkCollectionMutationResult,
  WorkspaceTab,
} from "@/components/ide/ide-lookup-context";

/**
 * Owns saved bulk indicator collections: per-user localStorage persistence,
 * keeping the sidebar entry in sync with its open tab, and the
 * collection-scoped actions (reopen, rename, remove, add-to). Tab state
 * itself stays in `LookupProvider`; this hook is handed the setters it
 * needs so collection mutations can update the matching tab in place.
 */
export function useLookupBulkCollections({
  collectionsUserId,
  tabsRef,
  setTabs,
  setActiveId,
  bulkDraftTabIdRef,
  resetBulkDraft,
  closeTab,
  setBusy,
  setBusyKind,
  setError,
  refreshMeta,
}: {
  collectionsUserId: string | undefined;
  tabsRef: { current: WorkspaceTab[] };
  setTabs: Dispatch<SetStateAction<WorkspaceTab[]>>;
  setActiveId: Dispatch<SetStateAction<string | null>>;
  bulkDraftTabIdRef: { current: string | null };
  resetBulkDraft: () => void;
  closeTab: (id: string) => void;
  setBusy: (busy: boolean) => void;
  setBusyKind: (kind: "lookup" | "bulk" | null) => void;
  setError: (message: string | null) => void;
  refreshMeta: () => Promise<void>;
}) {
  const [collections, setCollections] = useState<SavedBulkCollection[]>([]);
  const [collectionsReady, setCollectionsReady] = useState(false);
  const collectionsLoadedForUserRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    setCollectionsReady(false);
    collectionsLoadedForUserRef.current = undefined;
    setCollections(loadSavedBulkCollections(collectionsUserId));
    collectionsLoadedForUserRef.current = collectionsUserId;
    setCollectionsReady(true);
  }, [collectionsUserId]);

  useEffect(() => {
    if (!collectionsReady) return;
    if (collectionsLoadedForUserRef.current !== collectionsUserId) return;
    saveSavedBulkCollections(collectionsUserId, collections);
  }, [collections, collectionsUserId, collectionsReady]);

  const summarizeBulkResults = useCallback((results: IdeBulkLookupRow[]) => {
    const complete = results.filter((row) => !row.pending);
    const succeeded = complete.filter((row) => row.session && !row.error).length;
    return {
      succeeded,
      failed: complete.length - succeeded,
    };
  }, []);

  const syncCollectionEntry = useCallback(
    (tabId: string, results: IdeBulkLookupRow[], customTitle?: string) => {
      if (results.length === 0) return;
      if (results.some((row) => row.pending)) return;

      const { succeeded, failed } = summarizeBulkResults(results);
      setCollections((previous) => {
        const existing = previous.find((entry) => entry.id === tabId);
        const createdAt = existing?.createdAt ?? new Date().toISOString();
        const resolvedTitle = customTitle ?? existing?.customTitle;
        const entry: SavedBulkCollection = {
          id: tabId,
          createdAt,
          title: bulkCollectionDisplayTitle(results.length, resolvedTitle),
          customTitle: resolvedTitle,
          results,
          succeeded,
          failed,
        };
        return [entry, ...previous.filter((item) => item.id !== tabId)];
      });
    },
    [summarizeBulkResults]
  );

  const openBulkHistory = useCallback(
    (entryId: string) => {
      const entry = collections.find((item) => item.id === entryId);
      if (!entry) return;

      const openTab = (results: IdeBulkLookupRow[]) => {
        const existing = tabsRef.current.find((tab) => tab.id === entryId && tab.kind === "bulk");
        if (existing) {
          setTabs((previous) =>
            previous.map((tab) =>
              tab.id === entryId && tab.kind === "bulk"
                ? {
                    ...tab,
                    title: bulkCollectionDisplayTitle(results.length, entry.customTitle),
                    customTitle: entry.customTitle,
                    results,
                  }
                : tab
            )
          );
          setActiveId(existing.id);
          bulkDraftTabIdRef.current = existing.id;
          return;
        }

        setTabs((previous) => [
          ...previous,
          {
            id: entry.id,
            kind: "bulk",
            title: bulkCollectionDisplayTitle(results.length, entry.customTitle),
            customTitle: entry.customTitle,
            results,
          },
        ]);
        setActiveId(entry.id);
        bulkDraftTabIdRef.current = entry.id;
      };

      openTab(entry.results);

      if (!bulkCollectionNeedsSessionHydration(entry.results)) return;

      void (async () => {
        setBusy(true);
        setBusyKind("bulk");
        try {
          const hydrated = await hydrateBulkCollectionRows(entry.results, ideGetSessionAction);
          openTab(hydrated);
          syncCollectionEntry(entry.id, hydrated, entry.customTitle);
        } finally {
          setBusy(false);
          setBusyKind(null);
        }
      })();
    },
    [bulkDraftTabIdRef, collections, setActiveId, setBusy, setBusyKind, setTabs, syncCollectionEntry, tabsRef]
  );

  const removeCollection = useCallback(
    (entryId: string) => {
      setCollections((previous) => previous.filter((entry) => entry.id !== entryId));
      const tab = tabsRef.current.find((candidate) => candidate.id === entryId && candidate.kind === "bulk");
      if (tab) closeTab(tab.id);
      if (bulkDraftTabIdRef.current === entryId) resetBulkDraft();
    },
    [bulkDraftTabIdRef, closeTab, resetBulkDraft, tabsRef]
  );

  const renameBulkCollection = useCallback(
    (tabId: string, title: string) => {
      const customTitle = normalizeBulkCollectionTitle(title);
      setTabs((previous) =>
        previous.map((tab) => {
          if (tab.id !== tabId || tab.kind !== "bulk") return tab;
          return {
            ...tab,
            customTitle,
            title: bulkCollectionDisplayTitle(tab.results.length, customTitle),
          };
        })
      );
      setCollections((previous) =>
        previous.map((entry) => {
          if (entry.id !== tabId) return entry;
          return {
            ...entry,
            customTitle,
            title: bulkCollectionDisplayTitle(entry.results.length, customTitle),
          };
        })
      );
    },
    [setTabs]
  );

  const addToBulkCollection = useCallback(
    async (tabId: string, raw: string): Promise<BulkCollectionMutationResult> => {
      const tab = tabsRef.current.find(
        (candidate) => candidate.id === tabId && candidate.kind === "bulk"
      );
      if (!tab || tab.kind !== "bulk") {
        return { ok: false, message: "Bulk collection not found." };
      }

      const segments = collectLookupSegments(raw).map((segment) => segment.trim()).filter(Boolean);
      if (segments.length === 0) {
        return { ok: false, message: "Add at least one indicator." };
      }

      const { accepted, duplicates } = partitionBulkAddSegments(segments, tab.results);
      if (duplicates.length > 0) {
        return {
          ok: false,
          message: "Each indicator can only appear once in this collection.",
        };
      }
      if (accepted.length === 0) {
        return { ok: false, message: "Add at least one new indicator." };
      }
      if (tab.results.length + accepted.length > BULK_LOOKUP_MAX_SIZE) {
        return {
          ok: false,
          message: `Maximum ${BULK_LOOKUP_MAX_SIZE} indicators per collection.`,
        };
      }

      const addContext = {
        lineOffset: 0,
        firstPendingLine: 0,
        lastPendingLine: 0,
        customTitle: tab.customTitle,
      };

      setTabs((previous) =>
        previous.map((candidate) => {
          if (candidate.id !== tabId || candidate.kind !== "bulk") return candidate;
          addContext.lineOffset = maxBulkLookupLine(candidate.results);
          addContext.firstPendingLine = addContext.lineOffset + 1;
          addContext.lastPendingLine = addContext.lineOffset + accepted.length;
          addContext.customTitle = candidate.customTitle;
          const pendingRows = accepted.map((value, index) =>
            bulkLookupPendingRow(addContext.lineOffset + index + 1, value)
          );
          const mergedPending = [...candidate.results, ...pendingRows];
          return {
            ...candidate,
            results: mergedPending,
            title: bulkCollectionDisplayTitle(mergedPending.length, candidate.customTitle),
          };
        })
      );

      setBusy(true);
      setBusyKind("bulk");
      setError(null);

      try {
        const { results: newResults } = await ideBulkLookupAction(accepted);
        const remapped = remapBulkLookupLines(newResults, addContext.lineOffset);
        let merged: IdeBulkLookupRow[] = [];

        setTabs((previous) =>
          previous.map((candidate) => {
            if (candidate.id !== tabId || candidate.kind !== "bulk") return candidate;
            const stableRows = candidate.results.filter((row) => !row.pending);
            merged = [...stableRows, ...remapped];
            return {
              ...candidate,
              results: merged,
              title: bulkCollectionDisplayTitle(merged.length, candidate.customTitle),
            };
          })
        );
        // Tab closed mid-flight: map never ran, merged stays []. Don't wipe the
        // saved collection with an empty blob — merge into the sidebar entry.
        if (merged.length === 0) {
          const tabStillOpen = tabsRef.current.some(
            (candidate) => candidate.id === tabId && candidate.kind === "bulk"
          );
          if (!tabStillOpen && remapped.length > 0) {
            setCollections((previous) => {
              const existing = previous.find((entry) => entry.id === tabId);
              if (!existing) return previous;
              const stableRows = existing.results.filter((row) => !row.pending);
              const nextResults = [...stableRows, ...remapped];
              const { succeeded, failed } = summarizeBulkResults(nextResults);
              return previous.map((entry) =>
                entry.id === tabId
                  ? {
                      ...entry,
                      results: nextResults,
                      title: bulkCollectionDisplayTitle(nextResults.length, entry.customTitle),
                      succeeded,
                      failed,
                    }
                  : entry
              );
            });
            await refreshMeta();
            return { ok: true };
          }
          await refreshMeta();
          return { ok: true };
        }
        syncCollectionEntry(tabId, merged, addContext.customTitle);
        await refreshMeta();
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        let reverted: IdeBulkLookupRow[] = [];
        setTabs((previous) =>
          previous.map((candidate) => {
            if (candidate.id !== tabId || candidate.kind !== "bulk") return candidate;
            reverted = candidate.results.filter(
              (row) =>
                !(
                  row.pending &&
                  row.line >= addContext.firstPendingLine &&
                  row.line <= addContext.lastPendingLine
                )
            );
            return {
              ...candidate,
              results: reverted,
              title: bulkCollectionDisplayTitle(reverted.length, candidate.customTitle),
            };
          })
        );
        syncCollectionEntry(tabId, reverted, addContext.customTitle);
        return { ok: false, message };
      } finally {
        setBusy(false);
        setBusyKind(null);
      }
    },
    [refreshMeta, setBusy, setBusyKind, setError, setTabs, summarizeBulkResults, syncCollectionEntry, tabsRef]
  );

  return {
    collections,
    setCollections,
    syncCollectionEntry,
    openBulkHistory,
    removeCollection,
    renameBulkCollection,
    addToBulkCollection,
  };
}
