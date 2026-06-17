"use client";

// Search (§12) — three bidirectional layers over a single structured query.
//
//   Layer 1 — Smart bar (natural-language input)
//     "indicators from last week tagged tor and high confidence" → structured query
//   Layer 2 — Faceted filter panel (point-and-click)
//     toggles a facet → structured query updates → smart bar shows the new shape
//   Layer 3 — Structured query view (the doc's field:value syntax)
//     editable in place; the truth of what just ran
//
// All three render from one StructuredQuery object. The "LLM" translation is a
// deterministic parser in lib/search-query.ts — prod would call out to gpt-4o-
// mini per §12.5. Interpretation fails clearly when input doesn't bind (§12.4).

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore, useSourcesMap } from "@/lib/store";
import {
  SCORE_FLOOR_CRITICAL,
  SCORE_FLOOR_HIGH,
  SCORE_FLOOR_MEDIUM,
} from "@/lib/scoring";
import { computeVerdict, verdictChipProps } from "@/lib/scoring";
import { ScoreChip } from "@/components/design-system";
import { Badge } from "@/components/ui/badge";
import { ExportMenu } from "@/components/export/export-menu";
import { indicatorColumns } from "@/lib/export";
import {
  EMPTY_QUERY,
  executeQuery,
  interpret,
  renderQuery,
  type InterpretationResult,
  type StructuredQuery,
} from "@/lib/search-query";
import { toStructuredQuery } from "@/lib/saved-searches";
import { SavedSearchChips, SavedSearchesPanel } from "@/components/search/saved-searches-panel";
import { TEACHING_KEYS } from "@/lib/teaching-state";
import { TeachingCard, TeachingLink, TeachingStep } from "@/components/teaching/teaching-card";
import type { ActivityClass, IndicatorType, SourceCategory } from "@/lib/types";
import { AlertTriangle, ChevronDown, Pencil, Save, Sparkles, SlidersHorizontal, X } from "lucide-react";
import { TooltipInfo } from "@/components/ui/tooltip-info";

