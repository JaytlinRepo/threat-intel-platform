"use client";

import { useEffect, useMemo, useState } from "react";
import {
  interpretEntityListQuery,
  type EntityInterpretationResult,
  type WorkbenchListQuery,
} from "@/lib/workbench-list-query";
import {
  interpretEntitySearchAction,
  type InterpretSearchSource,
} from "@/lib/search/actions";
import type { WorkbenchEntityTab } from "@/lib/workbench-tabs";

const DEBOUNCE_MS = 450;

type RemoteInterpretation = {
  result: EntityInterpretationResult;
  source: InterpretSearchSource;
} | null;

/** Instant deterministic entity filters + debounced Azure refinement when configured. */
export function useEntitySearchInterpretation(
  input: string,
  tab: WorkbenchEntityTab | null
): {
  query: WorkbenchListQuery;
  result: EntityInterpretationResult;
  source: InterpretSearchSource;
  loading: boolean;
} {
  const trimmed = input.trim();

  const immediate = useMemo(
    () => interpretEntityListQuery(trimmed, tab ?? undefined),
    [trimmed, tab]
  );

  const [remote, setRemote] = useState<RemoteInterpretation>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!tab || !trimmed) {
      setRemote(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      void interpretEntitySearchAction(trimmed, tab)
        .then((response) => {
          if (!cancelled) setRemote(response);
        })
        .catch(() => {
          if (!cancelled) setRemote(null);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmed, tab]);

  if (!tab || !trimmed) {
    return {
      query: immediate.query,
      result: immediate,
      source: "deterministic",
      loading: false,
    };
  }

  const result = remote?.result ?? immediate;
  return {
    query: result.query,
    result,
    source: remote?.source ?? "deterministic",
    loading: loading && !remote,
  };
}
