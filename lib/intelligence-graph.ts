import type { Campaign, Case, Indicator, ThreatGroup } from "@/lib/types";

export type IntelligenceGraphLayoutKind = "hierarchical" | "cluster" | "force";

export const INTELLIGENCE_GRAPH_LAYOUT_LABEL: Record<IntelligenceGraphLayoutKind, string> = {
  hierarchical: "Attribution chain",
  cluster: "Grouped by activity",
  force: "Spread out",
};

export const INTELLIGENCE_GRAPH_LAYOUT_HINT: Record<IntelligenceGraphLayoutKind, string> = {
  hierarchical: "Concentric rings around the focal — answers “what’s connected and how.”",
  cluster: "Indicators grouped by what kind of activity they represent.",
  force: "Even spread — useful when you want to see everything at once.",
};

export interface IntelligenceGraphNode {
  id: string;
  label: string;
  kind: "threat_group" | "campaign" | "indicator";
  meta?: string;
  cluster?: string;
  createdAt?: string;
  href?: string;
  entity?: { kind: "indicator"; id: string };
}

export interface IntelligenceGraphEdge {
  from: string;
  to: string;
  kind: "direct" | "inferred" | "attribution" | "case";
  confidence: number;
}

export const INTELLIGENCE_GRAPH_CANVAS_W = 800;
export const INTELLIGENCE_GRAPH_CANVAS_H = 480;

export function buildIntelligenceGraph(
  focal: ThreatGroup,
  indicators: Indicator[],
  campaigns: Campaign[],
  cases: Case[],
  windowDays: number
): { nodes: IntelligenceGraphNode[]; edges: IntelligenceGraphEdge[] } {
  const cutoff = Date.now() - windowDays * 24 * 3600 * 1000;
  const nodes: IntelligenceGraphNode[] = [];
  const edges: IntelligenceGraphEdge[] = [];

  nodes.push({
    id: focal.id,
    label: focal.canonicalName,
    kind: "threat_group",
    meta: focal.motivation,
  });

  const focalCampaigns = campaigns.filter((c) => c.threatGroupId === focal.id);
  for (const c of focalCampaigns) {
    nodes.push({ id: c.id, label: c.name, kind: "campaign", meta: c.endedAt ? "ended" : "active" });
    edges.push({ from: focal.id, to: c.id, kind: "attribution", confidence: 0.95 });
  }

  const focalIndicators = indicators.filter(
    (i) => i.threatGroupIds.includes(focal.id) && new Date(i.createdAt).getTime() >= cutoff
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
    for (const cid of i.campaignIds) {
      if (focalCampaigns.find((c) => c.id === cid)) {
        edges.push({ from: cid, to: i.id, kind: "direct", confidence: 0.9 });
      }
    }
  }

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

  for (const c of cases) {
    const touches = c.indicatorIds.filter((id) => focalIndicators.some((fi) => fi.id === id));
    if (touches.length === 0) continue;
    nodes.push({ id: c.id, label: c.title, kind: "campaign", meta: "case" });
    nodes[nodes.length - 1].kind = "campaign";
    for (const ind of touches) {
      edges.push({ from: c.id, to: ind, kind: "case", confidence: 1 });
    }
  }

  return { nodes, edges };
}

/** Minimal cluster shape the cluster graph needs — a structural subset of
 *  ComputedCluster so this stays decoupled from the clusters module. */
export interface ClusterGraphInput {
  id: string;
  label: string;
  bridge: string;
  kind: string;
  indicatorIds: string[];
  discoveryScore?: number;
  threatGroupId?: string;
}

/** Build a star graph for a single cluster: the bridge is the focal hub and the
 *  member indicators radiate out, each clickable to its record. Edges are drawn
 *  solid for evidence-cited bridges (infrastructure / artifact / source / …) and
 *  dashed for emergent, weak-signal associations — matching the graph legend. An
 *  attributed actor, when present, hangs off the hub as context. */
