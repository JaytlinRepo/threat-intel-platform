"use client";

// Workbench › Indicators — inventory browse and structured search on one surface.

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore, useSourcesMap } from "@/lib/store";
import { canRead, canSubmit } from "@/lib/rbac";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import { WorkbenchIndicatorFacets } from "@/components/workbench/workbench-indicator-facets";
import { WorkbenchIndicatorResultsPanel } from "@/components/workbench/workbench-indicator-results-panel";
import {
  usePersistedFacetsCollapsed,
  useWorkbenchIndicatorQuery,
} from "@/components/workbench/use-workbench-indicator-query";
import { TEACHING_KEYS } from "@/lib/teaching-state";
import { TeachingCard, TeachingLink, TeachingStep } from "@/components/teaching/teaching-card";
import { cn } from "@/lib/utils";
import { PanelLeft } from "lucide-react";
import { TooltipInfo } from "@/components/ui/tooltip-info";

const INDICATORS_PATH = "/workbench/indicators";
const FACETS_COLLAPSE_KEY = "tg:workbench:facets-collapsed";

export function WorkbenchIndicatorsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const evidence = useStore((s) => s.evidence);
  const sourcesById = useSourcesMap();
  const threatGroups = useStore((s) => s.threatGroups);
  const tenantAssets = useStore((s) => s.tenantAssets);
  const currentUser = useStore((s) => s.currentUser());
  const { openIndicator } = useEntityOverlay();
  const submitAllowed = canSubmit(currentUser);

  const {
    query,
    effectiveInterpretation,
    searchMode,
    typingQ,
    urlQ,
    handlers,
    setInterpretation,
    commitQuery,
    loadSavedSearch,
    indicators,
    displayRows,
    suppressedNoiseCount,
    focusOnThreats,
    setFocusOnThreats,
  } = useWorkbenchIndicatorQuery();

  const { facetsCollapsed, setFacetsCollapsed, facetsOpen } =
    usePersistedFacetsCollapsed(FACETS_COLLAPSE_KEY);

  useEffect(() => {
    const selected = searchParams.get("selected");
    if (!selected) return;
    openIndicator(selected);
    const sp = new URLSearchParams(searchParams.toString());
    sp.delete("selected");
    router.replace(`${INDICATORS_PATH}${sp.toString() ? `?${sp.toString()}` : ""}`, {
      scroll: false,
    });
  }, [searchParams, openIndicator, router]);

  if (!canRead(currentUser)) {
    return (
      <div className="rounded-xl border border-white/10 bg-card p-8 text-center">
        <p className="text-[15px] font-medium text-[#D6D8D8]">Read access required</p>
        <p className="mt-2 text-[14px] text-[#D6D8D8]/70">
          Your account does not have permission to view indicators. Contact your tenant admin.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-5">
      <header className="space-y-1.5 max-w-2xl">
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-[#D6D8D8]">Results</h2>
          <TooltipInfo>
            All searching happens in the query bar above. Use facets on the left to refine results.
          </TooltipInfo>
        </div>
      </header>

      <TeachingCard teachingKey={TEACHING_KEYS.indicatorsList} title="Describe what you need">
        <TeachingStep n={1}>
          Type in plain language above — e.g. &ldquo;C2 IPs we saw in our network last
          week&rdquo;. The workbench shows what it understood before results narrow.
        </TeachingStep>
        <TeachingStep n={2}>
          Use facets on the left to refine without learning query syntax. They stack on
          top of what you typed.
        </TeachingStep>
        <TeachingStep n={3}>
          Pin frequent queries under saved searches, or{" "}
          <TeachingLink href="/profile/submit-indicator">submit a new IOC</TeachingLink>.
        </TeachingStep>
      </TeachingCard>

      <div
        className={cn(
          "grid min-w-0 gap-6",
          facetsOpen
            ? "grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)]"
            : "grid-cols-1 lg:grid-cols-[auto_minmax(0,1fr)]"
        )}
      >
        {!facetsOpen && (
          <button
            type="button"
            onClick={() => setFacetsCollapsed(false)}
            className="hidden lg:flex sticky top-4 self-start h-fit flex-col items-center gap-2 rounded-xl border border-white/10 bg-card px-2.5 py-3 text-[#D6D8D8]/70 hover:border-white/20 hover:text-[#D6D8D8]"
            aria-label="Show filters"
          >
            <PanelLeft className="h-4 w-4" />
            <span className="text-[10px] uppercase tracking-widest [writing-mode:vertical-rl] rotate-180">
              Filters
            </span>
          </button>
        )}

        {facetsOpen && (
          <WorkbenchIndicatorFacets
            query={query}
            searchMode={searchMode}
            typingQ={typingQ}
            urlQ={urlQ}
            indicators={indicators}
            handlers={handlers}
            focusOnThreats={focusOnThreats}
            onFocusOnThreatsChange={setFocusOnThreats}
            suppressedNoiseCount={suppressedNoiseCount}
            onLoadSavedSearch={loadSavedSearch}
            onCollapse={() => setFacetsCollapsed(true)}
          />
        )}

        <section className="space-y-5 min-w-0">
          {!facetsOpen && (
            <button
              type="button"
              onClick={() => setFacetsCollapsed(false)}
              className="lg:hidden inline-flex items-center gap-2 rounded-lg border border-white/10 bg-card px-3 py-2 text-[13px] text-[#D6D8D8]/80 hover:border-white/20"
            >
              <PanelLeft className="h-4 w-4" />
              Show filters
            </button>
          )}
          <WorkbenchIndicatorResultsPanel
            searchMode={searchMode}
            urlQ={typingQ || urlQ}
            query={query}
            interpretation={effectiveInterpretation}
            rows={displayRows}
            totalCount={indicators.length}
            suppressedNoiseCount={suppressedNoiseCount}
            focusOnThreats={focusOnThreats}
            onFocusOnThreatsChange={setFocusOnThreats}
            submitAllowed={submitAllowed}
            evidence={evidence}
            sourcesById={sourcesById}
            threatGroups={threatGroups}
            tenantAssets={tenantAssets}
            handlers={handlers}
            onOpenIndicator={openIndicator}
            onDismissInterpretation={() => setInterpretation(null)}
            onClearInterpretation={() => {
              setInterpretation(null);
              handlers.clearAll();
            }}
            commitQuery={commitQuery}
          />
        </section>
      </div>
    </div>
  );
}
