"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import {
  ideBulkLookupAction,
  ideCompareAction,
  ideCveDossierAction,
  ideMalwareDossierAction,
  ideGetMalwareSessionAction,
  ideGetCveSessionAction,
  ideGetSessionAction,
  ideLookupAction,
  ideRemoveHistoryAction,
  ideUsageSummaryAction,
} from "@/lib/ide/actions";
import { isValidCveId } from "@/lib/platform-feeds/cve-id";
import {
  hasDuplicateLookupSegments,
  partitionLookupSegments,
} from "@/lib/ide/lookup-search-input";
import { IDE_PLAN_LIMITS, normalizeIdePlan } from "@/lib/ide/plans";
import {
  isKindUsageExhausted,
  isSharedUsageExhausted,
  type UsageSummary,
} from "@/lib/ide/usage-math";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import type { IdeHistoryEntry } from "@/lib/ide/history-entry";
import type { CveDossier } from "@/lib/ide/cve-dossier";
import type { MalwareDossier } from "@/lib/ide/malware-dossier";
import {
  IdeLookupContextProvider,
  type WorkspaceTab,
} from "@/components/ide/ide-lookup-context";
import {
  bulkCollectionDisplayTitle,
  bulkLookupPendingRow,
  bulkLookupRowFromError,
  bulkLookupRowFromSession,
} from "@/lib/ide/bulk-lookup";
import { LOOKUP_HOME_PATH } from "@/lib/lookup-product";
import { useLookupHistorySync } from "@/components/ide/use-lookup-history-sync";
import { useLookupSessionHydration } from "@/components/ide/use-lookup-session-hydration";
import { useLookupEnrichmentRefresh } from "@/components/ide/use-lookup-enrichment-refresh";
import { useLookupBulkCollections } from "@/components/ide/use-lookup-bulk-collections";

/** Survives LookupProvider remounts so a soft-nav can't re-issue the same replace. */
let lastWrittenLookupDeepLinkUrl: string | null = null;

