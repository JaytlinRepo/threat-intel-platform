"use client";

import { useMemo, useState } from "react";
import {
  SCORE_FLOOR_CRITICAL,
  SCORE_FLOOR_HIGH,
  SCORE_FLOOR_MEDIUM,
} from "@/lib/scoring";
import { SavedSearchesPanel } from "@/components/search/saved-searches-panel";
import type { ActivityClass, Indicator, SavedSearch, IndicatorType } from "@/lib/types";
import type { StructuredQuery } from "@/lib/search-query";
import {
  INDICATOR_FACET_ACTIVITIES,
  INDICATOR_FACET_TYPES,
  INDICATOR_SOURCE_CATEGORIES,
  type IndicatorFacetHandlers,
} from "@/components/workbench/workbench-indicator-query-types";
import { ChevronDown, PanelLeftClose } from "lucide-react";
import { useStore } from "@/lib/store";
import { cloneQuery, toStructuredQuery } from "@/lib/saved-searches";

export function WorkbenchIndicatorFacets({
  query,
  searchMode,
  typingQ,
  urlQ,
  indicators,
  handlers,
  focusOnThreats,
  onFocusOnThreatsChange,
  suppressedNoiseCount,
  onLoadSavedSearch,
  onCollapse,
}: {
  query: StructuredQuery;
  searchMode: boolean;
  typingQ: string;
  urlQ: string;
  indicators: Indicator[];
  handlers: IndicatorFacetHandlers;
  focusOnThreats: boolean;
  onFocusOnThreatsChange: (value: boolean) => void;
  suppressedNoiseCount: number;
  onLoadSavedSearch: (id: string) => void;
  onCollapse: () => void;
}) {
  const addWatchlist = useStore((s) => s.addWatchlist);
  const currentUserId = useStore((s) => s.currentUserId);

  const counts = useMemo(() => {
    return {
      types: INDICATOR_FACET_TYPES.reduce(
        (acc, t) => {
          acc[t] = indicators.filter((i) => i.type === t).length;
          return acc;
        },
        {} as Record<IndicatorType, number>
      ),
      activities: INDICATOR_FACET_ACTIVITIES.reduce(
        (acc, a) => {
          acc[a] = indicators.filter((i) => i.activityClass === a).length;
          return acc;
        },
        {} as Record<ActivityClass, number>
      ),
    };
  }, [indicators]);

  function handleCreateWatchlist(saved: SavedSearch, matchThresholdScore: number) {
    addWatchlist({
      id: `wl_${Date.now()}`,
      name: `${saved.name} alert`,
      description: "Query watchlist — new matches surface on Live activity.",
      scope: saved.scope ?? "personal",
      values: [],
      query: cloneQuery(toStructuredQuery(saved.query)),
      naturalLanguage: saved.naturalLanguage,
      savedSearchId: saved.id,
      matchThresholdScore,
      createdBy: currentUserId,
      createdAt: new Date().toISOString(),
    });
  }

  return (
    <aside className="flex min-w-0 flex-col lg:sticky lg:top-4 lg:self-start lg:max-h-[calc(100vh-6rem)]">
      <div className="flex shrink-0 items-center justify-between gap-2 pb-1.5">
        <div className="text-[11px] uppercase tracking-[0.14em] text-foreground/50">Facets</div>
        <div className="flex items-center gap-2">
          {searchMode && (
            <button
              onClick={handlers.clearAll}
              className="text-[12px] text-foreground/70 hover:text-foreground"
            >
              Clear all
            </button>
          )}
          <button
            type="button"
            onClick={onCollapse}
            className="rounded-md p-1 text-foreground/65 hover:bg-foreground/[0.06] hover:text-foreground"
            aria-label="Collapse filters"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
        <Facet label="Type">
          {INDICATOR_FACET_TYPES.map((t) => (
            <FacetCheckbox
              key={t}
              label={t.replace(/_/g, " ")}
              count={counts.types[t]}
              checked={query.types.includes(t)}
              onChange={() => handlers.toggleType(t)}
            />
          ))}
        </Facet>

        <Facet label="Activity">
          {INDICATOR_FACET_ACTIVITIES.map((a) => (
            <FacetCheckbox
              key={a}
              label={a.replace(/_/g, " ")}
              count={counts.activities[a]}
              checked={query.activities.includes(a)}
              onChange={() => handlers.toggleActivity(a)}
            />
          ))}
        </Facet>

        <Facet label="Source category">
          {INDICATOR_SOURCE_CATEGORIES.map((c) => (
            <FacetCheckbox
              key={c}
              label={c.replace(/_/g, " ")}
              checked={query.sourceCategories.includes(c)}
              onChange={() => handlers.toggleSourceCat(c)}
            />
          ))}
        </Facet>

        <Facet label="Visibility">
          <FacetCheckbox
            label="Focus on threats (hide internet noise)"
            checked={focusOnThreats}
            onChange={() => onFocusOnThreatsChange(!focusOnThreats)}
          />
          {suppressedNoiseCount > 0 && focusOnThreats && (
            <p className="mt-1 text-[12px] text-foreground/60">
              {suppressedNoiseCount} mass scanners / benign noise hidden
            </p>
          )}
          <FacetCheckbox
            label="Internally observed only"
            checked={!!query.internalOnly}
            onChange={() => handlers.setInternalOnly(!query.internalOnly)}
          />
          <FacetCheckbox
            label="Mass scanners only"
            checked={query.massScanner === true}
            onChange={() =>
              handlers.setMassScanner(query.massScanner === true ? undefined : true)
            }
          />
        </Facet>

        <Facet label="Score floor">
          <div className="flex flex-wrap gap-1">
            {[
              { v: undefined, l: "any" },
              { v: SCORE_FLOOR_MEDIUM, l: "≥200" },
              { v: SCORE_FLOOR_HIGH, l: "≥500" },
              { v: SCORE_FLOOR_CRITICAL, l: "≥800" },
            ].map(({ v, l }) => (
              <button
                key={l}
                onClick={() => handlers.setScoreMin(v)}
                className={
                  "rounded-full border px-2 py-0.5 text-[12px] " +
                  (query.scoreMin === v
                    ? "border-foreground/60 bg-foreground/[0.06] dark:bg-black/40 text-foreground"
                    : "border-foreground/10 text-foreground/70 hover:border-foreground/20")
                }
              >
                {l}
              </button>
            ))}
          </div>
        </Facet>

        <Facet label="Observed within">
          <div className="flex flex-wrap gap-1">
            {[
              { v: undefined, l: "any" },
              { v: 1, l: "24h" },
              { v: 7, l: "7d" },
              { v: 30, l: "30d" },
            ].map(({ v, l }) => (
              <button
                key={l}
                onClick={() => handlers.setObservedWithinDays(v)}
                className={
                  "rounded-full border px-2 py-0.5 text-[12px] " +
                  (query.observedWithinDays === v
                    ? "border-foreground/60 bg-foreground/[0.06] dark:bg-black/40 text-foreground"
                    : "border-foreground/10 text-foreground/70 hover:border-foreground/20")
                }
              >
                {l}
              </button>
            ))}
          </div>
        </Facet>

        <SavedSearchesPanel
          query={query}
          naturalLanguage={typingQ || urlQ}
          onLoad={onLoadSavedSearch}
          onCreateWatchlist={handleCreateWatchlist}
        />
      </div>
    </aside>
  );
}

function Facet({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="rounded-md border border-foreground/10 bg-card">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2 text-left"
      >
        <span className="text-[13px] font-medium text-foreground/80">{label}</span>
        <ChevronDown
          className={
            "h-3 w-3 text-foreground/70 transition-transform " + (open ? "rotate-180" : "")
          }
        />
      </button>
      {open && <div className="px-3 pb-3 space-y-1">{children}</div>}
    </div>
  );
}

function FacetCheckbox({
  label,
  count,
  checked,
  onChange,
}: {
  label: string;
  count?: number;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 text-[14px] text-foreground/75 cursor-pointer hover:text-foreground">
      <span className="inline-flex items-center gap-2 capitalize">
        <input
          type="checkbox"
          checked={checked}
          onChange={onChange}
          className="rounded border-foreground/15 bg-transparent"
        />
        {label}
      </span>
      {count !== undefined && (
        <span className="font-mono tabular-nums text-[12px] text-foreground/65">{count}</span>
      )}
    </label>
  );
}
