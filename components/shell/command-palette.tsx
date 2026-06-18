"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { entityHref } from "@/lib/entity-overlay-paths";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import {
  ArrowRight,
  Briefcase,
  Database,
  FileSearch,
  Search,
  Target,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

type ResultKind = "indicator" | "case" | "threat_group" | "source" | "ir";

interface Result {
  kind: ResultKind;
  label: string;
  sublabel?: string;
  entityId?: string;
  href: string;
}

const RECENTS_KEY = "tg:cmdk:recents";

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { open: openEntity } = useEntityOverlay();
  const indicators = useStore((s) => s.indicators);
  const cases = useStore((s) => s.cases);
  const groups = useStore((s) => s.threatGroups);
  const sources = useStore((s) => s.sources);
  const irs = useStore((s) => s.intelligenceRequirements);

  const [q, setQ] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [recents, setRecents] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load recents on open.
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

  // ESC to close
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const results = useMemo<Result[]>(() => {
    const query = q.trim().toLowerCase();
    if (!query) return [];

    const out: Result[] = [];
    for (const i of indicators) {
      if (
        i.value.toLowerCase().includes(query) ||
        i.activityClass.toLowerCase().includes(query) ||
        i.tags.join(" ").toLowerCase().includes(query)
      ) {
        out.push({
          kind: "indicator",
          label: i.value,
          sublabel: `${i.type.toUpperCase()} · ${i.activityClass.replace(/_/g, " ")}`,
          entityId: i.id,
          href: entityHref("indicator", i.id),
        });
      }
    }
    for (const c of cases) {
      if (c.title.toLowerCase().includes(query)) {
        out.push({
          kind: "case",
          label: c.title,
          sublabel: c.status.replace(/_/g, " "),
          href: `/workbench/cases/${c.id}`,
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
    return out.slice(0, 25);
  }, [q, indicators, cases, groups, sources, irs]);

  function commit(r: Result) {
    const next = [r.label, ...recents.filter((x) => x !== r.label)].slice(0, 6);
    try {
      localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
    onClose();
    if ((r.kind === "indicator" || r.kind === "threat_group") && r.entityId) {
      openEntity(r.kind, r.entityId);
      return;
    }
    router.push(r.href);
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#D6D8D8]/30 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="mt-24 w-full max-w-2xl overflow-hidden rounded-xl border border-white/10 bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlight((h) => Math.min(h + 1, results.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlight((h) => Math.max(0, h - 1));
          } else if (e.key === "Enter" && results[highlight]) {
            e.preventDefault();
            commit(results[highlight]);
          }
        }}
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-3">
          <Search className="h-4 w-4 text-[#D6D8D8]/65" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setHighlight(0);
            }}
            placeholder="Search indicators, cases, threat actors, sources, requirements…"
            className="flex-1 bg-transparent text-[15px] text-[#D6D8D8] placeholder:text-[#D6D8D8]/65 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#D6D8D8]/65 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto">
          {q.trim() === "" ? (
            <div className="p-5">
              {recents.length > 0 ? (
                <>
                  <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
                    Recent searches
                  </div>
                  <div className="mt-2 space-y-0.5">
                    {recents.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setQ(r)}
                        className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-[15px] text-[#D6D8D8]/80 hover:bg-white/[0.06]"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Search className="h-3 w-3 text-[#D6D8D8]/65" />
                          {r}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="text-[15px] text-[#D6D8D8]/70">
                  Type to search across indicators, cases, threat actors, sources, and intelligence
                  requirements. Press{" "}
                  <kbd className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[12px]">
                    ↵
                  </kbd>{" "}
                  to open the highlighted result.
                </div>
              )}
              <div className="mt-5 border-t border-white/[0.06] pt-3 text-[13px] text-[#D6D8D8]/70">
                Try a natural-language query — e.g. <em>“APT29 in last 7 days”</em> or{" "}
                <em>“high-reliability sources with internal hits”</em>. The platform translates them
                into structured queries.
              </div>
            </div>
          ) : results.length === 0 ? (
            <div className="p-5 text-center text-[15px] text-[#D6D8D8]/70">
              No matches. Try a different query, or remove the filter terms.
            </div>
          ) : (
            <ResultsList results={results} highlight={highlight} onCommit={commit} />
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/10 bg-white/[0.03] px-5 py-2.5 text-[13px] text-[#D6D8D8]/70">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="rounded border border-white/10 bg-card px-1.5 py-0.5 font-mono text-[12px]">
                ↑↓
              </kbd>{" "}
              navigate
            </span>
            <span>
              <kbd className="rounded border border-white/10 bg-card px-1.5 py-0.5 font-mono text-[12px]">
                ↵
              </kbd>{" "}
              open
            </span>
            <span>
              <kbd className="rounded border border-white/10 bg-card px-1.5 py-0.5 font-mono text-[12px]">
                esc
              </kbd>{" "}
              close
            </span>
          </div>
          <span>Tenant-scoped · audit-logged</span>
        </div>
      </div>
    </div>
  );
}

function ResultsList({
  results,
  highlight,
  onCommit,
}: {
  results: Result[];
  highlight: number;
  onCommit: (r: Result) => void;
}) {
  // Group by kind for display while preserving the flat highlight index.
  const groups: Record<ResultKind, { idx: number; r: Result }[]> = {
    indicator: [],
    case: [],
    threat_group: [],
    source: [],
    ir: [],
  };
  results.forEach((r, idx) => groups[r.kind].push({ idx, r }));

  return (
    <div className="divide-y divide-white/[0.06]">
      {(["indicator", "case", "threat_group", "source", "ir"] as ResultKind[]).map((kind) => {
        const list = groups[kind];
        if (list.length === 0) return null;
        return (
          <div key={kind} className="px-3 py-2">
            <div className="px-2 pb-1.5 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              {KIND_LABEL[kind]}
            </div>
            <div className="space-y-0.5">
              {list.map(({ idx, r }) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onCommit(r)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left",
                    idx === highlight ? "bg-white/[0.06]" : "hover:bg-white/[0.04]"
                  )}
                >
                  <KindIcon kind={r.kind} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] text-[#D6D8D8]">{r.label}</div>
                    {r.sublabel && (
                      <div className="truncate text-[13px] text-[#D6D8D8]/70">{r.sublabel}</div>
                    )}
                  </div>
                  <ArrowRight className="h-3 w-3 text-[#D6D8D8]/55" />
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const KIND_LABEL: Record<ResultKind, string> = {
  indicator: "Indicators",
  case: "Cases",
  threat_group: "Threat actors",
  source: "Sources",
  ir: "Intelligence requirements",
};

function KindIcon({ kind }: { kind: ResultKind }) {
  const Icon =
    kind === "indicator"
      ? Database
      : kind === "case"
      ? Briefcase
      : kind === "threat_group"
      ? Users
      : kind === "source"
      ? FileSearch
      : Target;
  return <Icon className="h-3.5 w-3.5 text-[#D6D8D8]/70 shrink-0" aria-hidden />;
}