export function buildClusterGraph(
  cluster: ClusterGraphInput,
  indicators: Indicator[],
  threatGroup?: Pick<ThreatGroup, "id" | "canonicalName" | "motivation">
): { nodes: IntelligenceGraphNode[]; edges: IntelligenceGraphEdge[] } {
  const nodes: IntelligenceGraphNode[] = [];
  const edges: IntelligenceGraphEdge[] = [];

  // Focal hub = the linking bridge itself. Not a clickable entity — it's the
  // reason the members group, not a record you can open.
  nodes.push({ id: cluster.id, label: cluster.label, kind: "campaign", meta: cluster.bridge });

  // Emergent clusters are inferred (weak-signal fusion); everything else cites
  // evidence rows and is drawn as a direct link.
  const edgeKind: IntelligenceGraphEdge["kind"] =
    cluster.kind === "emergent" ? "inferred" : "direct";
  const bridgeConfidence = cluster.discoveryScore ?? 0.6;

  for (const memberId of cluster.indicatorIds) {
    const ind = indicators.find((i) => i.id === memberId);
    if (!ind) continue;
    nodes.push({
      id: ind.id,
      label: ind.value,
      kind: "indicator",
      meta: ind.type,
      cluster: ind.activityClass,
      createdAt: ind.createdAt,
      entity: { kind: "indicator", id: ind.id },
    });
    edges.push({ from: cluster.id, to: ind.id, kind: edgeKind, confidence: bridgeConfidence });
  }

  if (threatGroup) {
    nodes.push({
      id: threatGroup.id,
      label: threatGroup.canonicalName,
      kind: "threat_group",
      meta: threatGroup.motivation,
    });
    edges.push({ from: threatGroup.id, to: cluster.id, kind: "attribution", confidence: 0.6 });
  }

  return { nodes, edges };
}

/** Positions for a cluster star: hub dead-center, members evenly on a ring, an
 *  attributed actor pinned to the top. The ring grows with membership (bounded
 *  to the canvas) and the start angle is offset off the pure horizontal/vertical
 *  axes so member labels never collide with the hub label. Kept separate from
 *  the threat-group layouts, which are tuned for a different topology. */
