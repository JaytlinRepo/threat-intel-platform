"use client";

// Graph — spatial lens reachable via ?focal=<threat_group_id>.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { EntityLink } from "@/components/shell/entity-overlay";
import { IntelligenceGraphCanvas } from "@/components/intelligence/intelligence-graph-canvas";
import {
  buildIntelligenceGraph,
  INTELLIGENCE_GRAPH_LAYOUT_HINT,
  INTELLIGENCE_GRAPH_LAYOUT_LABEL,
  intelligenceGraphLayoutPositions,
  type IntelligenceGraphLayoutKind,
} from "@/lib/intelligence-graph";
import { ChevronDown, GitBranch, Network, Workflow } from "lucide-react";

export default function GraphTab() {
  const groups = useStore((s) => s.threatGroups);
  const indicators = useStore((s) => s.indicators);
  const campaigns = useStore((s) => s.campaigns);
  const cases = useStore((s) => s.cases);
  const params = useSearchParams();

  const focalCandidates = useMemo(
    () =>
      groups
        .map((g) => ({ g, count: indicators.filter((i) => i.threatGroupIds.includes(g.id)).length }))
        .filter((x) => x.count > 0)
        .sort((a, b) => b.count - a.count),
    [groups, indicators]
  );

  const urlFocal = params.get("focal") ?? undefined;
  const [focalId, setFocalId] = useState<string | undefined>(
    urlFocal ?? focalCandidates[0]?.g.id
  );
  useEffect(() => {
    if (urlFocal) setFocalId(urlFocal);
  }, [urlFocal]);

  const [layout, setLayout] = useState<IntelligenceGraphLayoutKind>("hierarchical");
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [showInferred, setShowInferred] = useState(false);
  const [showAttribution, setShowAttribution] = useState(true);
  const [showDirect, setShowDirect] = useState(true);
  const [showCases, setShowCases] = useState(true);
  const [windowDays, setWindowDays] = useState<number>(90);

  const focal = focalCandidates.find((c) => c.g.id === focalId)?.g ?? focalCandidates[0]?.g;

  const { nodes, edges } = useMemo(
    () =>
      focal
        ? buildIntelligenceGraph(focal, indicators, campaigns, cases, windowDays)
        : { nodes: [], edges: [] },
    [focal, indicators, campaigns, cases, windowDays]
  );

  const visibleEdges = useMemo(() => {
    return edges.filter((e) => {
      if (e.kind === "direct" && !showDirect) return false;
      if (e.kind === "inferred" && !showInferred) return false;
      if (e.kind === "attribution" && !showAttribution) return false;
      if (e.kind === "case" && !showCases) return false;
      return true;
    });
  }, [edges, showDirect, showInferred, showAttribution, showCases]);

  const visibleNodes = useMemo(() => {
    if (!focal) return [];
    const usedNodes = new Set<string>([focal.id]);
    for (const e of visibleEdges) {
      usedNodes.add(e.from);
      usedNodes.add(e.to);
    }
    return nodes.filter((n) => usedNodes.has(n.id));
  }, [focal, nodes, visibleEdges]);

  const positions = useMemo(
    () =>
      focal ? intelligenceGraphLayoutPositions(layout, focal.id, visibleNodes, visibleEdges) : {},
    [layout, focal, visibleNodes, visibleEdges]
  );

  if (!focal) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-dashed border-foreground/15 p-10 text-center">
          <Network className="mx-auto h-5 w-5 text-foreground/65" />
          <p className="mt-3 text-[14px] text-foreground/70">
            The graph is a spatial lens — open a threat actor&apos;s record first, then click
            &ldquo;See in graph view&rdquo; to land here scoped to that entity.
          </p>
          <Link
            href="/intelligence/threat-groups"
            className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-foreground hover:underline underline-offset-2"
          >
            Browse threat actors →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-foreground/10 bg-card p-3 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Workflow className="h-3.5 w-3.5 text-foreground/70" />
            <span className="text-[12px] uppercase tracking-widest text-foreground/70">Focal</span>
            <select
              value={focal.id}
              onChange={(e) => setFocalId(e.target.value)}
              className="rounded-md border border-foreground/10 bg-foreground/[0.05] dark:bg-black/30 px-2 py-1 text-[14px] text-foreground focus:border-foreground/30 focus:outline-none"
            >
              {focalCandidates.map((c) => (
                <option key={c.g.id} value={c.g.id}>
                  {c.g.canonicalName} ({c.count})
                </option>
              ))}
            </select>
          </div>

          <div className="h-4 w-px bg-foreground/10" />

          <div className="flex items-center gap-1 text-[12px] text-foreground/70">
            <span className="uppercase tracking-widest">Show</span>
            <FilterChip
              label="direct evidence"
              checked={showDirect}
              onChange={setShowDirect}
              dotClass="bg-primary"
            />
            <FilterChip
              label="inferred"
              checked={showInferred}
              onChange={setShowInferred}
              dotClass="bg-primary/55"
              dashed
            />
            <FilterChip
              label="attribution"
              checked={showAttribution}
              onChange={setShowAttribution}
              dotClass="bg-violet-300"
            />
            <FilterChip
              label="cases"
              checked={showCases}
              onChange={setShowCases}
              dotClass="bg-sky-300"
            />
          </div>

          <div className="ml-auto relative">
            <button
              onClick={() => setLayoutMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-foreground/10 px-2.5 py-1 text-[13px] text-foreground/70 hover:border-foreground/25 hover:text-foreground"
            >
              Layout · {INTELLIGENCE_GRAPH_LAYOUT_LABEL[layout]}
              <ChevronDown
                className={"h-3 w-3 transition-transform " + (layoutMenuOpen ? "rotate-180" : "")}
              />
            </button>
            {layoutMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 z-20 mt-1.5 w-64 overflow-hidden rounded-xl border border-foreground/15 bg-[#0c0e12] shadow-xl"
              >
                <div className="border-b border-foreground/10 px-3 py-2 text-[12px] uppercase tracking-widest text-foreground/70">
                  How to arrange the graph
                </div>
                <ul>
                  {(["hierarchical", "cluster", "force"] as IntelligenceGraphLayoutKind[]).map(
                    (k) => {
                      const isActive = layout === k;
                      return (
                        <li key={k}>
                          <button
                            onClick={() => {
                              setLayout(k);
                              setLayoutMenuOpen(false);
                            }}
                            className={
                              "flex w-full items-start gap-2 px-3 py-2 text-left text-[14px] " +
                              (isActive
                                ? "bg-foreground/[0.05] dark:bg-black/30 text-foreground"
                                : "text-foreground/80 hover:bg-foreground/[0.04]")
                            }
                          >
                            <span
                              className={
                                "mt-1 h-1.5 w-1.5 shrink-0 rounded-full " +
                                (isActive ? "bg-primary" : "bg-primary/25")
                              }
                            />
                            <div className="min-w-0">
                              <div className="font-medium">{INTELLIGENCE_GRAPH_LAYOUT_LABEL[k]}</div>
                              <div className="mt-0.5 text-[12px] text-foreground/70">
                                {INTELLIGENCE_GRAPH_LAYOUT_HINT[k]}
                              </div>
                            </div>
                          </button>
                        </li>
                      );
                    }
                  )}
                </ul>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[12px] uppercase tracking-widest text-foreground/70">
            Time window
          </span>
          <input
            type="range"
            min={7}
            max={365}
            step={7}
            value={windowDays}
            onChange={(e) => setWindowDays(parseInt(e.target.value, 10))}
            className="flex-1 accent-foreground"
          />
          <span className="font-mono tabular-nums text-[13px] text-foreground">
            last {windowDays}d
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-foreground/10 bg-card overflow-hidden">
        <div className="border-b border-foreground/10 px-4 py-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <GitBranch className="h-3.5 w-3.5 text-foreground/70" />
              <EntityLink
                kind="threat_group"
                id={focal.id}
                className="text-[15px] font-medium text-foreground hover:underline underline-offset-2"
                title="Back to the readable record"
              >
                {focal.canonicalName}
              </EntityLink>
              {focal.aliases.length > 0 && (
                <span className="text-[12px] text-foreground/70">
                  {focal.aliases.slice(0, 3).join(" · ")}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3 text-[12px] text-foreground/70">
            <span>
              <span className="font-mono tabular-nums text-foreground/80">{visibleNodes.length}</span>{" "}
              connected
            </span>
            <span>
              <span className="font-mono tabular-nums text-foreground/80">{visibleEdges.length}</span>{" "}
              relationships
            </span>
            <EntityLink
              kind="threat_group"
              id={focal.id}
              className="inline-flex items-center gap-1 rounded-full border border-foreground/10 px-2 py-0.5 text-[12px] text-foreground/70 hover:border-foreground/25 hover:text-foreground"
            >
              ← Back to record
            </EntityLink>
          </div>
        </div>

        <IntelligenceGraphCanvas
          nodes={visibleNodes}
          edges={visibleEdges}
          positions={positions}
          focalId={focal.id}
        />
      </div>

      <div className="rounded-xl border border-foreground/5 bg-card/40 p-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-foreground/70">
          <LegendItem dotClass="bg-amber-300">threat actor · focal</LegendItem>
          <LegendItem dotClass="bg-violet-300">campaign</LegendItem>
          <LegendItem dotClass="bg-primary">indicator</LegendItem>
          <LegendItem dotClass="bg-sky-300">case</LegendItem>
          <span className="text-foreground/55">·</span>
          <span>solid = direct evidence</span>
          <span className="text-foreground/55">·</span>
          <span>dashed = inferred</span>
          <span className="text-foreground/55">·</span>
          <span>color saturation = source reliability</span>
        </div>
      </div>
    </div>
  );
}

function FilterChip({
  label,
  checked,
  onChange,
  dotClass,
  dashed,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  dotClass: string;
  dashed?: boolean;
}) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[12px] uppercase tracking-widest " +
        (checked
          ? "border-foreground/40 bg-foreground/[0.04] dark:bg-black/20 text-foreground"
          : "border-foreground/10 text-foreground/65 hover:border-foreground/20")
      }
    >
      <span
        className={
          "h-2 w-2 rounded-full " +
          dotClass +
          (dashed && checked ? " ring-1 ring-offset-0 ring-foreground/20" : "")
        }
      />
      {label}
    </button>
  );
}

function LegendItem({ dotClass, children }: { dotClass: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={"h-2 w-2 rounded-full " + dotClass} />
      {children}
    </span>
  );
}
