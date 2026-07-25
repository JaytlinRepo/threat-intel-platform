"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { entityHref } from "@/lib/entity-overlay-paths";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import { executeQuery, EMPTY_QUERY } from "@/lib/search-query";
import {
  describeStructuredQuery,
  interpretationHeadline,
  searchMatchCountLine,
} from "@/lib/search-narrative";
import { useSearchInterpretation } from "@/lib/use-search-interpretation";
import { useSearchMatchCount } from "@/lib/use-search-match-count";
import { workbenchCaseHref, workbenchExampleQueries, workbenchTabHref } from "@/lib/workbench-tabs";
import {
  ArrowRight,
  Briefcase,
  Database,
  FileSearch,
  FolderPlus,
  Search,
  Target,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { addToAnalystDirectory } from "@/lib/analyst-directory-store";
import type { AnalystEntityKind } from "@/lib/analyst-workspace";

type ResultKind = "workbench_search" | "indicator" | "case" | "threat_group" | "source" | "ir";

interface Result {
  kind: ResultKind;
  label: string;
  sublabel?: string;
  entityId?: string;
  href: string;
  workbenchQuery?: string;
}

const RECENTS_KEY = "tg:cmdk:recents";
const WORKBENCH_EXAMPLES = workbenchExampleQueries("/workbench/indicators");

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { open: openEntity } = useEntityOverlay();
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useStore((s) => s.sources);
  const cases = useStore((s) => s.cases);
  const groups = useStore((s) => s.threatGroups);
  const irs = useStore((s) => s.intelligenceRequirements);
  const tenantId = useStore((s) => s.currentTenantId);
  const userId = useStore((s) => s.currentUserId);

  const [q, setQ] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [recents, setRecents] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const sourcesById = useMemo(
    () => Object.fromEntries(sources.map((s) => [s.id, s])),
    [sources]
  );

  useEffect(() => {
    if (!open) return;
    try {
      const raw = localStorage.getItem(RECENTS_KEY);
      setRecents(raw ? JSON.parse(raw) : []);
    } catch {
      setRecents([]);
    }
    setQ("");
    setHighlight(0);
    queueMicrotask(() => inputRef.current?.focus());
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const trimmed = q.trim();
  const { result: interpretationResult, loading: interpretLoading } =
    useSearchInterpretation(trimmed);
  const interpretation = trimmed ? interpretationResult : null;

  const understandingChips = useMemo(
    () => (interpretation ? describeStructuredQuery(interpretation.query) : []),
    [interpretation]
  );

  const matchCount = useSearchMatchCount(interpretation?.query ?? EMPTY_QUERY, {
    enabled: Boolean(trimmed) && understandingChips.length > 0,
  });

  const understandingHeadline = useMemo(() => {
    if (!interpretation || understandingChips.length === 0) return null;
    return interpretationHeadline(trimmed, interpretation);
  }, [trimmed, interpretation, understandingChips.length]);

  const results = useMemo<Result[]>(() => {
    if (!trimmed) return [];

    const out: Result[] = [];
    const query = trimmed.toLowerCase();

    if (understandingChips.length > 0) {
      const countLine = searchMatchCountLine(matchCount, interpretLoading);
      out.push({
        kind: "workbench_search",
        label: understandingHeadline ?? "Search workbench",
        sublabel: `${countLine} · ${understandingChips.join(" · ")}`,
        href: workbenchTabHref("/workbench/indicators", trimmed),
        workbenchQuery: trimmed,
      });
    }

    const structured = interpretation?.query;
    const indicatorPool =
      structured && understandingChips.length > 0
        ? executeQuery(structured, indicators, evidence, sourcesById)
        : indicators.filter(
            (i) =>
              i.value.toLowerCase().includes(query) ||
              i.activityClass.toLowerCase().includes(query) ||
              i.tags.join(" ").toLowerCase().includes(query)
          );

    for (const i of indicatorPool.slice(0, 8)) {
      out.push({
        kind: "indicator",
        label: i.value,
        sublabel: `${i.type.toUpperCase()} · ${i.activityClass.replace(/_/g, " ")}`,
        entityId: i.id,
        href: entityHref("indicator", i.id),
      });
    }

    for (const c of cases) {
      if (c.title.toLowerCase().includes(query)) {
        out.push({
          kind: "case",
          label: c.title,
          sublabel: c.status.replace(/_/g, " "),
          href: workbenchCaseHref(c.id),
        });
      }
    }
    for (const g of groups) {
      const hay = `${g.canonicalName} ${g.aliases.join(" ")}`.toLowerCase();
      if (hay.includes(query)) {
        out.push({
          kind: "threat_group",
          label: g.canonicalName,
          sublabel: g.aliases.join(" · "),
          entityId: g.id,
          href: entityHref("threat_group", g.id),
        });
      }
    }
    for (const s of sources) {
      if (s.name.toLowerCase().includes(query)) {
        out.push({
          kind: "source",
          label: s.name,
          sublabel: `${s.category} · reliability ${Math.round(s.reliability * 100)}%`,
          href: `/intelligence/sources`,
        });
      }
    }
    for (const ir of irs) {
      if (ir.pir.toLowerCase().includes(query) || ir.description.toLowerCase().includes(query)) {
        out.push({
          kind: "ir",
          label: ir.pir,
          sublabel: ir.priority.toUpperCase(),
          href: `/intelligence/requirements`,
        });
      }
    }

    const workbenchCount = understandingChips.length > 0 ? 1 : 0;
    return out.slice(0, workbenchCount + 24);
  }, [
    trimmed,
    understandingChips,
    understandingHeadline,
    matchCount,
    interpretLoading,
    interpretation,
    indicators,
    evidence,
    sourcesById,
    cases,
    groups,
    sources,
    irs,
  ]);

  function rememberRecent(label: string) {
    const next = [label, ...recents.filter((x) => x !== label)].slice(0, 6);
    try {
      localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }

  function commit(r: Result) {
    rememberRecent(r.workbenchQuery ?? r.label);
    onClose();
    if (r.kind === "workbench_search" && r.workbenchQuery) {
      router.push(workbenchTabHref("/workbench/indicators", r.workbenchQuery));
      return;
    }
    if ((r.kind === "indicator" || r.kind === "threat_group") && r.entityId) {
      openEntity(r.kind, r.entityId);
      return;
    }
    router.push(r.href);
  }

  function submitWorkbench() {
    if (!trimmed) return;
    rememberRecent(trimmed);
    onClose();
    router.push(workbenchTabHref("/workbench/indicators", trimmed));
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-primary/30 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="mt-24 w-full max-w-3xl overflow-hidden rounded-xl border border-foreground/[0.08] bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlight((h) => Math.min(h + 1, results.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlight((h) => Math.max(0, h - 1));
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (results[highlight]) commit(results[highlight]);
            else if (trimmed) submitWorkbench();
          }
        }}
      >
        <div className="border-b border-foreground/10">
          <div className="flex items-center gap-3 px-5 py-3">
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setHighlight(0);
              }}
              placeholder="C2 we saw in our network last week…"
              className="flex-1 bg-transparent text-[15px] text-foreground placeholder:text-foreground/65 focus:outline-none"
            />
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1 text-foreground/65 hover:bg-foreground/[0.06] hover:text-foreground"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {(understandingChips.length > 0 || interpretLoading) && (
            <div className="border-t border-foreground/10 px-5 py-2.5">
              {interpretLoading && understandingChips.length === 0 && (
                <p className="text-[13px] text-foreground/65">Understanding your question…</p>
              )}
              {understandingHeadline && (
                <p className="text-[13px] leading-relaxed text-foreground/85">
                  {understandingHeadline}
                </p>
              )}
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {understandingChips.map((chip) => (
                  <span
                    key={chip}
                    className="rounded-full border border-sky-400/25 bg-sky-400/[0.06] px-2.5 py-0.5 text-[12px] text-sky-100/90"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="max-h-[60vh] overflow-y-auto">
          {trimmed === "" ? (
            <div className="p-5">
              {recents.length > 0 ? (
                <>
                  <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
                    Recent searches
                  </div>
                  <div className="mt-2 space-y-0.5">
                    {recents.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setQ(r)}
                        className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-[15px] text-foreground/80 hover:bg-foreground/[0.06]"
                      >
                        <span>{r}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="text-[15px] text-foreground/70">
                  Describe what you want in plain language — the workbench figures out the filters.
                  Press{" "}
                  <kbd className="rounded border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-1.5 py-0.5 font-mono text-[12px]">
                    ↵
                  </kbd>{" "}
                  to search the workbench or open a highlighted result.
                </div>
              )}
              {WORKBENCH_EXAMPLES.length > 0 && (
                <div className="mt-5 border-t border-foreground/10 pt-3">
                  <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
                    Try
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {WORKBENCH_EXAMPLES.map((example) => (
                      <button
                        key={example}
                        type="button"
                        onClick={() => setQ(example)}
                        className="rounded-full border border-foreground/10 px-2.5 py-0.5 text-[12px] text-foreground/75 hover:border-foreground/20 hover:text-foreground"
                      >
                        {example}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : results.length === 0 ? (
            <div className="space-y-3 p-5 text-center">
              <p className="text-[15px] text-foreground/70">
                No quick matches. Rephrase or open the workbench to search indicators with facets.
              </p>
              <button
                type="button"
                onClick={submitWorkbench}
                className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/[0.06] px-3 py-1.5 text-[13px] text-sky-100/90 hover:border-sky-400/40"
              >
                Search workbench for &ldquo;{trimmed}&rdquo;
              </button>
            </div>
          ) : (
            <ResultsList
              results={results}
              highlight={highlight}
              onCommit={commit}
              onAddToAnalyst={(result) => {
                const mapped = analystKindForResult(result);
                if (!mapped || !result.entityId) return;
                addToAnalystDirectory(tenantId, userId, {
                  entityKind: mapped,
                  entityId: result.entityId,
                  label: result.label,
                });
              }}
            />
          )}
        </div>

        <div className="flex items-center justify-between border-t border-foreground/10 bg-foreground/[0.03] px-5 py-2.5 text-[13px] text-foreground/70">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="rounded border border-foreground/10 bg-card px-1.5 py-0.5 font-mono text-[12px]">
                ↑↓
              </kbd>{" "}
              navigate
            </span>
            <span>
              <kbd className="rounded border border-foreground/10 bg-card px-1.5 py-0.5 font-mono text-[12px]">
                ↵
              </kbd>{" "}
              open
            </span>
            <span>
              <kbd className="rounded border border-foreground/10 bg-card px-1.5 py-0.5 font-mono text-[12px]">
                esc
              </kbd>{" "}
              close
            </span>
          </div>
          <span>Plain language · tenant-scoped</span>
        </div>
      </div>
    </div>
  );
}

function analystKindForResult(result: Result): AnalystEntityKind | null {
  if (result.kind === "indicator") return "indicator";
  if (result.kind === "case") return "case";
  if (result.kind === "threat_group") return "threat_group";
  if (result.kind === "source") return "source";
  if (result.kind === "ir") return "intelligence_requirement";
  return null;
}

function ResultsList({
  results,
  highlight,
  onCommit,
  onAddToAnalyst,
}: {
  results: Result[];
  highlight: number;
  onCommit: (r: Result) => void;
  onAddToAnalyst: (r: Result) => void;
}) {
  const groups: Record<ResultKind, { idx: number; r: Result }[]> = {
    workbench_search: [],
    indicator: [],
    case: [],
    threat_group: [],
    source: [],
    ir: [],
  };
  results.forEach((r, idx) => groups[r.kind].push({ idx, r }));

  return (
    <div className="divide-y divide-foreground/[0.06]">
      {(
        ["workbench_search", "indicator", "case", "threat_group", "source", "ir"] as ResultKind[]
      ).map((kind) => {
        const list = groups[kind];
        if (list.length === 0) return null;
        return (
          <div key={kind} className="px-3 py-2">
            <div className="px-2 pb-1.5 text-[12px] uppercase tracking-[0.18em] text-foreground/70">
              {KIND_LABEL[kind]}
            </div>
            <div className="space-y-0.5">
              {list.map(({ idx, r }) => (
                <div
                  key={idx}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2 py-1.5",
                    idx === highlight
                      ? "bg-foreground/[0.06] dark:bg-black/40"
                      : "hover:bg-foreground/[0.04]"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onCommit(r)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <KindIcon kind={r.kind} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] text-foreground">{r.label}</div>
                      {r.sublabel && (
                        <div className="truncate text-[13px] text-foreground/70">{r.sublabel}</div>
                      )}
                    </div>
                    <ArrowRight className="h-3 w-3 text-foreground/55" />
                  </button>
                  {r.entityId && analystKindForResult(r) && (
                    <button
                      type="button"
                      title="Add to IRE"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddToAnalyst(r);
                      }}
                      className="rounded p-1.5 text-foreground/55 hover:bg-foreground/[0.06] hover:text-foreground"
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const KIND_LABEL: Record<ResultKind, string> = {
  workbench_search: "Workbench",
  indicator: "Indicators",
  case: "Cases",
  threat_group: "Threat actors",
  source: "Sources",
  ir: "Intelligence requirements",
};

function KindIcon({ kind }: { kind: ResultKind }) {
  const Icon =
    kind === "workbench_search"
      ? Search
      : kind === "indicator"
        ? Database
        : kind === "case"
          ? Briefcase
          : kind === "threat_group"
            ? Users
            : kind === "source"
              ? FileSearch
              : Target;
  return <Icon className="h-3.5 w-3.5 text-foreground/70 shrink-0" aria-hidden />;
}
