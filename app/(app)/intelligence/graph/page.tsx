"use client";

// Graph — the spatial lens. NOT where investigation starts. Most users open
// the threat-group record (text + panels) and never click into here. The graph
// is reachable from a record via "see in graph view," and is the right tool
// when the analyst's question is genuinely "what's connected to what."
//
// Controls are intentionally minimal:
//   · Default layout is the attribution chain (concentric rings around the focal).
//     That answers the common "what's connected and how" question.
//   · Two alternate layouts live behind a "Layout" affordance — for analysts
//     who want them, not in everyone's face.
//   · Filter chips use plain language: direct, inferred, attribution, cases.
//   · Time window slider scopes the activity range.
//
// Reachable via ?focal=<threat_group_id> so "See in graph view" buttons on
// the record page jump straight to the right entity.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { EntityLink, useEntityOverlay } from "@/components/shell/entity-overlay";
import type { Campaign, Indicator, ThreatGroup } from "@/lib/types";
import { ChevronDown, GitBranch, Network, Workflow } from "lucide-react";

type LayoutKind = "hierarchical" | "cluster" | "force";

const LAYOUT_LABEL: Record<LayoutKind, string> = {
  hierarchical: "Attribution chain",
  cluster: "Grouped by activity",
  force: "Spread out",
};

const LAYOUT_HINT: Record<LayoutKind, string> = {
  hierarchical: "Concentric rings around the focal — answers “what’s connected and how.”",
  cluster: "Indicators grouped by what kind of activity they represent.",
  force: "Even spread — useful when you want to see everything at once.",
};

interface Node {
  id: string;
  label: string;
  kind: "threat_group" | "campaign" | "indicator";
  meta?: string;
  /** indicator activity class — used for cluster layout */
  cluster?: string;
  /** for time-scrub */
  createdAt?: string;
  href?: string;
  entity?: { kind: "indicator"; id: string };
}