export function clusterStarPositions(
  hubId: string,
  memberIds: string[],
  actorId?: string
): Record<string, { x: number; y: number }> {
  const cx = INTELLIGENCE_GRAPH_CANVAS_W / 2;
  const cy = INTELLIGENCE_GRAPH_CANVAS_H / 2;
  const positions: Record<string, { x: number; y: number }> = { [hubId]: { x: cx, y: cy } };
  const n = memberIds.length;
  const r = Math.min(200, 130 + n * 5);
  // Start near the top and tilt by a fixed angle so members never land on the
  // horizontal axis through the hub (where their labels would run into the hub
  // label). The tilt is small enough to still read as a balanced ring.
  const step = (Math.PI * 2) / Math.max(1, n);
  const start = -Math.PI / 2 + 0.4;
  memberIds.forEach((id, idx) => {
    const angle = start + idx * step;
    positions[id] = { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
  });
  if (actorId) positions[actorId] = { x: cx, y: 34 };
  return positions;
}

export function intelligenceGraphLayoutPositions(
  kind: IntelligenceGraphLayoutKind,
  focalId: string,
  nodes: IntelligenceGraphNode[],
  edges: IntelligenceGraphEdge[]
): Record<string, { x: number; y: number }> {
  if (nodes.length === 0) return {};
  if (kind === "hierarchical") return hierarchicalLayout(focalId, nodes, edges);
  if (kind === "cluster") return clusterLayout(focalId, nodes);
  return forceLayout(focalId, nodes);
}

function hierarchicalLayout(
  focalId: string,
  nodes: IntelligenceGraphNode[],
  edges: IntelligenceGraphEdge[]
): Record<string, { x: number; y: number }> {
  const depth = new Map<string, number>();
  depth.set(focalId, 0);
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
  const byDepth: Record<number, string[]> = {};
  for (const [id, d] of depth) (byDepth[d] ||= []).push(id);
  const positions: Record<string, { x: number; y: number }> = {};
  const cx = INTELLIGENCE_GRAPH_CANVAS_W / 2;
  const cy = INTELLIGENCE_GRAPH_CANVAS_H / 2;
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
  for (const n of nodes) {
    if (!positions[n.id]) {
      positions[n.id] = {
        x: cx + (hashNum(n.id) % INTELLIGENCE_GRAPH_CANVAS_W) - INTELLIGENCE_GRAPH_CANVAS_W / 2,
        y:
          cy +
          (hashNum(n.id + "y") % (INTELLIGENCE_GRAPH_CANVAS_H - 60)) -
          (INTELLIGENCE_GRAPH_CANVAS_H - 60) / 2,
      };
    }
  }
  return positions;
}

function clusterLayout(
  focalId: string,
  nodes: IntelligenceGraphNode[]
): Record<string, { x: number; y: number }> {
  const groups: Record<string, IntelligenceGraphNode[]> = {};
  for (const n of nodes) {
    if (n.id === focalId) continue;
    const key = n.kind === "indicator" ? `i:${n.cluster ?? "unknown"}` : `${n.kind}`;
    (groups[key] ||= []).push(n);
  }
  const keys = Object.keys(groups);
  const cols = Math.max(1, Math.ceil(Math.sqrt(keys.length)));
  const rows = Math.ceil(keys.length / cols);
  const colW = INTELLIGENCE_GRAPH_CANVAS_W / (cols + 0.5);
  const rowH = (INTELLIGENCE_GRAPH_CANVAS_H - 80) / (rows + 0.5);
  const positions: Record<string, { x: number; y: number }> = {};
  positions[focalId] = { x: INTELLIGENCE_GRAPH_CANVAS_W / 2, y: 40 };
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
  nodes: IntelligenceGraphNode[]
): Record<string, { x: number; y: number }> {
  const positions: Record<string, { x: number; y: number }> = {};
  positions[focalId] = {
    x: INTELLIGENCE_GRAPH_CANVAS_W / 2,
    y: INTELLIGENCE_GRAPH_CANVAS_H / 2,
  };
  nodes.forEach((n) => {
    if (n.id === focalId) return;
    const h = hashNum(n.id);
    const r = 80 + (h % 200);
    const angle = ((h >> 8) % 360) * (Math.PI / 180);
    positions[n.id] = {
      x: INTELLIGENCE_GRAPH_CANVAS_W / 2 + Math.cos(angle) * r,
      y: INTELLIGENCE_GRAPH_CANVAS_H / 2 + Math.sin(angle) * r,
    };
  });
  return positions;
}

function hashNum(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function intelligenceGraphNodeFill(
  n: IntelligenceGraphNode,
  theme: "light" | "dark" = "dark"
): string {
  if (n.kind === "threat_group") return "#FCD34D";
  if (n.kind === "campaign") return n.meta === "case" ? "#7DD3FC" : "#C4B5FD";
  return theme === "light" ? "#1A1D24" : "#D6D8D8";
}

export function intelligenceGraphEdgeColor(
  kind: IntelligenceGraphEdge["kind"],
  confidence: number,
  theme: "light" | "dark" = "dark"
): string {
  const baseAlpha = 0.4 + confidence * 0.5;
  const grey =
    theme === "light" ? `26, 29, 36` : `214, 216, 216`;
  switch (kind) {
    case "direct":
      return `rgba(${grey}, ${baseAlpha})`;
    case "inferred":
      return `rgba(${grey}, ${baseAlpha * 0.55})`;
    case "attribution":
      return `rgba(196, 181, 253, ${baseAlpha})`;
    case "case":
      return `rgba(125, 211, 252, ${baseAlpha})`;
  }
}

export function truncateGraphLabel(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
