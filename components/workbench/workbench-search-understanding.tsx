"use client";

import { useMemo } from "react";
import { usePathname } from "next/navigation";
import { looksStructured } from "@/lib/search-query";
import {
  describeStructuredQuery,
  entityMatchCountLine,
  interpretationHeadline,
  searchMatchCountLine,
} from "@/lib/search-narrative";
import { useSearchInterpretation } from "@/lib/use-search-interpretation";
import { useSearchMatchCount } from "@/lib/use-search-match-count";
import { useEntitySearchInterpretation } from "@/lib/use-entity-search-interpretation";
import { useEntitySearchMatchCount } from "@/lib/use-entity-search-match-count";
import { isWorkbenchEntityTab, workbenchTabPath } from "@/lib/workbench-tabs";
import { describeWorkbenchListQuery, hasWorkbenchListFilters } from "@/lib/workbench-list-query";
import { useWorkbenchQuery } from "@/components/workbench/workbench-query-context";
import { Loader2, Sparkles } from "lucide-react";

export function WorkbenchSearchUnderstanding() {
  const pathname = usePathname();
  const { draft } = useWorkbenchQuery();
  const trimmed = draft.trim();
  const tabPath = workbenchTabPath(pathname);
  const onIndicators = tabPath === "/workbench/indicators";
  const entityTab = isWorkbenchEntityTab(tabPath) ? tabPath : null;

  const { result, source, loading } = useSearchInterpretation(trimmed);
  const {
    query: entityQuery,
    source: entitySource,
    loading: entityLoading,
  } = useEntitySearchInterpretation(trimmed, entityTab);

  const matchCount = useSearchMatchCount(result.query, {
    enabled: onIndicators && Boolean(trimmed) && !looksStructured(trimmed),
  });

  const entityMatchCount = useEntitySearchMatchCount(entityQuery, entityTab, {
    enabled: Boolean(entityTab) && Boolean(trimmed),
  });

  const entityUnderstanding = useMemo(() => {
    if (!trimmed || onIndicators) return null;
    const chips = describeWorkbenchListQuery(entityQuery);
    if (!hasWorkbenchListFilters(entityQuery) || (chips.length === 0 && !entityLoading)) {
      return null;
    }
    return {
      chips,
      source: entitySource,
      loading: entityLoading,
      matchCount: entityMatchCount,
      tab: entityTab,
    };
  }, [trimmed, onIndicators, entityQuery, entitySource, entityLoading, entityMatchCount, entityTab]);

  const understanding = useMemo(() => {
    if (!trimmed || !onIndicators) return null;
    if (looksStructured(trimmed)) return null;
    const chips = describeStructuredQuery(result.query);
    if (chips.length === 0 && !loading) return null;
    return {
      headline: chips.length > 0 ? interpretationHeadline(trimmed, result) : null,
      chips,
      confidence: result.confidence,
      ambiguities: result.ambiguities,
      source,
      loading,
      matchCount,
    };
  }, [trimmed, onIndicators, result, source, loading, matchCount]);

  if (!understanding && !entityUnderstanding) return null;

  if (entityUnderstanding) {
    return (
      <div className="border-t border-white/[0.06] px-3 pb-2 pt-2.5">
        <div className="flex items-start gap-2">
          {entityUnderstanding.loading ? (
            <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-sky-300/70" />
          ) : (
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300/80" />
          )}
          <div className="min-w-0 space-y-2">
            {entityUnderstanding.loading && entityUnderstanding.chips.length === 0 && (
              <p className="text-[13px] text-[#D6D8D8]/65">Understanding your question…</p>
            )}
            {entityUnderstanding.chips.length > 0 && entityUnderstanding.tab && (
              <p className="text-[12px] text-[#D6D8D8]/60">
                {entityMatchCountLine(
                  entityUnderstanding.tab,
                  entityUnderstanding.matchCount,
                  entityUnderstanding.loading
                )}
              </p>
            )}
            <div className="flex flex-wrap gap-1.5">
              {entityUnderstanding.chips.map((chip) => (
                <span
                  key={chip}
                  className="rounded-full border border-sky-400/25 bg-sky-400/[0.06] px-2.5 py-0.5 text-[12px] text-sky-100/90"
                >
                  {chip}
                </span>
              ))}
            </div>
            {entityUnderstanding.source === "azure" && !entityUnderstanding.loading && (
              <p className="text-[11px] text-sky-200/60">Refined with Azure OpenAI</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!understanding) return null;

  return (
    <div className="border-t border-white/[0.06] px-3 pb-2 pt-2.5">
      <div className="flex items-start gap-2">
        {understanding.loading ? (
          <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-sky-300/70" />
        ) : (
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300/80" />
        )}
        <div className="min-w-0 space-y-2">
          {understanding.loading && understanding.chips.length === 0 && (
            <p className="text-[13px] text-[#D6D8D8]/65">Understanding your question…</p>
          )}
          {understanding.headline && (
            <p className="text-[13px] leading-relaxed text-[#D6D8D8]/85">
              {understanding.headline}
            </p>
          )}
          {understanding.chips.length > 0 && (
            <p className="text-[12px] text-[#D6D8D8]/60">
              {searchMatchCountLine(understanding.matchCount, understanding.loading)}
            </p>
          )}
          <div className="flex flex-wrap gap-1.5">
            {understanding.chips.map((chip) => (
              <span
                key={chip}
                className="rounded-full border border-sky-400/25 bg-sky-400/[0.06] px-2.5 py-0.5 text-[12px] text-sky-100/90"
              >
                {chip}
              </span>
            ))}
          </div>
          {understanding.ambiguities.length > 0 && (
            <p className="text-[12px] text-amber-200/85">
              “{understanding.ambiguities[0].token}” could mean{" "}
              {understanding.ambiguities[0].options.join(" or ")} — refine if needed.
            </p>
          )}
          {understanding.source === "azure" && !understanding.loading && (
            <p className="text-[11px] text-sky-200/60">Refined with Azure OpenAI</p>
          )}
        </div>
      </div>
    </div>
  );
}