interface Edge {
  from: string;
  to: string;
  kind: "direct" | "inferred" | "attribution" | "case";
  confidence: number;
}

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

  // Accept ?focal=<id> so record-page "See in graph view" buttons land here.
  const urlFocal = params.get("focal") ?? undefined;
  const [focalId, setFocalId] = useState<string | undefined>(
    urlFocal ?? focalCandidates[0]?.g.id
  );
  useEffect(() => {
    if (urlFocal) setFocalId(urlFocal);
  }, [urlFocal]);

  const [layout, setLayout] = useState<LayoutKind>("hierarchical");
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [showInferred, setShowInferred] = useState(false);
  const [showAttribution, setShowAttribution] = useState(true);
  const [showDirect, setShowDirect] = useState(true);
  const [showCases, setShowCases] = useState(true);
  const [windowDays, setWindowDays] = useState<number>(90); // time scrub

  const focal = focalCandidates.find((c) => c.g.id === focalId)?.g ?? focalCandidates[0]?.g;

  const { nodes, edges } = useMemo(
    () =>
      focal
        ? buildGraph(focal, indicators, campaigns, cases, windowDays)
        : { nodes: [] as Node[], edges: [] as Edge[] },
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
    () => (focal ? layoutPositions(layout, focal.id, visibleNodes, visibleEdges) : {}),
    [layout, focal, visibleNodes, visibleEdges]
  );

  if (!focal) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-dashed border-white/15 p-10 text-center">
          <Network className="mx-auto h-5 w-5 text-[#D6D8D8]/65" />
          <p className="mt-3 text-[14px] text-[#D6D8D8]/70">
            The graph is a spatial lens — open a threat actor&apos;s record first, then click
            "See in graph view" to land here scoped to that entity.
          </p>
          <Link
            href="/intelligence/threat-groups"
            className="mt-3 inline-flex items-center gap-1.5 text-[13px] text-[#D6D8D8] hover:underline underline-offset-2"
          >
            Browse threat actors →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="rounded-xl border border-white/10 bg-card p-3 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Focal selector */}
          <div className="flex items-center gap-1.5">
            <Workflow className="h-3.5 w-3.5 text-[#D6D8D8]/70" />
            <span className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">Focal</span>
            <select
              value={focal.id}
              onChange={(e) => setFocalId(e.target.value)}
              className="rounded-md border border-white/10 bg-black/30 px-2 py-1 text-[14px] text-[#D6D8D8] focus:border-white/30 focus:outline-none"
            >
              {focalCandidates.map((c) => (
                <option key={c.g.id} value={c.g.id}>
                  {c.g.canonicalName} ({c.count})
                </option>
              ))}
            </select>
          </div>

          <div className="h-4 w-px bg-white/10" />

          {/* Relationship filters — plain language, no graph jargon */}
          <div className="flex items-center gap-1 text-[12px] text-[#D6D8D8]/70">
            <span className="uppercase tracking-widest">Show</span>
            <FilterChip
              label="direct evidence"
              checked={showDirect}
              onChange={setShowDirect}
              dotClass="bg-[#D6D8D8]"
            />
            <FilterChip
              label="inferred"
              checked={showInferred}
              onChange={setShowInferred}
              dotClass="bg-[#D6D8D8]/55"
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

          {/* Layout — hidden behind a single affordance. Default is attribution
              chain; alternates are for the analyst who genuinely wants them. */}
          <div className="ml-auto relative">
            <button
              onClick={() => setLayoutMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1 text-[13px] text-[#D6D8D8]/70 hover:border-white/25 hover:text-[#D6D8D8]"
            >
              Layout · {LAYOUT_LABEL[layout]}
              <ChevronDown
                className={"h-3 w-3 transition-transform " + (layoutMenuOpen ? "rotate-180" : "")}
              />
            </button>
            {layoutMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 z-20 mt-1.5 w-64 overflow-hidden rounded-xl border border-white/15 bg-[#0c0e12] shadow-xl"
              >
                <div className="border-b border-white/10 px-3 py-2 text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">
                  How to arrange the graph
                </div>
                <ul>
                  {(["hierarchical", "cluster", "force"] as LayoutKind[]).map((k) => {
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
                              ? "bg-white/[0.05] text-[#D6D8D8]"
                              : "text-[#D6D8D8]/80 hover:bg-white/[0.04]")
                          }
                        >
                          <span
                            className={
                              "mt-1 h-1.5 w-1.5 shrink-0 rounded-full " +
                              (isActive ? "bg-[#D6D8D8]" : "bg-[#D6D8D8]/25")
                            }
                          />
                          <div className="min-w-0">
                            <div className="font-medium">{LAYOUT_LABEL[k]}</div>
                            <div className="mt-0.5 text-[12px] text-[#D6D8D8]/70">
                              {LAYOUT_HINT[k]}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Time scrub */}
        <div className="flex items-center gap-3">
          <span className="text-[12px] uppercase tracking-widest text-[#D6D8D8]/70">
            Time window
          </span>
          <input
            type="range"
            min={7}
            max={365}
            step={7}
            value={windowDays}
            onChange={(e) => setWindowDays(parseInt(e.target.value, 10))}
            className="flex-1 accent-[#D6D8D8]"
          />
          <span className="font-mono tabular-nums text-[13px] text-[#D6D8D8]">
            last {windowDays}d
          </span>
        </div>
      </div>

      {/* Graph canvas */}
      <div className="rounded-xl border border-white/10 bg-card overflow-hidden">
        <div className="border-b border-white/10 px-4 py-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <GitBranch className="h-3.5 w-3.5 text-[#D6D8D8]/70" />
              <EntityLink
                kind="threat_group"
                id={focal.id}
                className="text-[15px] font-medium text-[#D6D8D8] hover:underline underline-offset-2"
                title="Back to the readable record"
              >
                {focal.canonicalName}
              </EntityLink>
              {focal.aliases.length > 0 && (
                <span className="text-[12px] text-[#D6D8D8]/70">
                  {focal.aliases.slice(0, 3).join(" · ")}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3 text-[12px] text-[#D6D8D8]/70">
            <span>
              <span className="font-mono tabular-nums text-[#D6D8D8]/80">{visibleNodes.length}</span>{" "}
              connected
            </span>
            <span>
              <span className="font-mono tabular-nums text-[#D6D8D8]/80">{visibleEdges.length}</span>{" "}
              relationships
            </span>
            <EntityLink
              kind="threat_group"
              id={focal.id}
              className="inline-flex items-center gap-1 rounded-full border border-white/10 px-2 py-0.5 text-[12px] text-[#D6D8D8]/70 hover:border-white/25 hover:text-[#D6D8D8]"
            >
              ← Back to record
            </EntityLink>
          </div>
        </div>

        <GraphCanvas
          nodes={visibleNodes}
          edges={visibleEdges}
          positions={positions}
          focalId={focal.id}
        />
      </div>

      {/* Legend */}
      <div className="rounded-xl border border-white/5 bg-card/40 p-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#D6D8D8]/70">
          <LegendItem dotClass="bg-amber-300">threat actor · focal</LegendItem>
          <LegendItem dotClass="bg-violet-300">campaign</LegendItem>
          <LegendItem dotClass="bg-[#D6D8D8]">indicator</LegendItem>
          <LegendItem dotClass="bg-sky-300">case</LegendItem>
          <span className="text-[#D6D8D8]/55">·</span>
          <span>solid = direct evidence</span>
          <span className="text-[#D6D8D8]/55">·</span>
          <span>dashed = inferred</span>
          <span className="text-[#D6D8D8]/55">·</span>
          <span>color saturation = source reliability</span>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Build a typed graph from store entities

function buildGraph(
  focal: ThreatGroup,
  indicators: Indicator[],
  campaigns: Campaign[],
  cases: ReturnType<typeof useStore.getState>["cases"],
  windowDays: number
): { nodes: Node[]; edges: Edge[] } {
  const cutoff = Date.now() - windowDays * 24 * 3600 * 1000;
  const nodes: Node[] = [];
  const edges: Edge[] = [];

  // Focal
  nodes.push({
    id: focal.id,
    label: focal.canonicalName,
    kind: "threat_group",
    meta: focal.motivation,
  });

  // Campaigns attributed to focal
  const focalCampaigns = campaigns.filter((c) => c.threatGroupId === focal.id);
  for (const c of focalCampaigns) {
    nodes.push({ id: c.id, label: c.name, kind: "campaign", meta: c.endedAt ? "ended" : "active" });
    edges.push({ from: focal.id, to: c.id, kind: "attribution", confidence: 0.95 });
  }

  // Indicators attributed (direct) or with infra overlap (inferred via campaign)
  const focalIndicators = indicators.filter(
    (i) =>
      i.threatGroupIds.includes(focal.id) && new Date(i.createdAt).getTime() >= cutoff
  );
  for (const i of focalIndicators) {
    nodes.push({
      id: i.id,
      label: i.value,
      kind: "indicator",
      meta: i.type,
      cluster: i.activityClass,
      createdAt: i.createdAt,
      entity: { kind: "indicator", id: i.id },
    });
    edges.push({ from: focal.id, to: i.id, kind: "direct", confidence: 0.85 });
    // Also attach indicator to any campaign of focal
    for (const cid of i.campaignIds) {
      if (focalCampaigns.find((c) => c.id === cid)) {
        edges.push({ from: cid, to: i.id, kind: "direct", confidence: 0.9 });
      }
    }
  }

  // Inferred infrastructure overlap — indicators sharing activity class are
  // displayed as inferred sibling edges for the prototype.
  const byCluster: Record<string, string[]> = {};
  for (const i of focalIndicators) {
    (byCluster[i.activityClass] ||= []).push(i.id);
  }
  for (const ids of Object.values(byCluster)) {
    if (ids.length < 2) continue;
    for (let k = 1; k < ids.length; k++) {
      edges.push({ from: ids[0], to: ids[k], kind: "inferred", confidence: 0.55 });
    }
  }

  // Cases that mention any focal indicator
  for (const c of cases) {
    const touches = c.indicatorIds.filter((id) => focalIndicators.some((fi) => fi.id === id));
    if (touches.length === 0) continue;
    nodes.push({ id: c.id, label: c.title, kind: "campaign", meta: "case" });
    // Re-label as case kind via separate edge kind
    nodes[nodes.length - 1].kind = "campaign"; // keep type small; we color via edge
    // Mark via edges
    for (const ind of touches) {
      edges.push({ from: c.id, to: ind, kind: "case", confidence: 1 });
    }
  }

  return { nodes, edges };
}

// ─────────────────────────────────────────────────────────────────────────────
// Layouts — deterministic positions for each kind

const CANVAS_W = 800;
const CANVAS_H = 480;

function layoutPositions(
  kind: LayoutKind,
  focalId: string,
  nodes: Node[],
  edges: Edge[]
): Record<string, { x: number; y: number }> {
  if (nodes.length === 0) return {};
  if (kind === "hierarchical") return hierarchicalLayout(focalId, nodes, edges);
  if (kind === "cluster") return clusterLayout(focalId, nodes);
  return forceLayout(focalId, nodes, edges);
}

function hierarchicalLayout(
  focalId: string,
  nodes: Node[],
  edges: Edge[]
): Record<string, { x: number; y: number }> {
  // Concentric rings: focal at center, depth-1 at r=130, depth-2 at r=210
  const depth = new Map<string, number>();
  depth.set(focalId, 0);
  // BFS one pass
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    (adj.get(e.from) ?? adj.set(e.from, []).get(e.from)!).push(e.to);
    (adj.get(e.to) ?? adj.set(e.to, []).get(e.to)!).push(e.from);
  }
  const queue = [focalId];
  while (queue.length) {
    const cur = queue.shift()!;
    const d = depth.get(cur)!;
    for (const next of adj.get(cur) ?? []) {
      if (!depth.has(next)) {
        depth.set(next, d + 1);
        queue.push(next);
      }
    }
  }
  // Group by depth, lay out around circles
  const byDepth: Record<number, string[]> = {};
  for (const [id, d] of depth) (byDepth[d] ||= []).push(id);
  const positions: Record<string, { x: number; y: number }> = {};
  const cx = CANVAS_W / 2;
  const cy = CANVAS_H / 2;
  for (const [dStr, ids] of Object.entries(byDepth)) {
    const d = parseInt(dStr, 10);
    if (d === 0) {
      positions[ids[0]] = { x: cx, y: cy };
      continue;
    }
    const r = 110 + (d - 1) * 100;
    ids.forEach((id, idx) => {
      const angle = (idx / ids.length) * Math.PI * 2 - Math.PI / 2;
      positions[id] = { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
    });
  }
  // Any unreached nodes — drop them around the outer ring
  for (const n of nodes) {
    if (!positions[n.id]) {
      positions[n.id] = {
        x: cx + (hashNum(n.id) % CANVAS_W) - CANVAS_W / 2,
        y: cy + (hashNum(n.id + "y") % (CANVAS_H - 60)) - (CANVAS_H - 60) / 2,
      };
    }
  }
  return positions;
}

function clusterLayout(
  focalId: string,
  nodes: Node[]
): Record<string, { x: number; y: number }> {
  // Group indicators by cluster, group campaigns/cases separately
  const groups: Record<string, Node[]> = {};
  for (const n of nodes) {
    if (n.id === focalId) continue;
    const key = n.kind === "indicator" ? `i:${n.cluster ?? "unknown"}` : `${n.kind}`;
    (groups[key] ||= []).push(n);
  }
  const keys = Object.keys(groups);
  const cols = Math.max(1, Math.ceil(Math.sqrt(keys.length)));
  const rows = Math.ceil(keys.length / cols);
  const colW = CANVAS_W / (cols + 0.5);
  const rowH = (CANVAS_H - 80) / (rows + 0.5);
  const positions: Record<string, { x: number; y: number }> = {};
  positions[focalId] = { x: CANVAS_W / 2, y: 40 };
  keys.forEach((k, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const baseX = colW * (col + 0.75);
    const baseY = 100 + rowH * (row + 0.4);
    groups[k].forEach((n, j) => {
      const angle = (j / Math.max(1, groups[k].length)) * Math.PI * 2;
      const r = Math.min(40, 12 + groups[k].length * 2);
      positions[n.id] = { x: baseX + Math.cos(angle) * r, y: baseY + Math.sin(angle) * r };
    });
  });
  return positions;
}

function forceLayout(
  focalId: string,
  nodes: Node[],
  _edges: Edge[]
): Record<string, { x: number; y: number }> {
  // Deterministic "force-like" spread via hashed polar coords — no physics sim
  const positions: Record<string, { x: number; y: number }> = {};
  positions[focalId] = { x: CANVAS_W / 2, y: CANVAS_H / 2 };
  nodes.forEach((n) => {
    if (n.id === focalId) return;
    const h = hashNum(n.id);
    const r = 80 + (h % 200);
    const angle = ((h >> 8) % 360) * (Math.PI / 180);
    positions[n.id] = {
      x: CANVAS_W / 2 + Math.cos(angle) * r,
      y: CANVAS_H / 2 + Math.sin(angle) * r,
    };
  });
  return positions;
}

function hashNum(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

// ─────────────────────────────────────────────────────────────────────────────
// SVG canvas

function GraphCanvas({
  nodes,
  edges,
  positions,
  focalId,
}: {
  nodes: Node[];
  edges: Edge[];
  positions: Record<string, { x: number; y: number }>;
  focalId: string;
}) {
  const { open } = useEntityOverlay();

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
        className="block w-full h-[480px] bg-[#0c0e12]"
        preserveAspectRatio="xMidYMid meet"
      >
        {/* Edges */}
        {edges.map((e, idx) => {
          const a = positions[e.from];
          const b = positions[e.to];
          if (!a || !b) return null;
          const stroke = edgeColor(e.kind, e.confidence);
          const dash = e.kind === "inferred" ? "4 4" : undefined;
          return (
            <line
              key={`e-${idx}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={stroke}
              strokeWidth={1.2}
              strokeDasharray={dash}
              opacity={0.55}
            />
          );
        })}
        {/* Nodes */}
        {nodes.map((n) => {
          const p = positions[n.id];
          if (!p) return null;
          const isFocal = n.id === focalId;
          const fill = nodeFill(n);
          const r = isFocal ? 14 : n.kind === "campaign" ? 8 : 6;
          return (
            <g
              key={`n-${n.id}`}
              transform={`translate(${p.x}, ${p.y})`}
              onClick={
                n.entity
                  ? () => open(n.entity!.kind, n.entity!.id)
                  : undefined
              }
              style={n.entity ? { cursor: "pointer" } : undefined}
            >
              <circle r={r + 4} fill="#0c0e12" />
              <circle
                r={r}
                fill={fill}
                stroke={isFocal ? "#D6D8D8" : "rgba(255,255,255,0.2)"}
                strokeWidth={isFocal ? 2 : 1}
              />
              <text
                x={r + 6}
                y={3}
                fontSize={10}
                fill={isFocal ? "#D6D8D8" : "#D6D8D8AA"}
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                {truncate(n.label, isFocal ? 32 : 24)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function nodeFill(n: Node): string {
  if (n.kind === "threat_group") return "#FCD34D"; // amber
  if (n.kind === "campaign") return n.meta === "case" ? "#7DD3FC" : "#C4B5FD"; // sky / violet
  return "#D6D8D8";
}

function edgeColor(kind: Edge["kind"], confidence: number): string {
  // Color saturation encodes confidence/source-reliability per §13.4
  const baseAlpha = 0.4 + confidence * 0.5;
  switch (kind) {
    case "direct":
      return `rgba(214, 216, 216, ${baseAlpha})`;
    case "inferred":
      return `rgba(214, 216, 216, ${baseAlpha * 0.55})`;
    case "attribution":
      return `rgba(196, 181, 253, ${baseAlpha})`;
    case "case":
      return `rgba(125, 211, 252, ${baseAlpha})`;
  }
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

// ─────────────────────────────────────────────────────────────────────────────
// Toolbar helpers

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
          ? "border-[#D6D8D8]/40 bg-white/[0.04] text-[#D6D8D8]"
          : "border-white/10 text-[#D6D8D8]/65 hover:border-white/20")
      }
    >
      <span
        className={
          "h-2 w-2 rounded-full " +
          dotClass +
          (dashed && checked ? " ring-1 ring-offset-0 ring-white/20" : "")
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
