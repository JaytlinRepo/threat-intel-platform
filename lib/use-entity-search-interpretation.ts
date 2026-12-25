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

// Tag the remote response with the exact input + tab it describes, so a
// response for a previous keystroke/tab can't leak through the next query's
// debounce window and be shown in place of the fresh deterministic parse.
type RemoteInterpretation = {
  input: string;
  tab: WorkbenchEntityTab;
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
          if (!cancelled) setRemote({ input: trimmed, tab, ...response });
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

  // Only trust the remote result when it describes the current input + tab;
  // otherwise fall back to the fresh deterministic parse and keep showing
  // loading while the refinement for this input is still in flight.
  const fresh = remote && remote.input === trimmed && remote.tab === tab ? remote : null;
  const result = fresh?.result ?? immediate;
  return {
    query: result.query,
    result,
    source: fresh?.source ?? "deterministic",
    loading: loading && !fresh,
  };
}
