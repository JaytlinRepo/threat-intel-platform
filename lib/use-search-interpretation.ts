"use client";

import { useEffect, useMemo, useState } from "react";
import { interpret, looksStructured, type InterpretationResult } from "@/lib/search-query";
import {
  interpretSearchAction,
  type InterpretSearchResponse,
  type InterpretSearchSource,
} from "@/lib/search/actions";

const DEBOUNCE_MS = 450;

// Tag the remote response with the exact input it describes. Without this, a
// response for a previous keystroke stays in state through the next query's
// debounce window and gets shown in place of the fresh deterministic parse —
// stale chips with no loading indicator, defeating the "instant chips" contract.
type RemoteInterpretation = { input: string; response: InterpretSearchResponse } | null;

/** Instant deterministic chips + debounced Azure refinement when configured. */
export function useSearchInterpretation(input: string): {
  result: InterpretationResult;
  source: InterpretSearchSource;
  loading: boolean;
} {
  const trimmed = input.trim();

  const immediate = useMemo(() => {
    if (!trimmed) return interpret("");
    return interpret(trimmed);
  }, [trimmed]);

  const [remote, setRemote] = useState<RemoteInterpretation>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!trimmed || looksStructured(trimmed)) {
      setRemote(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      void interpretSearchAction(trimmed)
        .then((response) => {
          if (!cancelled) setRemote({ input: trimmed, response });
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
  }, [trimmed]);

  if (!trimmed || looksStructured(trimmed)) {
    return { result: immediate, source: "deterministic", loading: false };
  }

  // Only trust the remote result when it describes the current input; otherwise
  // fall back to the fresh deterministic parse (and keep showing loading while
  // the refinement for this input is still in flight).
  const fresh = remote && remote.input === trimmed ? remote.response : null;
  return {
    result: fresh?.result ?? immediate,
    source: fresh?.source ?? "deterministic",
    loading: loading && !fresh,
  };
}
