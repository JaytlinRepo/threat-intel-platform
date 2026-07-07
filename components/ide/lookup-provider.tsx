"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ideBulkLookupAction,
  ideCompareAction,
  ideGetSessionAction,
  ideHistoryAction,
  ideLookupAction,
  ideRemoveHistoryAction,
} from "@/lib/ide/actions";
import { IDE_PLAN_LIMITS, normalizeIdePlan } from "@/lib/ide/plans";
import type {
  LookupHistoryEntry,
  LookupSessionWithVerdict,
} from "@/lib/ide/lookup-repository";
import {
  IdeLookupContextProvider,
  type WorkspaceTab,
} from "@/components/ide/ide-lookup-context";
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
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<LookupHistoryEntry[]>([]);
  const [tabs, setTabs] = useState<WorkspaceTab[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hydrating, setHydrating] = useState(Boolean(initialSessionId));

  const tabsRef = useRef<WorkspaceTab[]>([]);
  tabsRef.current = tabs;
  const activeIdRef = useRef<string | null>(null);
  activeIdRef.current = activeId;
  const idRef = useRef(0);
  const newId = () => `tab-${(idRef.current += 1)}`;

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
    if (activeIdRef.current === id) {
      const fallback = next[index] ?? next[index - 1] ?? null;
      setActiveId(fallback ? fallback.id : null);
    }
    setTabs(next);
  }, []);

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
      setBusy(true);
      setError(null);
      try {
        const { results } = await ideBulkLookupAction(values);
        const id = newId();
        setTabs((prev) => [
          ...prev,
          { id, kind: "bulk", title: `Bulk (${results.length})`, results },
        ]);
        setActiveId(id);
        await refreshMeta();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [bulkAllowed, refreshMeta]
  );

  const runLookup = useCallback(
    async (raw: string) => {
      const target = raw.trim();
      if (!target) return;
      const values = target
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
      if (values.length > 1) {
        await runBulkLookup(values);
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const record = await ideLookupAction({ value: target });
        openLookupTab(record);
        await refreshMeta();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [openLookupTab, refreshMeta, runBulkLookup]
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

  return (
    <IdeLookupContextProvider
      value={{
        runLookup,
        runCompare,
        busy,
        error,
        bulkAllowed,
        compareAllowed,
        initialCompareOpen,
        history,
        tabs,
        activeId,
        hydrating,
        activateTab,
        closeTab,
        openSession,
        removeFromHistory,
        showHome,
      }}
    >
      {children}
    </IdeLookupContextProvider>
  );
}
