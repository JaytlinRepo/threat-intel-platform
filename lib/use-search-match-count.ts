"use client";

import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { executeQuery, isEmptyStructuredQuery, type StructuredQuery } from "@/lib/search-query";

/** Count indicators matching a structured query (for live search previews). */
export function useSearchMatchCount(
  query: StructuredQuery,
  opts?: { enabled?: boolean }
): number {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useStore((s) => s.sources);

  const sourcesById = useMemo(
    () => Object.fromEntries(sources.map((s) => [s.id, s])),
    [sources]
  );

  return useMemo(() => {
    if (opts?.enabled === false || isEmptyStructuredQuery(query)) return 0;
    return executeQuery(query, indicators, evidence, sourcesById).length;
  }, [query, indicators, evidence, sourcesById, opts?.enabled]);
}