export default function WorkbenchSearchTab() {
  const router = useRouter();
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const savedSearches = useStore((s) => s.savedSearches);
  const sources = useSourcesMap();
  const searchParams = useSearchParams();
  const urlQ = searchParams.get("q") ?? "";
  const savedId = searchParams.get("saved");

  const [query, setQuery] = useState<StructuredQuery>(EMPTY_QUERY);
  const [interpretation, setInterpretation] = useState<InterpretationResult | null>(null);
  const [structuredEditing, setStructuredEditing] = useState(false);
  const [structuredDraft, setStructuredDraft] = useState("");

  // The smart-search bar lives in the workbench layout. When it submits, it
  // navigates here with ?q=…; we interpret on URL change so the query state
  // stays in sync with the bar.
  useEffect(() => {
    if (!urlQ) {
      setQuery(EMPTY_QUERY);
      setInterpretation(null);
      return;
    }
    const r = interpret(urlQ);
    setQuery(r.query);
    setInterpretation(r);
  }, [urlQ]);

  // Facet-built or structured-only saved searches load via ?saved=…
  useEffect(() => {
    if (!savedId || urlQ) return;
    const saved = savedSearches.find((s) => s.id === savedId);
    if (!saved) return;
    setQuery(toStructuredQuery(saved.query));
    setInterpretation(null);
  }, [savedId, urlQ, savedSearches]);

  function loadSavedSearch(id: string) {
    const saved = savedSearches.find((s) => s.id === id);
    if (!saved) return;
    if (saved.naturalLanguage?.trim()) {
      router.push(`/workbench/search?q=${encodeURIComponent(saved.naturalLanguage.trim())}`);
      return;
    }
    setQuery(toStructuredQuery(saved.query));
    setInterpretation(null);
    router.push(`/workbench/search?saved=${id}`);
  }

  // Facet click → mutate query directly (Layer 2 → struct)
  function toggleType(t: IndicatorType) {
    setQuery((q) => ({
      ...q,
      types: q.types.includes(t) ? q.types.filter((x) => x !== t) : [...q.types, t],
    }));
    setInterpretation(null);
  }
  function toggleActivity(a: ActivityClass) {
    setQuery((q) => ({
      ...q,
      activities: q.activities.includes(a)
        ? q.activities.filter((x) => x !== a)
        : [...q.activities, a],
    }));
    setInterpretation(null);
  }
  function toggleSourceCat(c: SourceCategory) {
    setQuery((q) => ({
      ...q,
      sourceCategories: q.sourceCategories.includes(c)
        ? q.sourceCategories.filter((x) => x !== c)
        : [...q.sourceCategories, c],
    }));
    setInterpretation(null);
  }
  function setInternalOnly(v: boolean) {
    setQuery((q) => ({ ...q, internalOnly: v || undefined }));
    setInterpretation(null);
  }
  function setScoreMin(v?: number) {
    setQuery((q) => ({ ...q, scoreMin: v }));
    setInterpretation(null);
  }
  function setMassScanner(v?: boolean) {
    setQuery((q) => ({ ...q, massScanner: v }));
    setInterpretation(null);
  }
  function setObservedWithinDays(v?: number) {
    setQuery((q) => ({ ...q, observedWithinDays: v }));
    setInterpretation(null);
  }
  function clearAll() {
    setQuery(EMPTY_QUERY);
    setInterpretation(null);
  }

  // Execute query
  const results = useMemo(() => {
    if (isEmptyQuery(query)) return [];
    return executeQuery(query, indicators, evidence, sources);
  }, [query, indicators, evidence, sources]);

  // Per-facet counts — run the query without each facet's contribution and count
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

  const structuredDisplay = renderQuery(query);

  // Sync editable structured draft when query changes externally
  useEffect(() => {
    if (!structuredEditing) setStructuredDraft(structuredDisplay);
  }, [structuredDisplay, structuredEditing]);

  return (
    <div className="space-y-5">
      <header className="space-y-1.5 max-w-2xl">
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-[#D6D8D8]">Find indicators by anything</h2>
          <TooltipInfo>
            Three ways to ask the same question: a natural-language search bar, point-and-click
            facets, and an editable structured query — they stay in sync. Type{" "}
            <span className="italic">
              &ldquo;high-confidence IPs we&apos;ve seen internally this week&rdquo;
            </span>{" "}
            in the bar above, watch it become a structured query, then refine with facets.
          </TooltipInfo>
        </div>
        <p className="text-[13px] text-[#D6D8D8]/70">
          Natural language, facets, structured query.
        </p>
      </header>

    <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6">
      {/* Layer 2 — facets */}
      <aside className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Facets</div>
          {!isEmptyQuery(query) && (
            <button
              onClick={clearAll}
              className="text-[12px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
            >
              Clear all
            </button>
          )}
        </div>

        <Facet label="Type">
          {TYPES.map((t) => (
            <FacetCheckbox
              key={t}
              label={t.replace(/_/g, " ")}
              count={counts.types[t]}
              checked={query.types.includes(t)}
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
              checked={query.activities.includes(a)}
              onChange={() => toggleActivity(a)}
            />
          ))}
        </Facet>

        <Facet label="Source category">
          {(["internal", "feed", "partner", "open_source"] as SourceCategory[]).map((c) => (
            <FacetCheckbox
              key={c}
              label={c.replace(/_/g, " ")}
              checked={query.sourceCategories.includes(c)}
              onChange={() => toggleSourceCat(c)}
            />
          ))}
        </Facet>

        <Facet label="Visibility">
          <FacetCheckbox
            label="Internally observed only"
            checked={!!query.internalOnly}
            onChange={() => setInternalOnly(!query.internalOnly)}
          />
          <FacetCheckbox
            label="Exclude mass scanners"
            checked={query.massScanner === false}
            onChange={() => setMassScanner(query.massScanner === false ? undefined : false)}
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
                  (query.scoreMin === v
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
                  (query.observedWithinDays === v
                    ? "border-[#D6D8D8]/60 bg-white/[0.06] text-[#D6D8D8]"
                    : "border-white/10 text-[#D6D8D8]/70 hover:border-white/20")
                }
              >
                {l}
              </button>
            ))}
          </div>
        </Facet>

        <SavedSearchesPanel query={query} naturalLanguage={urlQ} onLoad={loadSavedSearch} />
      </aside>

      {/* Layers 1 + 3 + results */}
      <section className="space-y-5 min-w-0">
        {/* Header — what's loaded (Layer 1 input lives in the layout's bar) */}
        <div className="flex flex-wrap items-center gap-2">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#D6D8D8]/70" />
          <span className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
            Search
          </span>
          {urlQ ? (
            <>
              <span className="text-[#D6D8D8]/55">·</span>
              <span className="text-[14px] text-[#D6D8D8]/80">
                Interpreted from <span className="font-mono text-[#D6D8D8]">"{urlQ}"</span>
              </span>
            </>
          ) : (
            <span className="text-[14px] text-[#D6D8D8]/70">
              Type in the search bar above, or pick facets to build a query
            </span>
          )}
        </div>

        {/* Interpretation feedback — what the bar's parser bound */}
        {interpretation && (
          <InterpretationCallout
            result={interpretation}
            onAccept={() => setInterpretation(null)}
            onClear={() => {
              setInterpretation(null);
              clearAll();
            }}
          />
        )}

        {/* Layer 3 — structured query view */}
        <div className="rounded-xl border border-white/10 bg-card">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
                Structured query
              </span>
              {!structuredEditing && (
                <button
                  onClick={() => setStructuredEditing(true)}
                  className="text-[#D6D8D8]/65 hover:text-[#D6D8D8]"
                  aria-label="Edit query"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              )}
            </div>
            <span className="font-mono tabular-nums text-[12px] text-[#D6D8D8]/70">
              {results.length} result{results.length === 1 ? "" : "s"}
            </span>
          </div>
          {structuredEditing ? (
            <div className="p-3 space-y-2">
              <textarea
                value={structuredDraft}
                onChange={(e) => setStructuredDraft(e.target.value)}
                rows={2}
                className="block w-full rounded-md border border-white/10 bg-black/30 px-2.5 py-2 font-mono text-[14px] text-[#D6D8D8] focus:border-white/30 focus:outline-none"
              />
              <p className="text-[12px] text-[#D6D8D8]/70">
                Edit directly using <code className="font-mono">field:value</code> pairs. Same
                syntax the API accepts. Press Apply to re-execute.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => {
                    setStructuredDraft(structuredDisplay);
                    setStructuredEditing(false);
                  }}
                  className="text-[13px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    // Re-interpret the structured draft (it's still NL-parseable
                    // since field:value tokens are recognized by interpret()).
                    const r = interpret(structuredDraft.replace(/AND/gi, " "));
                    setQuery(r.query);
                    setInterpretation(null);
                    setStructuredEditing(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D6D8D8]/30 bg-white/[0.03] px-3 py-1 text-[13px] text-[#D6D8D8] hover:border-[#D6D8D8]/60"
                >
                  <Save className="h-3 w-3" />
                  Apply
                </button>
              </div>
            </div>
          ) : structuredDisplay ? (
            <code className="block px-4 py-3 font-mono text-[14px] leading-relaxed text-[#D6D8D8] break-all">
              {structuredDisplay}
            </code>
          ) : (
            <div className="px-4 py-3 text-[14px] text-[#D6D8D8]/70">
              Empty query — type above or pick a facet.
            </div>
          )}
        </div>

        {/* Active filter pills */}
        {!isEmptyQuery(query) && (
          <div className="flex flex-wrap gap-1.5">
            {renderActivePills(query, {
              clearText: () => setQuery((q) => ({ ...q, text: undefined })),
              clearType: (t) => toggleType(t),
              clearActivity: (a) => toggleActivity(a),
              clearSource: (c) => toggleSourceCat(c),
              clearInternal: () => setInternalOnly(false),
              clearMass: () => setMassScanner(undefined),
              clearScore: () => setScoreMin(undefined),
              clearWindow: () => setObservedWithinDays(undefined),
            })}
          </div>
        )}

        {/* Results */}
        {isEmptyQuery(query) ? (
          <EmptySearchHint />
        ) : results.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 p-8 text-center">
            <p className="text-[14px] text-[#D6D8D8]/70">
              No indicators match. Loosen a facet, or try a different phrasing.
            </p>
          </div>
        ) : (
          <>
            <ResultsToolbar results={results} stem={resultStem(urlQ)} />
            <ResultsTable results={results} />
          </>
        )}
      </section>
    </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Smaller pieces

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

