"use client";

import { useEffect, useMemo, useState } from "react";
import { interpret, looksStructured, type InterpretationResult } from "@/lib/search-query";
import {
  interpretSearchAction,
  type InterpretSearchResponse,
  type InterpretSearchSource,
} from "@/lib/search/actions";

const DEBOUNCE_MS = 450;

type RemoteInterpretation = InterpretSearchResponse | null;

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
  }, [trimmed]);

  if (!trimmed || looksStructured(trimmed)) {
    return { result: immediate, source: "deterministic", loading: false };
  }

  return {
    result: remote?.result ?? immediate,
    source: remote?.source ?? "deterministic",
    loading: loading && !remote,
  };
}
