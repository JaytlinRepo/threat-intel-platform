"use client";

// Workbench › Indicators — inventory browse and structured search on one surface.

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

const FACETS_COLLAPSE_KEY = "tg:workbench:facets-collapsed";

export function WorkbenchIndicatorsView() {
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

  if (!canRead(currentUser)) {
    return (
      <div className="rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent p-8 text-center">
        <p className="text-[15px] font-medium text-foreground">Read access required</p>
        <p className="mt-2 text-[14px] text-foreground/70">
          Your account does not have permission to view indicators. Contact your tenant admin.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-3">
      <TeachingCard teachingKey={TEACHING_KEYS.indicatorsList} title="Search in plain language">
        <TeachingStep n={1}>
          Type above — e.g. &ldquo;C2 IPs in our network last week&rdquo;. Facets on the left refine
          without syntax.
        </TeachingStep>
        <TeachingStep n={2}>
          Pin frequent queries as saved searches (personal or team), create watchlist alerts from the
          bell icon, or{" "}
          <TeachingLink href="/profile/submit-indicator">submit a new IOC</TeachingLink>.
        </TeachingStep>
      </TeachingCard>

      <div
        className={cn(
          "grid min-w-0 gap-3",
          facetsOpen
            ? "grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)]"
            : "grid-cols-1 lg:grid-cols-[auto_minmax(0,1fr)]"
        )}
      >
        {!facetsOpen && (
          <button
            type="button"
            onClick={() => setFacetsCollapsed(false)}
            className="hidden lg:flex sticky top-4 self-start h-fit flex-col items-center gap-2 rounded-lg border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent px-2 py-2.5 text-foreground/70 hover:border-foreground/20 hover:text-foreground"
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

        <section className="min-w-0 space-y-3">
          {!facetsOpen && (
            <button
              type="button"
              onClick={() => setFacetsCollapsed(false)}
              className="lg:hidden inline-flex items-center gap-2 rounded-lg border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent px-3 py-1.5 text-[13px] text-foreground/80 hover:border-foreground/20"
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