function isEmptyQuery(q: StructuredQuery): boolean {
  return (
    !q.text &&
    q.types.length === 0 &&
    q.activities.length === 0 &&
    q.sourceCategories.length === 0 &&
    !q.internalOnly &&
    q.massScanner === undefined &&
    q.scoreMin === undefined &&
    q.observedWithinDays === undefined
  );
}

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
  if (result.confidence === "low") {
    return (
      <div className="mt-2 rounded-md border border-amber-400/30 bg-amber-400/[0.04] p-3 text-[14px]">
        <div className="flex items-center gap-1.5 text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5" />
          <span className="font-medium">Couldn't bind that to a query</span>
        </div>
        <p className="mt-1 text-[#D6D8D8]/70">
          Per §12.4, the platform fails honestly rather than guessing. Try a different phrasing or
          use the facet panel on the left.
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
        (result.confidence === "medium"
          ? "border-amber-400/20"
          : "border-white/10")
      }
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3 w-3 text-[#D6D8D8]/70" />
          <span className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">
            Interpretation
          </span>
          {result.confidence === "medium" && (
            <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-amber-300">
              Verify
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
      <ul className="mt-2 space-y-1">
        {result.bindings.map((b, idx) => (
          <li key={idx} className="flex items-start gap-2">
            <span className="text-[#D6D8D8]/70">·</span>
            <span className="text-[#D6D8D8]/80">
              <span className="font-mono text-[#D6D8D8]/70">"{b.token}"</span> →{" "}
              <code className="font-mono text-[#D6D8D8]">{b.boundTo}</code>
            </span>
          </li>
        ))}
      </ul>
      {result.ambiguities.length > 0 && (
        <div className="mt-2 rounded border border-amber-400/20 bg-amber-400/[0.04] p-2">
          <div className="text-[12px] uppercase tracking-widest text-amber-300">Ambiguous</div>
          <ul className="mt-1 space-y-1">
            {result.ambiguities.map((a, idx) => (
              <li key={idx} className="text-[13px] text-[#D6D8D8]/80">
                "{a.token}" could mean: {a.options.join(" · ")}
              </li>
            ))}
          </ul>
        </div>
      )}
      {result.query.unboundTerms.length > 0 && (
        <p className="mt-2 text-[12px] text-[#D6D8D8]/70">
          Unbound terms (ignored): {result.query.unboundTerms.join(", ")}
        </p>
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
    clearWindow: () => void;
  }
): React.ReactNode[] {
  const pills: React.ReactNode[] = [];
  const Pill = ({ label, onRemove }: { label: string; onRemove: () => void }) => (
    <button
      onClick={onRemove}
      className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.03] px-2 py-0.5 text-[12px] font-mono text-[#D6D8D8] hover:border-white/30"
    >
      {label}
      <X className="h-2.5 w-2.5 text-[#D6D8D8]/70" />
    </button>
  );
  if (q.text) pills.push(<Pill key="text" label={`value:${q.text}`} onRemove={on.clearText} />);
  for (const t of q.types) pills.push(<Pill key={`t-${t}`} label={`type:${t}`} onRemove={() => on.clearType(t)} />);
  for (const a of q.activities)
    pills.push(<Pill key={`a-${a}`} label={`activity:${a}`} onRemove={() => on.clearActivity(a)} />);
  for (const c of q.sourceCategories)
    pills.push(<Pill key={`s-${c}`} label={`source.category:${c}`} onRemove={() => on.clearSource(c)} />);
  if (q.internalOnly) pills.push(<Pill key="i" label="internal:true" onRemove={on.clearInternal} />);
  if (q.massScanner !== undefined)
    pills.push(<Pill key="m" label={`mass_scanner:${q.massScanner}`} onRemove={on.clearMass} />);
  if (q.scoreMin !== undefined) pills.push(<Pill key="sc" label={`score:>=${q.scoreMin}`} onRemove={on.clearScore} />);
  if (q.observedWithinDays !== undefined)
    pills.push(
      <Pill
        key="w"
        label={`observed:[now-${q.observedWithinDays}d TO now]`}
        onRemove={on.clearWindow}
      />
    );
  return pills;
}

function ResultsToolbar({
  results,
  stem,
}: {
  results: ReturnType<typeof executeQuery>;
  stem: string;
}) {
  const evidence = useStore((s) => s.evidence);
  const sources = useSourcesMap();
  const threatGroups = useStore((s) => s.threatGroups);
  const columns = useMemo(
    () => indicatorColumns(evidence, sources, threatGroups),
    [evidence, sources, threatGroups]
  );
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="text-[13px] text-[#D6D8D8]/70">
        <span className="font-mono tabular-nums text-[#D6D8D8]">{results.length}</span>{" "}
        result{results.length === 1 ? "" : "s"}
      </div>
      <ExportMenu
        rows={results}
        columns={columns}
        filenameStem={stem}
        sheetName="Search results"
        auditResourceKind="indicator"
      />
    </div>
  );
}

function resultStem(urlQ: string): string {
  if (!urlQ) return "search-results";
  // Filename-safe slug of the query — short and human-recognizable
  const slug = urlQ
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug ? `search-${slug}` : "search-results";
}

function EmptySearchHint() {
  return (
    <div className="rounded-xl border border-dashed border-white/15 p-8 text-center">
      <Sparkles className="mx-auto h-5 w-5 text-[#D6D8D8]/65" />
      <p className="mt-3 text-[14px] text-[#D6D8D8]/70">
        Type a question above or pick from the facet panel. Both surfaces edit the same query.
      </p>
      <SavedSearchChips />
      <div className="mx-auto mt-6 max-w-md text-left">
        <TeachingCard teachingKey={TEACHING_KEYS.search} title="Three ways to ask the same question">
          <TeachingStep n={1}>
            Use the smart-search bar for natural language — e.g.{" "}
            <span className="italic">&ldquo;internally observed C2 last week&rdquo;</span>.
          </TeachingStep>
          <TeachingStep n={2}>
            Toggle facets on the left to refine without typing.
          </TeachingStep>
          <TeachingStep n={3}>
            Pin a query under <TeachingLink href="/workbench/search">Saved searches</TeachingLink>{" "}
            when you run it often.
          </TeachingStep>
        </TeachingCard>
      </div>
    </div>
  );
}

function ResultsTable({ results }: { results: ReturnType<typeof executeQuery> }) {
  const evidence = useStore((s) => s.evidence);
  const sources = useSourcesMap();
  return (
    <div className="rounded-xl border border-white/10 bg-card overflow-hidden">
      <ul className="divide-y divide-white/[0.06]">
        {results.map((i) => {
          const ev = evidence.filter((e) => e.subjectKind === "indicator" && e.subjectId === i.id);
          const v = computeVerdict(i, ev, sources);
          return (
            <li key={i.id}>
              <Link
                href={`/workbench/indicators?selected=${i.id}`}
                className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-white/[0.03]"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[15px] text-[#D6D8D8] break-all">{i.value}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-[#D6D8D8]/70">
                    <span className="capitalize">{i.activityClass.replace(/_/g, " ")}</span>
                    {i.internalObservation && (
                      <>
                        <span className="text-[#D6D8D8]/55">·</span>
                        <span className="text-[#D6D8D8]/80">internal</span>
                      </>
                    )}
                    {i.isMassScanner && (
                      <>
                        <span className="text-[#D6D8D8]/55">·</span>
                        <span className="text-amber-300/80">mass scanner</span>
                      </>
                    )}
                  </div>
                </div>
                <Badge variant="outline" className="text-[12px] uppercase tracking-widest">
                  {i.type}
                </Badge>
                <ScoreChip {...verdictChipProps(v)} variant="compact" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
