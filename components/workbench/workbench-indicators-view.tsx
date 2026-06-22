"use client";

// Workbench › Indicators — inventory browse and structured search on one surface.
// Facets stay on the left; the main panel shows the full inventory or search results.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore, useSourcesMap } from "@/lib/store";
import { canRead, canSubmit } from "@/lib/rbac";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import {
  SCORE_FLOOR_CRITICAL,
  SCORE_FLOOR_HIGH,
  SCORE_FLOOR_MEDIUM,
} from "@/lib/scoring";
import {
  INDICATOR_LIST_COLUMNS,
  type IndicatorListColumnId,
} from "@/lib/indicator-list-columns";
import { WorkbenchColumnPicker } from "@/components/workbench/workbench-column-picker";
import { IndicatorListTable } from "@/components/workbench/indicator-list-table";
import { usePersistedWorkbenchColumns } from "@/components/workbench/use-persisted-workbench-columns";
import { useWorkbenchListPage } from "@/components/workbench/use-workbench-list-page";
import {
  WorkbenchListPagination,
  WorkbenchScrollTable,
} from "@/components/workbench/workbench-list-table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ExportMenu } from "@/components/export/export-menu";
import { indicatorColumns } from "@/lib/export";
import {
  EMPTY_QUERY,
  executeQuery,
  interpret,
  isEmptyStructuredQuery,
  looksStructured,
  isTextOnlyQuery,
  renderQuery,
  type InterpretationResult,
  type StructuredQuery,
} from "@/lib/search-query";
import { toStructuredQuery } from "@/lib/saved-searches";
import { SavedSearchesPanel } from "@/components/search/saved-searches-panel";
import { TEACHING_KEYS } from "@/lib/teaching-state";
import { TeachingCard, TeachingLink, TeachingStep } from "@/components/teaching/teaching-card";
import { EmptyState } from "@/components/onboarding/empty-state";
import type { ActivityClass, IndicatorState, IndicatorType, SourceCategory, ThreatGroup } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  ChevronDown,
  Inbox,
  PanelLeft,
  PanelLeftClose,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { useWorkbenchQuery } from "@/components/workbench/workbench-query-context";
import {
  describeStructuredQuery,
  activityFilterLabel,
  scoreFilterLabel,
  scoreMaxFilterLabel,
  sourceFilterLabel,
  stateFilterLabel,
  typeFilterLabel,
  windowFilterLabel,
} from "@/lib/search-narrative";
import { useSearchInterpretation } from "@/lib/use-search-interpretation";

const INDICATORS_PATH = "/workbench/indicators";
const FACETS_COLLAPSE_KEY = "tg:workbench:facets-collapsed";

