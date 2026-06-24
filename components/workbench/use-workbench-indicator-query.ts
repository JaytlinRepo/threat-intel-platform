"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore, useSourcesMap } from "@/lib/store";
import { useWorkbenchQuery } from "@/components/workbench/workbench-query-context";
import {
  executeQuery,
  interpret,
  isEmptyStructuredQuery,
  looksStructured,
  isTextOnlyQuery,
  renderQuery,
  EMPTY_QUERY,
  type InterpretationResult,
  type StructuredQuery,
} from "@/lib/search-query";
import { toStructuredQuery } from "@/lib/saved-searches";
import { useSearchInterpretation } from "@/lib/use-search-interpretation";
import type { ActivityClass, Indicator, IndicatorState, IndicatorType, SourceCategory } from "@/lib/types";
import type { IndicatorFacetHandlers, IndicatorQueryState } from "@/components/workbench/workbench-indicator-query-types";

const INDICATORS_PATH = "/workbench/indicators";

export function useWorkbenchIndicatorQuery(): IndicatorQueryState & {
  indicators: Indicator[];
  displayRows: Indicator[];
} {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQ = searchParams.get("q") ?? "";
  const savedId = searchParams.get("saved");

  const { draft, clearDraft: clearQueryDraft } = useWorkbenchQuery();
  const typingQ = draft.trim();
  const { result: hybridInterpretation } = useSearchInterpretation(typingQ);

  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const savedSearches = useStore((s) => s.savedSearches);
  const sources = useSourcesMap();

  const [query, setQuery] = useState<StructuredQuery>(EMPTY_QUERY);
  const [interpretation, setInterpretation] = useState<InterpretationResult | null>(null);

  const syncQueryToUrl = useCallback(
    (q: StructuredQuery) => {
      const rendered = renderQuery(q);
      if (!rendered) {
        if (urlQ || savedId) router.replace(INDICATORS_PATH);
        return;
      }
      if (rendered === urlQ) return;
      router.replace(`${INDICATORS_PATH}?q=${encodeURIComponent(rendered)}`);
    },
    [router, urlQ, savedId]
  );

  const commitQuery = useCallback(
    (updater: StructuredQuery | ((q: StructuredQuery) => StructuredQuery)) => {
      setQuery((q) => {
        const base = typingQ ? hybridInterpretation.query : q;
        const next = typeof updater === "function" ? updater({ ...base }) : updater;
        return next;
      });
      setInterpretation(null);
    },
    [typingQ, hybridInterpretation]
  );

  useEffect(() => {
    if (!typingQ) return;
    setQuery(hybridInterpretation.query);
  }, [typingQ, hybridInterpretation]);

  useEffect(() => {
    if (!urlQ) {
      if (!savedId) {
        setQuery(EMPTY_QUERY);
        setInterpretation(null);
      }
      return;
    }
    const r = interpret(urlQ);
    setQuery(r.query);
    setInterpretation(looksStructured(urlQ) ? null : r);
  }, [urlQ, savedId]);

  useEffect(() => {
    if (!savedId || urlQ) return;
    const saved = savedSearches.find((s) => s.id === savedId);
    if (!saved) return;
    const next = toStructuredQuery(saved.query);
    setQuery(next);
    setInterpretation(null);
    syncQueryToUrl(next);
  }, [savedId, urlQ, savedSearches, syncQueryToUrl]);

  const loadSavedSearch = useCallback(
    (id: string) => {
      const saved = savedSearches.find((s) => s.id === id);
      if (!saved) return;
      if (saved.naturalLanguage?.trim()) {
        router.push(`${INDICATORS_PATH}?q=${encodeURIComponent(saved.naturalLanguage.trim())}`);
        return;
      }
      const next = toStructuredQuery(saved.query);
      setQuery(next);
      setInterpretation(null);
      syncQueryToUrl(next);
    },
    [savedSearches, router, syncQueryToUrl]
  );

  const handlers: IndicatorFacetHandlers = useMemo(
    () => ({
      toggleType: (t: IndicatorType) => {
        commitQuery((q) => ({
          ...q,
          types: q.types.includes(t) ? q.types.filter((x) => x !== t) : [...q.types, t],
        }));
      },
      toggleActivity: (a: ActivityClass) => {
        commitQuery((q) => ({
          ...q,
          activities: q.activities.includes(a)
            ? q.activities.filter((x) => x !== a)
            : [...q.activities, a],
        }));
      },
      toggleSourceCat: (c: SourceCategory) => {
        commitQuery((q) => ({
          ...q,
          sourceCategories: q.sourceCategories.includes(c)
            ? q.sourceCategories.filter((x) => x !== c)
            : [...q.sourceCategories, c],
        }));
      },
      setInternalOnly: (v: boolean) => {
        commitQuery((q) => ({ ...q, internalOnly: v || undefined }));
      },
      setScoreMin: (v?: number) => {
        commitQuery((q) => ({ ...q, scoreMin: v }));
      },
      clearScores: () => {
        commitQuery((q) => ({ ...q, scoreMin: undefined, scoreMax: undefined }));
      },
      setMassScanner: (v?: boolean) => {
        commitQuery((q) => ({ ...q, massScanner: v }));
      },
      setObservedWithinDays: (v?: number) => {
        commitQuery((q) => ({ ...q, observedWithinDays: v }));
      },
      toggleState: (st: IndicatorState) => {
        commitQuery((q) => ({
          ...q,
          states: q.states.includes(st) ? q.states.filter((x) => x !== st) : [...q.states, st],
        }));
      },
      clearAll: () => {
        setQuery(EMPTY_QUERY);
        setInterpretation(null);
        clearQueryDraft();
      },
    }),
    [commitQuery, clearQueryDraft]
  );

  const liveInterpretation = useMemo(() => {
    if (!typingQ) return null;
    return looksStructured(typingQ) ? null : hybridInterpretation;
  }, [typingQ, hybridInterpretation]);

  const effectiveInterpretation = useMemo(() => {
    if (typingQ) {
      if (!liveInterpretation) return null;
      if (liveInterpretation.confidence === "low") return liveInterpretation;
      if (isTextOnlyQuery(query)) return null;
      return liveInterpretation;
    }
    return interpretation;
  }, [typingQ, liveInterpretation, query, interpretation]);

  const searchMode =
    Boolean(typingQ) || !isEmptyStructuredQuery(query) || Boolean(urlQ) || Boolean(savedId);

  const displayRows = useMemo(() => {
    if (searchMode && !isEmptyStructuredQuery(query)) {
      return executeQuery(query, indicators, evidence, sources);
    }
    if (searchMode && isEmptyStructuredQuery(query)) return [];
    return indicators;
  }, [searchMode, query, indicators, evidence, sources]);

  return {
    query,
    interpretation,
    effectiveInterpretation,
    searchMode,
    typingQ,
    urlQ,
    handlers,
    setInterpretation,
    commitQuery,
    loadSavedSearch,
    clearQueryDraft,
    indicators,
    displayRows,
  };
}

export function usePersistedFacetsCollapsed(storageKey: string) {
  const [facetsCollapsed, setFacetsCollapsed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(storageKey);
    if (saved === "1") setFacetsCollapsed(true);
    setLoaded(true);
  }, [storageKey]);

  useEffect(() => {
    if (!loaded || typeof window === "undefined") return;
    window.localStorage.setItem(storageKey, facetsCollapsed ? "1" : "0");
  }, [facetsCollapsed, loaded, storageKey]);

  return { facetsCollapsed, setFacetsCollapsed, facetsOpen: !facetsCollapsed };
}