export function LookupProvider({
  initialSessionId,
  initialCveSessionId,
  initialCompareOpen = false,
  children,
}: {
  initialSessionId?: string;
  initialCveSessionId?: string;
  initialCompareOpen?: boolean;
  children: React.ReactNode;
}) {
  const { data: authSession, status: authStatus } = useSession();
  const plan = normalizeIdePlan(authSession?.idePlan);
  const bulkAllowed = IDE_PLAN_LIMITS[plan].bulkLookup;
  const compareAllowed = IDE_PLAN_LIMITS[plan].compare;

  const [busy, setBusy] = useState(false);
  const [busyKind, setBusyKind] = useState<"lookup" | "bulk" | null>(null);
  const [pendingLookupValue, setPendingLookupValue] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tabs, setTabs] = useState<WorkspaceTab[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [usageSummary, setUsageSummary] = useState<UsageSummary | null>(null);

  const {
    history,
    historyError,
    refreshMeta,
    upsertHistoryEntry,
    upsertCveHistoryEntry,
    upsertMalwareHistoryEntry,
  } = useLookupHistorySync(authStatus, authSession?.userId);

  const { hydrating, openCveTabRef, openLookupTabRef } = useLookupSessionHydration({
    initialSessionId,
    initialCveSessionId,
  });

  const tabsRef = useRef<WorkspaceTab[]>([]);
  tabsRef.current = tabs;
  const activeIdRef = useRef<string | null>(null);
  activeIdRef.current = activeId;
  const idRef = useRef(0);
  const newId = () => `tab-${(idRef.current += 1)}`;
  const bulkDraftTabIdRef = useRef<string | null>(null);
  const submittedSegmentsRef = useRef<Set<string>>(new Set());

  const resetBulkDraft = useCallback(() => {
    bulkDraftTabIdRef.current = null;
    submittedSegmentsRef.current.clear();
  }, []);

  const refreshUsage = useCallback(async () => {
    try {
      const summary = await ideUsageSummaryAction();
      setUsageSummary(summary);
    } catch (err) {
      console.error("[lookup] failed to load usage:", err);
    }
  }, []);

  const usageExhausted = usageSummary ? isSharedUsageExhausted(usageSummary) : false;
  const refreshExhausted = usageSummary
    ? isKindUsageExhausted(usageSummary, "manual_refresh")
    : false;
  const reportExhausted = usageSummary
    ? isKindUsageExhausted(usageSummary, "report")
    : false;

  const openCveTab = useCallback(
    (input: {
      sessionId: string;
      dossier: CveDossier;
      createdAt?: string;
      lastViewedAt?: string;
    }) => {
      const existingTab = tabsRef.current.find(
        (tab) => tab.kind === "cve" && tab.sessionId === input.sessionId
      );
      if (existingTab) {
        // Avoid rewriting the tab (and remounting the assessment panel) when the
        // same CVE session is already open — hydrate / history clicks hit this path.
        const dossierUnchanged =
          existingTab.kind === "cve" &&
          existingTab.dossier.cveId === input.dossier.cveId &&
          existingTab.dossier.found === input.dossier.found;
        const alreadyActive = activeIdRef.current === existingTab.id;
        if (!dossierUnchanged) {
          setTabs((prev) =>
            prev.map((tab) =>
              tab.id === existingTab.id && tab.kind === "cve"
                ? { ...tab, dossier: input.dossier, title: input.dossier.cveId }
                : tab
            )
          );
        }
        if (!alreadyActive) setActiveId(existingTab.id);
        if (dossierUnchanged && alreadyActive) return;
      } else {
        const id = newId();
        setTabs((prev) => [
          ...prev,
          {
            id,
            kind: "cve",
            sessionId: input.sessionId,
            title: input.dossier.cveId,
            dossier: input.dossier,
          },
        ]);
        setActiveId(id);
      }
      const now = new Date().toISOString();
      upsertCveHistoryEntry({
        id: input.sessionId,
        cveId: input.dossier.cveId,
        createdAt: input.createdAt ?? now,
        lastViewedAt: input.lastViewedAt ?? now,
      });
    },
    [upsertCveHistoryEntry]
  );
  openCveTabRef.current = openCveTab;

  const openMalwareTab = useCallback(
    (input: {
      sessionId: string | null;
      dossier: MalwareDossier;
      createdAt?: string;
      lastViewedAt?: string;
    }) => {
      const title = input.dossier.family?.printable ?? input.dossier.query;
      const existingTab = input.sessionId
        ? tabsRef.current.find(
            (tab) => tab.kind === "malware" && tab.sessionId === input.sessionId
          )
        : undefined;
      if (existingTab) {
        setTabs((prev) =>
          prev.map((tab) =>
            tab.id === existingTab.id && tab.kind === "malware"
              ? { ...tab, dossier: input.dossier, title }
              : tab
          )
        );
        setActiveId(existingTab.id);
      } else {
        const id = newId();
        setTabs((prev) => [
          ...prev,
          { id, kind: "malware", sessionId: input.sessionId, title, dossier: input.dossier },
        ]);
        setActiveId(id);
      }
      if (input.sessionId && input.dossier.family) {
        const now = new Date().toISOString();
        upsertMalwareHistoryEntry({
          id: input.sessionId,
          familyId: input.dossier.family.id,
          familyName: input.dossier.family.printable,
          createdAt: input.createdAt ?? now,
          lastViewedAt: input.lastViewedAt ?? now,
        });
      }
    },
    [upsertMalwareHistoryEntry]
  );

  useEffect(() => {
    if (authStatus !== "authenticated") return;
    void refreshUsage();
  }, [authStatus, refreshUsage]);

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
  openLookupTabRef.current = openLookupTab;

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

  const {
    collections,
    setCollections,
    syncCollectionEntry,
    openBulkHistory,
    removeCollection,
    renameBulkCollection,
    addToBulkCollection,
  } = useLookupBulkCollections({
    collectionsUserId: authSession?.userId,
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
  });

  const showHome = useCallback(() => {
    setActiveId(null);
    setError(null);
  }, []);

  const activeDeepLink = useMemo(() => {
    const active = tabs.find((tab) => tab.id === activeId);
    if (active?.kind === "lookup") {
      return { kind: "session" as const, id: active.sessionId };
    }
    if (active?.kind === "cve") {
      return { kind: "cve" as const, id: active.sessionId };
    }
    return null;
  }, [tabs, activeId]);

  // Mirror the active lookup/CVE into the address bar with history.replaceState —
  // NOT router.replace. Soft-nav replace re-renders the force-dynamic /lookup RSC
  // tree, remounts this provider, re-hydrates the tab, and aborts CVE assessment
  // in a loop. replaceState updates the URL for refresh/share without Next navigation.
  const urlHydratedRef = useRef(false);
  const deepLinkKind = activeDeepLink?.kind ?? null;
  const deepLinkId = activeDeepLink?.id ?? null;
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!urlHydratedRef.current) {
      urlHydratedRef.current = true;
      if ((initialSessionId || initialCveSessionId) && !deepLinkKind) return;
    }
    const target =
      deepLinkKind && deepLinkId
        ? deepLinkKind === "cve"
          ? `${LOOKUP_HOME_PATH}?cve=${encodeURIComponent(deepLinkId)}`
          : `${LOOKUP_HOME_PATH}?session=${encodeURIComponent(deepLinkId)}`
        : LOOKUP_HOME_PATH;

    const current = `${window.location.pathname}${window.location.search}`;
    if (current === target || lastWrittenLookupDeepLinkUrl === target) {
      lastWrittenLookupDeepLinkUrl = target;
      return;
    }

    lastWrittenLookupDeepLinkUrl = target;
    window.history.replaceState(window.history.state, "", target);
  }, [deepLinkKind, deepLinkId, initialCveSessionId, initialSessionId]);

  const activateTab = useCallback((tabId: string) => {
    // Switching to an already-open tab must be instant: the tab already holds
    // its full session/dossier/results. Re-fetching here re-ran a DB read +
    // performGetLookupSession (incl. the needsRecovery re-enrichment) and
    // remounted the detail panel on every click. Freshness is handled at open
    // time and by the explicit "Refresh enrichment" action.
    setActiveId(tabId);
  }, []);

  const refreshSessionEnrichment = useLookupEnrichmentRefresh({
    refreshExhausted,
    openLookupTab,
    refreshMeta,
    refreshUsage,
    setBusy,
    setBusyKind,
    setError,
  });

  const openCveDossier = useCallback(
    async (cveId: string) => {
      // Quota is enforced server-side so reopening an existing CVE still works
      // when the shared Usage pool is exhausted.
      resetBulkDraft();
      setBusy(true);
      setBusyKind("lookup");
      setPendingLookupValue(cveId);
      setError(null);
      try {
        const { dossier, sessionId } = await ideCveDossierAction({ cveId });
        openCveTab({ sessionId, dossier });
        await refreshMeta();
        await refreshUsage();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        await refreshUsage();
      } finally {
        setBusy(false);
        setBusyKind(null);
        setPendingLookupValue(null);
      }
    },
    [openCveTab, refreshMeta, refreshUsage, resetBulkDraft]
  );

  const openMalwareDossier = useCallback(
    async (query: string) => {
      resetBulkDraft();
      setBusy(true);
      setBusyKind("lookup");
      setPendingLookupValue(query);
      setError(null);
      try {
        const { dossier, sessionId } = await ideMalwareDossierAction({ query });
        openMalwareTab({ sessionId, dossier });
        await refreshMeta();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
        setBusyKind(null);
        setPendingLookupValue(null);
      }
    },
    [openMalwareTab, refreshMeta, resetBulkDraft]
  );

  const runBulkLookup = useCallback(
    async (values: string[]) => {
      if (!bulkAllowed) {
        setError(
          "Bulk lookup requires the Pro or Max plan — upgrade to look up multiple indicators at once."
        );
        return;
      }
      if (usageExhausted) {
        setError(
          "Daily Usage limit reached — resets tomorrow (UTC), or upgrade to continue."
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
        {
          id,
          kind: "bulk",
          title: bulkCollectionDisplayTitle(values.length),
          results: pendingResults,
        },
      ]);
      setActiveId(id);

      setBusy(true);
      setBusyKind("bulk");

      try {
        const { results } = await ideBulkLookupAction(values);
        setTabs((previous) =>
          previous.map((tab) =>
            tab.id === id && tab.kind === "bulk"
              ? {
                  ...tab,
                  results,
                  title: bulkCollectionDisplayTitle(results.length, tab.customTitle),
                }
              : tab
          )
        );
        syncCollectionEntry(id, results);
        await refreshMeta();
        await refreshUsage();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        setTabs((previous) => previous.filter((tab) => tab.id !== id));
        setCollections((previous) => previous.filter((entry) => entry.id !== id));
        if (activeIdRef.current === id) setActiveId(null);
        await refreshUsage();
      } finally {
        setBusy(false);
        setBusyKind(null);
      }
    },
    [
      bulkAllowed,
      refreshMeta,
      refreshUsage,
      resetBulkDraft,
      setCollections,
      syncCollectionEntry,
      usageExhausted,
    ]
  );

  const appendLookupSegment = useCallback(
    async (rawSegment: string) => {
      const segment = rawSegment.trim();
      if (!segment) return;

      const segmentKey = segment.toLowerCase();
      if (submittedSegmentsRef.current.has(segmentKey)) return;

      // CVE segments open a dossier tab — never go through IOC parse / bulk rows.
      // Quota is enforced server-side so reopening an existing CVE still works
      // when the shared Usage pool is exhausted.
      if (isValidCveId(segment)) {
        submittedSegmentsRef.current.add(segmentKey);
        await openCveDossier(segment);
        return;
      }

      if (usageExhausted) {
        setError(
          "Daily Usage limit reached — resets tomorrow (UTC), or upgrade to continue."
        );
        return;
      }

      submittedSegmentsRef.current.add(segmentKey);

      if (!bulkAllowed) {
        setBusy(true);
        setBusyKind("lookup");
        setPendingLookupValue(segment);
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
          setPendingLookupValue(null);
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
          syncCollectionEntry(tabId, results);
        } else {
          tabId = newId();
          bulkDraftTabIdRef.current = tabId;
          const results = [row];
          setTabs((previous) => [
            ...previous,
            { id: tabId!, kind: "bulk", title: "Bulk (1)", results },
          ]);
          setActiveId(tabId);
          syncCollectionEntry(tabId, results);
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
          syncCollectionEntry(tabId, results);
        } else {
          tabId = newId();
          bulkDraftTabIdRef.current = tabId;
          const results = [row];
          setTabs((previous) => [
            ...previous,
            { id: tabId!, kind: "bulk", title: "Bulk (1)", results },
          ]);
          setActiveId(tabId);
          syncCollectionEntry(tabId, results);
        }
      } finally {
        setBusy(false);
        setBusyKind(null);
      }
    },
    [bulkAllowed, openCveDossier, openLookupTab, refreshMeta, refreshUsage, syncCollectionEntry, usageExhausted]
  );

  const openHistoryEntry = useCallback(
    async (entry: IdeHistoryEntry) => {
      if (entry.kind === "cve") {
        setBusy(true);
        setBusyKind("lookup");
        setError(null);
        try {
          const row = await ideGetCveSessionAction(entry.id);
          if (row?.dossier) {
            openCveTab({
              sessionId: row.id,
              dossier: row.dossier,
              createdAt: row.createdAt,
              lastViewedAt: row.lastViewedAt,
            });
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
        } finally {
          setBusy(false);
          setBusyKind(null);
        }
        return;
      }

      if (entry.kind === "malware") {
        setBusy(true);
        setBusyKind("lookup");
        setError(null);
        try {
          const row = await ideGetMalwareSessionAction(entry.id);
          if (row?.dossier) {
            openMalwareTab({
              sessionId: row.id,
              dossier: row.dossier,
              createdAt: row.createdAt,
              lastViewedAt: row.lastViewedAt,
            });
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
        } finally {
          setBusy(false);
          setBusyKind(null);
        }
        return;
      }

      setBusy(true);
      setError(null);
      try {
        const row = await ideGetSessionAction(entry.id);
        if (row) {
          openLookupTab(row);
          upsertHistoryEntry(row);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [openCveTab, openMalwareTab, openLookupTab, upsertHistoryEntry]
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

      const { cveIds, malwareQueries, indicatorValues } = partitionLookupSegments(values);

      // CVE dossiers are metered server-side (reopen is free), so don't gate them
      // on the client Usage exhaustion check used for new IOC lookups.
      for (const cveId of cveIds) {
        await openCveDossier(cveId);
      }

      // Malware-family dossiers (server confirms against the ThreatFox catalog).
      for (const query of malwareQueries) {
        await openMalwareDossier(query);
      }

      if (indicatorValues.length === 0) return;

      if (usageExhausted) {
        setError(
          "Daily Usage limit reached — resets tomorrow (UTC), or upgrade to continue."
        );
        return;
      }

      if (indicatorValues.length > 1) {
        await runBulkLookup(indicatorValues);
        return;
      }

      const indicatorValue = indicatorValues[0]!;
      resetBulkDraft();
      setBusy(true);
      setBusyKind("lookup");
      setPendingLookupValue(indicatorValue);
      setError(null);
      try {
        const record = await ideLookupAction({ value: indicatorValue });
        openLookupTab(record);
        upsertHistoryEntry(record);
        await refreshMeta();
        await refreshUsage();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        await refreshUsage();
      } finally {
        setBusy(false);
        setBusyKind(null);
        setPendingLookupValue(null);
      }
    },
    [
      openCveDossier,
      openMalwareDossier,
      openLookupTab,
      refreshMeta,
      refreshUsage,
      resetBulkDraft,
      runBulkLookup,
      upsertHistoryEntry,
      usageExhausted,
    ]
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
    async (entry: IdeHistoryEntry) => {
      setError(null);
      try {
        await ideRemoveHistoryAction({ kind: entry.kind, sessionId: entry.id });
        const tab = tabsRef.current.find((candidate) =>
          entry.kind === "cve"
            ? candidate.kind === "cve" && candidate.sessionId === entry.id
            : candidate.kind === "lookup" && candidate.sessionId === entry.id
        );
        if (tab) closeTab(tab.id);
        await refreshMeta();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [closeTab, refreshMeta]
  );

  const clearError = useCallback(() => setError(null), []);

  const contextValue = useMemo(
    () => ({
      runLookup,
      appendLookupSegment,
      runCompare,
      busy,
      busyKind,
      pendingLookupValue,
      error,
      historyError,
      clearError,
      bulkAllowed,
      compareAllowed,
      usageExhausted,
      refreshExhausted,
      reportExhausted,
      refreshUsage,
      initialCompareOpen,
      history,
      collections,
      tabs,
      activeId,
      hydrating,
      activateTab,
      closeTab,
      openHistoryEntry,
      openCveDossier,
      refreshSessionEnrichment,
      openBulkHistory,
      removeFromHistory,
      removeCollection,
      addToBulkCollection,
      renameBulkCollection,
      showHome,
    }),
    [
      runLookup,
      appendLookupSegment,
      runCompare,
      busy,
      busyKind,
      pendingLookupValue,
      error,
      historyError,
      clearError,
      bulkAllowed,
      compareAllowed,
      usageExhausted,
      refreshExhausted,
      reportExhausted,
      refreshUsage,
      initialCompareOpen,
      history,
      collections,
      tabs,
      activeId,
      hydrating,
      activateTab,
      closeTab,
      openHistoryEntry,
      openCveDossier,
      refreshSessionEnrichment,
      openBulkHistory,
      removeFromHistory,
      removeCollection,
      addToBulkCollection,
      renameBulkCollection,
      showHome,
    ]
  );

  return (
    <IdeLookupContextProvider value={contextValue}>
      {children}
    </IdeLookupContextProvider>
  );
}
