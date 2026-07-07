"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ideCompareAction,
  ideGetSessionAction,
  ideHistoryAction,
  ideLookupAction,
  idePrepareBulkLookupAction,
  ideRemoveHistoryAction,
} from "@/lib/ide/actions";
import { hasDuplicateLookupSegments } from "@/lib/ide/lookup-search-input";
import { IDE_PLAN_LIMITS, normalizeIdePlan } from "@/lib/ide/plans";
import type {
  LookupHistoryEntry,
  LookupSessionWithVerdict,
} from "@/lib/ide/lookup-repository";
import {
  IdeLookupContextProvider,
  type BulkHistoryEntry,
  type WorkspaceTab,
} from "@/components/ide/ide-lookup-context";
import {
  bulkLookupPendingRow,
  bulkLookupRowFromError,
  bulkLookupRowFromSession,
  BULK_LOOKUP_CONCURRENCY,
  mapWithConcurrency,
  type IdeBulkLookupRow,
} from "@/lib/ide/bulk-lookup";
import { LOOKUP_HOME_PATH } from "@/lib/lookup-product";

export function LookupProvider({
  initialSessionId,
  initialCompareOpen = false,
  children,
}: {
  initialSessionId?: string;
  initialCompareOpen?: boolean;
  children: React.ReactNode;
}) {
  const { data: authSession } = useSession();
  const router = useRouter();
  const plan = normalizeIdePlan(authSession?.idePlan);
  const bulkAllowed = IDE_PLAN_LIMITS[plan].bulkLookup;
  const compareAllowed = IDE_PLAN_LIMITS[plan].compare;

  const [busy, setBusy] = useState(false);
  const [busyKind, setBusyKind] = useState<"lookup" | "bulk" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<LookupHistoryEntry[]>([]);
  const [bulkHistory, setBulkHistory] = useState<BulkHistoryEntry[]>([]);
  const [tabs, setTabs] = useState<WorkspaceTab[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hydrating, setHydrating] = useState(Boolean(initialSessionId));

  const tabsRef = useRef<WorkspaceTab[]>([]);
  tabsRef.current = tabs;
  const activeIdRef = useRef<string | null>(null);
  activeIdRef.current = activeId;
  const idRef = useRef(0);
  const newId = () => `tab-${(idRef.current += 1)}`;
  const bulkDraftTabIdRef = useRef<string | null>(null);
  const submittedSegmentsRef = useRef<Set<string>>(new Set());

  const summarizeBulkResults = useCallback((results: IdeBulkLookupRow[]) => {
    const complete = results.filter((row) => !row.pending);
    const succeeded = complete.filter((row) => row.session && !row.error).length;
    return {
      succeeded,
      failed: complete.length - succeeded,
    };
  }, []);

  const syncBulkHistoryEntry = useCallback((tabId: string, results: IdeBulkLookupRow[]) => {
    const { succeeded, failed } = summarizeBulkResults(results);
    setBulkHistory((previous) => {
      const createdAt =
        previous.find((entry) => entry.id === tabId)?.createdAt ?? new Date().toISOString();
      const entry: BulkHistoryEntry = {
        id: tabId,
        createdAt,
        title: `Bulk (${results.length})`,
        results,
        succeeded,
        failed,
      };
      return [entry, ...previous.filter((item) => item.id !== tabId)];
    });
  }, [summarizeBulkResults]);

  const resetBulkDraft = useCallback(() => {
    bulkDraftTabIdRef.current = null;
    submittedSegmentsRef.current.clear();
  }, []);

  const refreshMeta = useCallback(async () => {
    setHistory(await ideHistoryAction());
  }, []);

  useEffect(() => {
    void refreshMeta();
  }, [refreshMeta]);

  const openLookupTab = useCallback((session: LookupSessionWithVerdict) => {
    const existing = tabsRef.current.find(
      (tab) => tab.kind === "lookup" && tab.sessionId === session.id
    );
    if (existing) {
      setTabs((prev) =>
        prev.map((tab) =>
          tab.id === existing.id
            ? {
                id: existing.id,
                kind: "lookup" as const,
                sessionId: session.id,
                title: session.normalizedValue,
                session,
              }
            : tab
        )
      );
      setActiveId(existing.id);
      return;
    }
    const id = newId();
    setTabs((prev) => [
      ...prev,
      { id, kind: "lookup", sessionId: session.id, title: session.normalizedValue, session },
    ]);
    setActiveId(id);
  }, []);

  const closeTab = useCallback((id: string) => {
    const index = tabsRef.current.findIndex((tab) => tab.id === id);
    const next = tabsRef.current.filter((tab) => tab.id !== id);
    if (bulkDraftTabIdRef.current === id) resetBulkDraft();
    if (activeIdRef.current === id) {
      const fallback = next[index] ?? next[index - 1] ?? null;
      setActiveId(fallback ? fallback.id : null);
    }
    setTabs(next);
  }, [resetBulkDraft]);

  const showHome = useCallback(() => {
    setActiveId(null);
    setError(null);
  }, []);

  const activeLookupSessionId = useMemo(() => {
    const active = tabs.find((tab) => tab.id === activeId);
    return active?.kind === "lookup" ? active.sessionId : null;
  }, [tabs, activeId]);

  // Reflect the active lookup in the URL so a browser refresh rehydrates it via
  // `initialSessionId` instead of dropping back to the idle view. Skip the first
  // run while a deep-linked session is still loading, so we don't strip its param.
  const urlHydratedRef = useRef(false);
  useEffect(() => {
    if (!urlHydratedRef.current) {
      urlHydratedRef.current = true;
      if (initialSessionId && !activeLookupSessionId) return;
    }
    const target = activeLookupSessionId
      ? `${LOOKUP_HOME_PATH}?session=${encodeURIComponent(activeLookupSessionId)}`
      : LOOKUP_HOME_PATH;
    router.replace(target);
  }, [activeLookupSessionId, initialSessionId, router]);

  const activateTab = useCallback(
    (tabId: string) => {
      setActiveId(tabId);
      const tab = tabsRef.current.find((candidate) => candidate.id === tabId);
      if (tab?.kind !== "lookup") return;
      void ideGetSessionAction(tab.sessionId).then((row) => {
        if (row) openLookupTab(row);
      });
    },
    [openLookupTab]
  );

  const openSession = useCallback(
    async (sessionId: string) => {
      setBusy(true);
      setError(null);
      try {
        const row = await ideGetSessionAction(sessionId);
        if (row) openLookupTab(row);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [openLookupTab]
  );

  const runBulkLookup = useCallback(
    async (values: string[]) => {
      if (!bulkAllowed) {
        setError(
          "Bulk lookup requires the Pro or Max plan — upgrade to look up multiple indicators at once."
        );
        return;
      }
      resetBulkDraft();
      setError(null);

      const id = newId();
      bulkDraftTabIdRef.current = id;
      const pendingResults = values.map((value, index) => bulkLookupPendingRow(index + 1, value));

      setTabs((prev) => [
        ...prev,
        { id, kind: "bulk", title: `Bulk (${values.length})`, results: pendingResults },
      ]);
      setActiveId(id);
      syncBulkHistoryEntry(id, pendingResults);

      setBusy(true);
      setBusyKind("bulk");

      const replaceBulkRow = (line: number, row: IdeBulkLookupRow) => {
        let nextResults: IdeBulkLookupRow[] | null = null;
        setTabs((previous) =>
          previous.map((tab) => {
            if (tab.id !== id || tab.kind !== "bulk") return tab;
            nextResults = tab.results.map((existing) => (existing.line === line ? row : existing));
            return { ...tab, results: nextResults };
          })
        );
        if (nextResults) syncBulkHistoryEntry(id, nextResults);
      };

      try {
        await idePrepareBulkLookupAction(values);

        await mapWithConcurrency(values, BULK_LOOKUP_CONCURRENCY, async (value, index) => {
          const line = index + 1;
          try {
            const record = await ideLookupAction({ value });
            replaceBulkRow(line, bulkLookupRowFromSession(line, value, record));
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            replaceBulkRow(line, bulkLookupRowFromError(line, value, message));
          }
        });

        await refreshMeta();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        setTabs((previous) => previous.filter((tab) => tab.id !== id));
        setBulkHistory((previous) => previous.filter((entry) => entry.id !== id));
        if (activeIdRef.current === id) setActiveId(null);
      } finally {
        setBusy(false);
        setBusyKind(null);
      }
    },
    [bulkAllowed, refreshMeta, resetBulkDraft, syncBulkHistoryEntry]
  );

  const appendLookupSegment = useCallback(
    async (rawSegment: string) => {
      const segment = rawSegment.trim();
      if (!segment) return;

      const segmentKey = segment.toLowerCase();
      if (submittedSegmentsRef.current.has(segmentKey)) return;
      submittedSegmentsRef.current.add(segmentKey);

      if (!bulkAllowed) {
        setBusy(true);
        setBusyKind("lookup");
        setError(null);
        try {
          const record = await ideLookupAction({ value: segment });
          openLookupTab(record);
          await refreshMeta();
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
        } finally {
          setBusy(false);
          setBusyKind(null);
        }
        return;
      }

      setBusy(true);
      setBusyKind(bulkDraftTabIdRef.current ? "bulk" : "lookup");
      setError(null);

      let tabId = bulkDraftTabIdRef.current;
      const existingTab = tabId
        ? tabsRef.current.find((tab) => tab.id === tabId && tab.kind === "bulk")
        : null;
      const nextLine =
        existingTab?.kind === "bulk" ? existingTab.results.length + 1 : 1;

      try {
        const record = await ideLookupAction({ value: segment });
        const row = bulkLookupRowFromSession(nextLine, segment, record);

        if (tabId && existingTab?.kind === "bulk") {
          const results = [...existingTab.results, row];
          setTabs((previous) =>
            previous.map((tab) =>
              tab.id === tabId && tab.kind === "bulk"
                ? { ...tab, results, title: `Bulk (${results.length})` }
                : tab
            )
          );
          syncBulkHistoryEntry(tabId, results);
        } else {
          tabId = newId();
          bulkDraftTabIdRef.current = tabId;
          const results = [row];
          setTabs((previous) => [
            ...previous,
            { id: tabId!, kind: "bulk", title: "Bulk (1)", results },
          ]);
          setActiveId(tabId);
          syncBulkHistoryEntry(tabId, results);
        }
        await refreshMeta();
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const row = bulkLookupRowFromError(nextLine, segment, message);
        if (tabId && existingTab?.kind === "bulk") {
          const results = [...existingTab.results, row];
          setTabs((previous) =>
            previous.map((tab) =>
              tab.id === tabId && tab.kind === "bulk"
                ? { ...tab, results, title: `Bulk (${results.length})` }
                : tab
            )
          );
          syncBulkHistoryEntry(tabId, results);
        } else {
          tabId = newId();
          bulkDraftTabIdRef.current = tabId;
          const results = [row];
          setTabs((previous) => [
            ...previous,
            { id: tabId!, kind: "bulk", title: "Bulk (1)", results },
          ]);
          setActiveId(tabId);
          syncBulkHistoryEntry(tabId, results);
        }
      } finally {
        setBusy(false);
        setBusyKind(null);
      }
    },
    [bulkAllowed, openLookupTab, refreshMeta, syncBulkHistoryEntry]
  );

  const runLookup = useCallback(
    async (raw: string) => {
      const target = raw.trim();
      if (!target) return;
      const values = target
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
      if (hasDuplicateLookupSegments(values)) {
        setError("Each indicator can only appear once.");
        return;
      }
      if (values.length > 1) {
        await runBulkLookup(values);
        return;
      }
      resetBulkDraft();
      setBusy(true);
      setBusyKind("lookup");
      setError(null);
      try {
        const record = await ideLookupAction({ value: target });
        openLookupTab(record);
        await refreshMeta();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
        setBusyKind(null);
      }
    },
    [openLookupTab, refreshMeta, resetBulkDraft, runBulkLookup]
  );

  const openBulkHistory = useCallback((entryId: string) => {
    const entry = bulkHistory.find((item) => item.id === entryId);
    if (!entry) return;

    const existing = tabsRef.current.find((tab) => tab.id === entryId && tab.kind === "bulk");
    if (existing) {
      setActiveId(existing.id);
      bulkDraftTabIdRef.current = existing.id;
      return;
    }

    setTabs((previous) => [
      ...previous,
      { id: entry.id, kind: "bulk", title: entry.title, results: entry.results },
    ]);
    setActiveId(entry.id);
    bulkDraftTabIdRef.current = entry.id;
  }, [bulkHistory]);

  const removeBulkFromHistory = useCallback(
    (entryId: string) => {
      setBulkHistory((previous) => previous.filter((entry) => entry.id !== entryId));
      const tab = tabsRef.current.find((candidate) => candidate.id === entryId && candidate.kind === "bulk");
      if (tab) closeTab(tab.id);
      if (bulkDraftTabIdRef.current === entryId) resetBulkDraft();
    },
    [closeTab, resetBulkDraft]
  );

  const runCompare = useCallback(
    async (left: string, right: string) => {
      const leftValue = left.trim();
      const rightValue = right.trim();
      if (!leftValue || !rightValue) return;
      setBusy(true);
      setError(null);
      try {
        const result = await ideCompareAction({ left: leftValue, right: rightValue });
        const id = newId();
        setTabs((prev) => [
          ...prev,
          {
            id,
            kind: "compare",
            title: `${result.left.value} vs ${result.right.value}`,
            result,
          },
        ]);
        setActiveId(id);
        await refreshMeta();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [refreshMeta]
  );

  const removeFromHistory = useCallback(
    async (sessionId: string) => {
      setError(null);
      try {
        await ideRemoveHistoryAction(sessionId);
        const tab = tabsRef.current.find(
          (candidate) => candidate.kind === "lookup" && candidate.sessionId === sessionId
        );
        if (tab) closeTab(tab.id);
        await refreshMeta();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [closeTab, refreshMeta]
  );

  useEffect(() => {
    if (!initialSessionId) return;
    let cancelled = false;
    void ideGetSessionAction(initialSessionId)
      .then((row) => {
        if (row && !cancelled) openLookupTab(row);
      })
      .finally(() => {
        if (!cancelled) setHydrating(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialSessionId, openLookupTab]);

  const clearError = useCallback(() => setError(null), []);

  return (
    <IdeLookupContextProvider
      value={{
        runLookup,
        appendLookupSegment,
        runCompare,
        busy,
        busyKind,
        error,
        clearError,
        bulkAllowed,
        compareAllowed,
        initialCompareOpen,
        history,
        bulkHistory,
        tabs,
        activeId,
        hydrating,
        activateTab,
        closeTab,
        openSession,
        openBulkHistory,
        removeFromHistory,
        removeBulkFromHistory,
        showHome,
      }}
    >
      {children}
    </IdeLookupContextProvider>
  );
}