export function WorkbenchIndicatorsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQ = searchParams.get("q") ?? "";
  const savedId = searchParams.get("saved");

  const { draft, clearDraft: clearQueryDraft, applyQuery } = useWorkbenchQuery();
  const typingQ = draft.trim();
  const { result: hybridInterpretation } = useSearchInterpretation(typingQ);

  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const savedSearches = useStore((s) => s.savedSearches);
  const sources = useSourcesMap();
  const sourcesById = useSourcesMap();
  const threatGroups = useStore((s) => s.threatGroups);
  const currentUser = useStore((s) => s.currentUser());
  const { openIndicator } = useEntityOverlay();
  const submitAllowed = canSubmit(currentUser);

  const [query, setQuery] = useState<StructuredQuery>(EMPTY_QUERY);
  const [interpretation, setInterpretation] = useState<InterpretationResult | null>(null);

  const [state, setState] = useState<"all" | "published" | "provisional" | "deprecated">("all");
  const [facetsCollapsed, setFacetsCollapsed] = useState(false);
  const [facetsLoaded, setFacetsLoaded] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(FACETS_COLLAPSE_KEY);
    if (saved === "1") setFacetsCollapsed(true);
    setFacetsLoaded(true);
  }, []);

  useEffect(() => {
    if (!facetsLoaded || typeof window === "undefined") return;
    window.localStorage.setItem(FACETS_COLLAPSE_KEY, facetsCollapsed ? "1" : "0");
  }, [facetsCollapsed, facetsLoaded]);

  const facetsOpen = !facetsCollapsed;

  function syncQueryToUrl(q: StructuredQuery) {
    const rendered = renderQuery(q);
    if (!rendered) {
      if (urlQ || savedId) router.replace(INDICATORS_PATH);
      return;
    }
    if (rendered === urlQ) return;
    router.replace(`${INDICATORS_PATH}?q=${encodeURIComponent(rendered)}`);
  }

  function commitQuery(updater: StructuredQuery | ((q: StructuredQuery) => StructuredQuery)) {
    setQuery((q) => {
      const base = typingQ ? hybridInterpretation.query : q;
      const next = typeof updater === "function" ? updater({ ...base }) : updater;
      return next;
    });
    setInterpretation(null);
  }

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
  }, [savedId, urlQ, savedSearches]);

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

  function loadSavedSearch(id: string) {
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
  }

  function toggleType(t: IndicatorType) {
    commitQuery((q) => ({
      ...q,
      types: q.types.includes(t) ? q.types.filter((x) => x !== t) : [...q.types, t],
    }));
  }
  function toggleActivity(a: ActivityClass) {
    commitQuery((q) => ({
      ...q,
      activities: q.activities.includes(a)
        ? q.activities.filter((x) => x !== a)
        : [...q.activities, a],
    }));
  }
  function toggleSourceCat(c: SourceCategory) {
    commitQuery((q) => ({
      ...q,
      sourceCategories: q.sourceCategories.includes(c)
        ? q.sourceCategories.filter((x) => x !== c)
        : [...q.sourceCategories, c],
    }));
  }
  function setInternalOnly(v: boolean) {
    commitQuery((q) => ({ ...q, internalOnly: v || undefined }));
  }
  function setScoreMin(v?: number) {
    commitQuery((q) => ({ ...q, scoreMin: v }));
  }
  function clearScores() {
    commitQuery((q) => ({ ...q, scoreMin: undefined, scoreMax: undefined }));
  }
  function setMassScanner(v?: boolean) {
    commitQuery((q) => ({ ...q, massScanner: v }));
  }
  function setObservedWithinDays(v?: number) {
    commitQuery((q) => ({ ...q, observedWithinDays: v }));
  }
  function toggleState(st: IndicatorState) {
    commitQuery((q) => ({
      ...q,
      states: q.states.includes(st) ? q.states.filter((x) => x !== st) : [...q.states, st],
    }));
  }
  function clearAll() {
    setQuery(EMPTY_QUERY);
    setInterpretation(null);
    clearQueryDraft();
  }

  const liveInterpretation = useMemo(() => {
    if (!typingQ) return null;
    return looksStructured(typingQ) ? null : hybridInterpretation;
  }, [typingQ, hybridInterpretation]);

  const effectiveQuery = query;

  const effectiveInterpretation = useMemo(() => {
    if (typingQ) {
      if (!liveInterpretation) return null;
      if (liveInterpretation.confidence === "low") return liveInterpretation;
      if (isTextOnlyQuery(effectiveQuery)) return null;
      return liveInterpretation;
    }
    return interpretation;
  }, [typingQ, liveInterpretation, effectiveQuery, interpretation]);

  const searchMode = Boolean(typingQ) || !isEmptyStructuredQuery(query) || Boolean(urlQ) || Boolean(savedId);

  const baseRows = useMemo(() => {
    if (searchMode && !isEmptyStructuredQuery(effectiveQuery)) {
      return executeQuery(effectiveQuery, indicators, evidence, sources);
    }
    if (searchMode && isEmptyStructuredQuery(effectiveQuery)) return [];
    return indicators;
  }, [searchMode, effectiveQuery, indicators, evidence, sources]);

  const displayRows = useMemo(
    () => baseRows.filter((i) => state === "all" || i.state === state),
    [baseRows, state]
  );

  const exportColumns = useMemo(
    () => indicatorColumns(evidence, sourcesById, threatGroups),
    [evidence, sourcesById, threatGroups]
  );

  const counts = useMemo(() => {
    const all = indicators;
    return {
      types: TYPES.reduce(
        (acc, t) => {
          acc[t] = all.filter((i) => i.type === t).length;
          return acc;
        },
        {} as Record<IndicatorType, number>
      ),
      activities: ACTIVITIES.reduce(
        (acc, a) => {
          acc[a] = all.filter((i) => i.activityClass === a).length;
          return acc;
        },
        {} as Record<ActivityClass, number>
      ),
    };
  }, [indicators]);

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
            All searching happens in the query bar above. Use facets on the left to refine, or
            narrow by publication state below.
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
          facetsOpen ? "grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)]" : "grid-cols-1 lg:grid-cols-[auto_minmax(0,1fr)]"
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
        <aside className="flex min-w-0 flex-col lg:sticky lg:top-4 lg:self-start lg:max-h-[calc(100vh-6rem)]">
          <div className="flex shrink-0 items-center justify-between gap-2 pb-3">
            <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Facets</div>
            <div className="flex items-center gap-2">
              {searchMode && (
                <button
                  onClick={clearAll}
                  className="text-[12px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
                >
                  Clear all
                </button>
              )}
              <button
                type="button"
                onClick={() => setFacetsCollapsed(true)}
                className="rounded-md p-1 text-[#D6D8D8]/65 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
                aria-label="Collapse filters"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          <Facet label="Type">
            {TYPES.map((t) => (
              <FacetCheckbox
                key={t}
                label={t.replace(/_/g, " ")}
                count={counts.types[t]}
                checked={effectiveQuery.types.includes(t)}
                onChange={() => toggleType(t)}
              />
            ))}
          </Facet>

          <Facet label="Activity">
            {ACTIVITIES.map((a) => (
              <FacetCheckbox
                key={a}
                label={a.replace(/_/g, " ")}
                count={counts.activities[a]}
                checked={effectiveQuery.activities.includes(a)}
                onChange={() => toggleActivity(a)}
              />
            ))}
          </Facet>

          <Facet label="Source category">
            {(["internal", "feed", "partner", "open_source"] as SourceCategory[]).map((c) => (
              <FacetCheckbox
                key={c}
                label={c.replace(/_/g, " ")}
                checked={effectiveQuery.sourceCategories.includes(c)}
                onChange={() => toggleSourceCat(c)}
              />
            ))}
          </Facet>

          <Facet label="Visibility">
            <FacetCheckbox
              label="Internally observed only"
              checked={!!effectiveQuery.internalOnly}
              onChange={() => setInternalOnly(!effectiveQuery.internalOnly)}
            />
            <FacetCheckbox
              label="Exclude mass scanners"
              checked={effectiveQuery.massScanner === false}
              onChange={() => setMassScanner(effectiveQuery.massScanner === false ? undefined : false)}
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
                  onClick={() => setScoreMin(v)}
                  className={
                    "rounded-full border px-2 py-0.5 text-[12px] " +
                    (effectiveQuery.scoreMin === v
                      ? "border-[#D6D8D8]/60 bg-white/[0.06] text-[#D6D8D8]"
                      : "border-white/10 text-[#D6D8D8]/70 hover:border-white/20")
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
                  onClick={() => setObservedWithinDays(v)}
                  className={
                    "rounded-full border px-2 py-0.5 text-[12px] " +
                    (effectiveQuery.observedWithinDays === v
                      ? "border-[#D6D8D8]/60 bg-white/[0.06] text-[#D6D8D8]"
                      : "border-white/10 text-[#D6D8D8]/70 hover:border-white/20")
                  }
                >
                  {l}
                </button>
              ))}
            </div>
          </Facet>

          <SavedSearchesPanel query={effectiveQuery} naturalLanguage={typingQ || urlQ} onLoad={loadSavedSearch} />
          </div>
        </aside>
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
          <IndicatorResultsPanel
            searchMode={searchMode}
            urlQ={typingQ || urlQ}
            query={effectiveQuery}
            interpretation={effectiveInterpretation}
            rows={displayRows}
            totalCount={indicators.length}
            state={state}
            exportColumns={exportColumns}
            submitAllowed={submitAllowed}
            evidence={evidence}
            sourcesById={sourcesById}
            threatGroups={threatGroups}
            onStateChange={setState}
            onOpenIndicator={openIndicator}
            onDismissInterpretation={() => setInterpretation(null)}
            onClearInterpretation={() => {
              setInterpretation(null);
              clearAll();
            }}
            onClearText={() => commitQuery((q) => ({ ...q, text: undefined }))}
            onToggleType={toggleType}
            onToggleActivity={toggleActivity}
            onToggleSource={toggleSourceCat}
            onClearInternal={() => setInternalOnly(false)}
            onClearMass={() => setMassScanner(undefined)}
            onClearScore={clearScores}
            onToggleState={toggleState}
            onClearWindow={() => setObservedWithinDays(undefined)}
          />
        </section>
      </div>
    </div>
  );
}

function IndicatorResultsPanel({
  searchMode,
  urlQ,
  query,
  interpretation,
  rows,
  totalCount,
  state,
  exportColumns,
  submitAllowed,
  evidence,
  sourcesById,
  threatGroups,
  onStateChange,
  onOpenIndicator,
  onDismissInterpretation,
  onClearInterpretation,
  onClearText,
  onToggleType,
  onToggleActivity,
  onToggleSource,
  onClearInternal,
  onClearMass,
  onClearScore,
  onToggleState,
  onClearWindow,
}: {
  searchMode: boolean;
  urlQ: string;
  query: StructuredQuery;
  interpretation: InterpretationResult | null;
  rows: ReturnType<typeof useStore.getState>["indicators"];
  totalCount: number;
  state: "all" | "published" | "provisional" | "deprecated";
  exportColumns: ReturnType<typeof indicatorColumns>;
  submitAllowed: boolean;
  evidence: ReturnType<typeof useStore.getState>["evidence"];
  sourcesById: ReturnType<typeof useSourcesMap>;
  threatGroups: ThreatGroup[];
  onStateChange: (v: "all" | "published" | "provisional" | "deprecated") => void;
  onOpenIndicator: (id: string) => void;
  onDismissInterpretation: () => void;
  onClearInterpretation: () => void;
  onClearText: () => void;
  onToggleType: (t: IndicatorType) => void;
  onToggleActivity: (a: ActivityClass) => void;
  onToggleSource: (c: SourceCategory) => void;
  onClearInternal: () => void;
  onClearMass: () => void;
  onClearScore: () => void;
  onToggleState: (st: IndicatorState) => void;
  onClearWindow: () => void;
}) {
  const structured = looksStructured(urlQ);
  const queryFailed = searchMode && isEmptyStructuredQuery(query) && Boolean(urlQ);
  const [visibleColumns, setVisibleColumns] = usePersistedWorkbenchColumns(INDICATOR_LIST_COLUMNS);
  const { pageRows, safePage, totalPages, pageStart, pageEnd, setPage } = useWorkbenchListPage(
    rows,
    `${state}:${urlQ}:${rows.length}`
  );

  const threatGroupsById = useMemo(
    () => new Map(threatGroups.map((g) => [g.id, g])),
    [threatGroups]
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[15px] text-[#D6D8D8]/70">
          <span className="font-mono tabular-nums text-[#D6D8D8]">{rows.length}</span>
          {searchMode ? (
            <> result{rows.length === 1 ? "" : "s"}</>
          ) : (
            <>
              {" "}
              of <span className="font-mono tabular-nums text-[#D6D8D8]">{totalCount}</span>{" "}
              indicators
            </>
          )}
          {searchMode && urlQ && !structured && (
            <span className="ml-2 text-[13px] text-[#D6D8D8]/65">
              from &ldquo;{urlQ}&rdquo;
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={state} onValueChange={(v) => onStateChange(v as typeof state)}>
            <SelectTrigger className="h-9 w-36 text-[13px]">
              <SelectValue placeholder="State" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All states</SelectItem>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="provisional">Provisional</SelectItem>
              <SelectItem value="deprecated">Deprecated</SelectItem>
            </SelectContent>
          </Select>
          <ExportMenu
            rows={rows}
            columns={exportColumns}
            filenameStem={searchMode ? resultStem(urlQ) : "indicators"}
            sheetName={searchMode ? "Search results" : "Indicators"}
            auditResourceKind="indicator"
          />
          <WorkbenchColumnPicker
            store={INDICATOR_LIST_COLUMNS}
            visibleColumns={visibleColumns}
            onChange={setVisibleColumns}
          />
          {submitAllowed && (
            <Link
              href="/profile/submit-indicator"
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-transparent px-3 py-1.5 text-[13px] text-[#D6D8D8]/85 hover:border-white/25 hover:text-[#D6D8D8]"
            >
              <Plus className="h-3 w-3" />
              Submit indicator
            </Link>
          )}
        </div>
      </div>

      {interpretation && (
        <InterpretationCallout
          result={interpretation}
          onAccept={onDismissInterpretation}
          onClear={onClearInterpretation}
        />
      )}

      {searchMode && !isEmptyStructuredQuery(query) && (
        <div className="flex flex-wrap gap-1.5">
          {renderActivePills(query, {
            clearText: onClearText,
            clearType: onToggleType,
            clearActivity: onToggleActivity,
            clearSource: onToggleSource,
            clearInternal: onClearInternal,
            clearMass: onClearMass,
            clearScore: onClearScore,
            toggleState: onToggleState,
            clearWindow: onClearWindow,
          })}
        </div>
      )}

      {queryFailed ? (
        <div className="rounded-xl border border-dashed border-white/15 p-8 text-center">
          <Sparkles className="mx-auto h-5 w-5 text-[#D6D8D8]/65" />
          <p className="mt-3 text-[14px] text-[#D6D8D8]/70">
            Couldn&apos;t build a query from that input. Try different phrasing in the search bar
            above, or use facets on the left.
          </p>
        </div>
      ) : totalCount === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Inventory is empty"
          description="Indicators appear after you connect a threat intel feed and run a sync, or when analysts submit IOCs."
          action={{ label: "Connect a feed", href: "/profile/integrations/setup" }}
        />
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 p-8 text-center">
          <p className="text-[14px] text-[#D6D8D8]/70">
            No indicators match. Adjust the query bar, loosen facets, or change the state filter.
          </p>
        </div>
      ) : (
        <WorkbenchScrollTable
          footer={
            <WorkbenchListPagination
              total={rows.length}
              pageStart={pageStart}
              pageEnd={pageEnd}
              safePage={safePage}
              totalPages={totalPages}
              onPageChange={setPage}
            />
          }
        >
          <IndicatorListTable
            rows={pageRows}
            visibleColumns={visibleColumns}
            evidence={evidence}
            sourcesById={sourcesById}
            threatGroupsById={threatGroupsById}
            onOpenIndicator={onOpenIndicator}
          />
        </WorkbenchScrollTable>
      )}
    </>
  );
}

const TYPES: IndicatorType[] = ["ip", "domain", "url", "hash_sha256", "hash_md5", "email"];
const ACTIVITIES: ActivityClass[] = [
  "c2",
  "scanning",
  "phishing_infrastructure",
  "credential_harvesting",
  "malware_distribution",
  "exploit_kit",
  "lateral_movement",
  "exfiltration",
];

function Facet({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="rounded-md border border-white/10 bg-card">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2 text-left"
      >
        <span className="text-[13px] font-medium text-[#D6D8D8]/80">{label}</span>
        <ChevronDown
          className={
            "h-3 w-3 text-[#D6D8D8]/70 transition-transform " + (open ? "rotate-180" : "")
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
    <label className="flex items-center justify-between gap-2 text-[14px] text-[#D6D8D8]/75 cursor-pointer hover:text-[#D6D8D8]">
      <span className="inline-flex items-center gap-2 capitalize">
        <input
          type="checkbox"
          checked={checked}
          onChange={onChange}
          className="rounded border-white/15 bg-transparent"
        />
        {label}
      </span>
      {count !== undefined && (
        <span className="font-mono tabular-nums text-[12px] text-[#D6D8D8]/65">{count}</span>
      )}
    </label>
  );
}

function InterpretationCallout({
  result,
  onAccept,
  onClear,
}: {
  result: InterpretationResult;
  onAccept: () => void;
  onClear: () => void;
}) {
  const chips = describeStructuredQuery(result.query);

  if (result.confidence === "low") {
    return (
      <div className="mt-2 rounded-md border border-amber-400/30 bg-amber-400/[0.04] p-3 text-[14px]">
        <div className="flex items-center gap-1.5 text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5" />
          <span className="font-medium">I couldn&apos;t map that clearly</span>
        </div>
        <p className="mt-1 text-[#D6D8D8]/70">
          Try rephrasing in plain language, or use facets on the left to narrow the list.
        </p>
        <button
          onClick={onClear}
          className="mt-2 text-[13px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
        >
          Clear and start over →
        </button>
      </div>
    );
  }
  return (
    <div
      className={
        "mt-2 rounded-md border bg-white/[0.02] p-3 text-[13px] " +
        (result.confidence === "medium" ? "border-amber-400/20" : "border-white/10")
      }
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3 w-3 text-[#D6D8D8]/70" />
          <span className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">
            Here&apos;s what I heard
          </span>
          {result.confidence === "medium" && (
            <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-amber-300">
              Double-check
            </span>
          )}
        </div>
        <button
          onClick={onAccept}
          className="text-[#D6D8D8]/65 hover:text-[#D6D8D8]"
          aria-label="Dismiss"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <span
            key={chip}
            className="rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-0.5 text-[12px] text-[#D6D8D8]/85"
          >
            {chip}
          </span>
        ))}
      </div>
      {result.ambiguities.length > 0 && (
        <div className="mt-2 rounded border border-amber-400/20 bg-amber-400/[0.04] p-2">
          <div className="text-[12px] uppercase tracking-widest text-amber-300">Ambiguous</div>
          <ul className="mt-1 space-y-1">
            {result.ambiguities.map((a, idx) => (
              <li key={idx} className="text-[13px] text-[#D6D8D8]/80">
                &ldquo;{a.token}&rdquo; could mean {a.options.join(" · ")}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function renderActivePills(
  q: StructuredQuery,
  on: {
    clearText: () => void;
    clearType: (t: IndicatorType) => void;
    clearActivity: (a: ActivityClass) => void;
    clearSource: (c: SourceCategory) => void;
    clearInternal: () => void;
    clearMass: () => void;
    clearScore: () => void;
    toggleState: (st: IndicatorState) => void;
    clearWindow: () => void;
  }
): React.ReactNode[] {
  const pills: React.ReactNode[] = [];
  const Pill = ({ label, onRemove }: { label: string; onRemove: () => void }) => (
    <button
      onClick={onRemove}
      className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.03] px-2 py-0.5 text-[12px] text-[#D6D8D8] hover:border-white/30"
    >
      {label}
      <X className="h-2.5 w-2.5 text-[#D6D8D8]/70" />
    </button>
  );
  if (q.text) pills.push(<Pill key="text" label={`“${q.text}”`} onRemove={on.clearText} />);
  for (const t of q.types)
    pills.push(<Pill key={`t-${t}`} label={typeFilterLabel(t)} onRemove={() => on.clearType(t)} />);
  for (const a of q.activities)
    pills.push(
      <Pill key={`a-${a}`} label={activityFilterLabel(a)} onRemove={() => on.clearActivity(a)} />
    );
  for (const c of q.sourceCategories)
    pills.push(
      <Pill key={`s-${c}`} label={sourceFilterLabel(c)} onRemove={() => on.clearSource(c)} />
    );
  if (q.internalOnly)
    pills.push(<Pill key="i" label="In your environment" onRemove={on.clearInternal} />);
  if (q.massScanner !== undefined)
    pills.push(
      <Pill
        key="m"
        label={q.massScanner ? "Mass scanners" : "No mass scanners"}
        onRemove={on.clearMass}
      />
    );
  for (const st of q.states)
    pills.push(
      <Pill key={`st-${st}`} label={stateFilterLabel(st)} onRemove={() => on.toggleState(st)} />
    );
  if (q.scoreMin !== undefined)
    pills.push(
      <Pill key="sc" label={scoreFilterLabel(q.scoreMin)} onRemove={on.clearScore} />
    );
  if (q.scoreMax !== undefined)
    pills.push(
      <Pill key="scmax" label={scoreMaxFilterLabel(q.scoreMax)} onRemove={on.clearScore} />
    );
  if (q.observedWithinDays !== undefined)
    pills.push(
      <Pill
        key="w"
        label={windowFilterLabel(q.observedWithinDays)}
        onRemove={on.clearWindow}
      />
    );
  return pills;
}

function resultStem(urlQ: string): string {
  if (!urlQ) return "search-results";
  const slug = urlQ
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug ? `search-${slug}` : "search-results";
}
