// Association discovery — surfaces links a data scientist would graph-mine but
// analysts miss when viewing indicators in isolation. Uses the same mock vendor /
// SIEM evidence shapes production will ingest (Mandiant, RF, passive DNS, etc.).
// Every discovery is inspectable: scored signals + evidence ids, not a black box.

import {
  extractIndicatorBridgeKeys,
  groupByBridgeKey,
  hashStr,
} from "./cluster-bridges";
import type { Evidence, Indicator, Source } from "./types";

export type DiscoveryNovelty =
  | "graph_path"
  | "campaign_choreography"
  | "composite_weak_signals"
  | "cross_dimension";

export interface DiscoverySignal {
  kind: string;
  label: string;
  weight: number;
  evidenceIds?: string[];
}

export interface DiscoveredAssociation {
  id: string;
  novelty: DiscoveryNovelty;
  label: string;
  bridge: string;
  indicatorIds: string[];
  supportingEvidenceIds: string[];
  discoverySignals: DiscoverySignal[];
  /** 0..1 — higher = more independent corroboration. */
  discoveryScore: number;
  /** Ordered indicator ids for graph-path discoveries. */
  path?: string[];
}

interface GraphEdge {
  from: string;
  to: string;
  kind: string;
  label: string;
  evidenceIds: string[];
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function hoursBetween(a: string, b: string): number {
  return Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 3_600_000;
}

function mitreOverlap(a: Indicator, b: Indicator): string[] {
  const setB = new Set(b.mitreTechniques ?? []);
  return (a.mitreTechniques ?? []).filter((t) => setB.has(t));
}

function sharedThreatGroups(a: Indicator, b: Indicator): boolean {
  return a.threatGroupIds.some((g) => b.threatGroupIds.includes(g));
}

function sharedCampaigns(a: Indicator, b: Indicator): string[] {
  return a.campaignIds.filter((c) => b.campaignIds.includes(c));
}

function complementaryTypes(a: Indicator, b: Indicator): boolean {
  const types = new Set([a.type, b.type]);
  return (
    (types.has("ip") && types.has("domain")) ||
    (types.has("domain") && types.has("url")) ||
    (types.has("hash_sha256") && (types.has("ip") || types.has("domain")))
  );
}

/** Build an undirected association graph from vendor-shaped evidence. */
export function buildAssociationGraph(
  indicators: Indicator[],
  evidence: Evidence[]
): { edges: GraphEdge[]; adjacency: Map<string, GraphEdge[]> } {
  const idSet = new Set(indicators.map((i) => i.id));
  const edges: GraphEdge[] = [];
  const adjacency = new Map<string, GraphEdge[]>();

  const addEdge = (edge: GraphEdge) => {
    edges.push(edge);
    const listA = adjacency.get(edge.from) ?? [];
    listA.push(edge);
    adjacency.set(edge.from, listA);
    const listB = adjacency.get(edge.to) ?? [];
    listB.push({ ...edge, from: edge.to, to: edge.from });
    adjacency.set(edge.to, listB);
  };

  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    if (ev.isTransitive && ev.bridgingEntityId && idSet.has(ev.subjectId) && idSet.has(ev.bridgingEntityId)) {
      addEdge({
        from: ev.subjectId,
        to: ev.bridgingEntityId,
        kind: "transitive_artifact",
        label: ev.claimValue.split(".")[0] ?? "shared infrastructure artifact",
        evidenceIds: [ev.id],
      });
    }
  }

  for (const group of groupByBridgeKey(indicators, evidence)) {
    const ids = group.indicatorIds;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        addEdge({
          from: ids[i]!,
          to: ids[j]!,
          kind: group.bridgeKind,
          label: group.label,
          evidenceIds: [...group.evidenceIds],
        });
      }
    }
  }

  return { edges, adjacency };
}

/** Pairs linked only through an intermediary — different labels, same operation. */
export function discoverHiddenGraphPaths(
  indicators: Indicator[],
  evidence: Evidence[],
  opts?: { maxHops?: number }
): DiscoveredAssociation[] {
  const maxHops = opts?.maxHops ?? 3;
  const byId = new Map(indicators.map((i) => [i.id, i]));
  const { adjacency } = buildAssociationGraph(indicators, evidence);
  const directPairs = new Set<string>();

  for (const [id, neighbors] of adjacency) {
    for (const n of neighbors) {
      directPairs.add(pairKey(id, n.to));
    }
  }

  const discoveries: DiscoveredAssociation[] = [];
  const seenPairs = new Set<string>();

  for (const origin of indicators) {
    const visited = new Map<string, { prev?: string; edge?: GraphEdge; depth: number }>();
    const queue: string[] = [origin.id];
    visited.set(origin.id, { depth: 0 });

    while (queue.length > 0) {
      const current = queue.shift()!;
      const depth = visited.get(current)!.depth;
      if (depth >= maxHops) continue;

      for (const edge of adjacency.get(current) ?? []) {
        if (visited.has(edge.to)) continue;
        visited.set(edge.to, { prev: current, edge, depth: depth + 1 });
        queue.push(edge.to);
      }
    }

    for (const target of indicators) {
      if (target.id === origin.id) continue;
      const pk = pairKey(origin.id, target.id);
      if (directPairs.has(pk) || seenPairs.has(pk)) continue;
      if (sharedThreatGroups(origin, target)) continue;

      const path = reconstructPath(origin.id, target.id, visited);
      if (!path || path.length < 3) continue;

      const pathEdges: GraphEdge[] = [];
      for (let i = 0; i < path.length - 1; i++) {
        const step = findEdge(adjacency, path[i]!, path[i + 1]!);
        if (step) pathEdges.push(step);
      }
      if (pathEdges.length === 0) continue;

      const evidenceIds = [...new Set(pathEdges.flatMap((e) => e.evidenceIds))];
      const signals: DiscoverySignal[] = pathEdges.map((e) => ({
        kind: e.kind,
        label: e.label,
        weight: 1 / pathEdges.length,
        evidenceIds: e.evidenceIds,
      }));

      const intermediaries = path.slice(1, -1).map((id) => byId.get(id)?.value ?? id);
      discoveries.push({
        id: `disc_path_${hashStr(pk)}`,
        novelty: "graph_path",
        label: `Hidden link · ${origin.type} ↔ ${target.type}`,
        bridge: `${path.length - 1}-hop path via ${intermediaries.join(" → ")} — no shared threat-group tag`,
        indicatorIds: [...new Set(path)],
        supportingEvidenceIds: evidenceIds,
        discoverySignals: signals,
        discoveryScore: Math.min(0.95, 0.55 + pathEdges.length * 0.12),
        path,
      });
      seenPairs.add(pk);
    }
  }

  return discoveries;
}

function reconstructPath(
  start: string,
  end: string,
  visited: Map<string, { prev?: string; depth: number }>
): string[] | null {
  if (!visited.has(end)) return null;
  const path: string[] = [end];
  let cur: string | undefined = end;
  while (cur && cur !== start) {
    cur = visited.get(cur)?.prev;
    if (cur) path.unshift(cur);
  }
  return path[0] === start ? path : null;
}

function findEdge(adjacency: Map<string, GraphEdge[]>, a: string, b: string): GraphEdge | undefined {
  return adjacency.get(a)?.find((e) => e.to === b);
}

/** Same campaign spanning multiple indicator types in a tight window — kill-chain shape. */
export function discoverCampaignChoreography(indicators: Indicator[]): DiscoveredAssociation[] {
  const byCampaign = new Map<string, Indicator[]>();
  for (const ind of indicators) {
    for (const camp of ind.campaignIds) {
      const list = byCampaign.get(camp) ?? [];
      list.push(ind);
      byCampaign.set(camp, list);
    }
  }

  const out: DiscoveredAssociation[] = [];
  for (const [campaignId, members] of byCampaign) {
    if (members.length < 2) continue;
    const types = new Set(members.map((m) => m.type));
    if (types.size < 2) continue;

    const sorted = [...members].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const spanH = hoursBetween(sorted[0]!.createdAt, sorted[sorted.length - 1]!.createdAt);
    if (spanH > 24 * 14) continue;

    out.push({
      id: `disc_camp_${hashStr(campaignId)}`,
      novelty: "campaign_choreography",
      label: `Campaign wave · ${types.size} artifact types`,
      bridge: `${members.length} indicators across ${[...types].join(", ")} inside ${Math.round(spanH)}h — coordinated operation shape`,
      indicatorIds: members.map((m) => m.id),
      supportingEvidenceIds: [],
      discoverySignals: [
        {
          kind: "shared_campaign",
          label: `Shared campaign ${campaignId}`,
          weight: 0.45,
        },
        {
          kind: "multi_type",
          label: `${types.size} indicator types in one wave`,
          weight: 0.35,
        },
        {
          kind: "temporal_burst",
          label: `Observed within ${Math.round(spanH)} hours`,
          weight: 0.2,
        },
      ],
      discoveryScore: Math.min(0.92, 0.5 + types.size * 0.15),
    });
  }
  return out;
}

/** Several weak signals align — none alone would surface in a feed dashboard. */
export function discoverCompositeWeakSignals(
  indicators: Indicator[],
  evidence: Evidence[],
  directPairs: Set<string>
): DiscoveredAssociation[] {
  const out: DiscoveredAssociation[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < indicators.length; i++) {
    for (let j = i + 1; j < indicators.length; j++) {
      const a = indicators[i]!;
      const b = indicators[j]!;
      const pk = pairKey(a.id, b.id);
      if (directPairs.has(pk) || seen.has(pk)) continue;
      if (sharedThreatGroups(a, b)) continue;

      const signals: DiscoverySignal[] = [];
      let score = 0;

      const techniques = mitreOverlap(a, b);
      if (techniques.length > 0) {
        signals.push({
          kind: "mitre_overlap",
          label: `Shared techniques: ${techniques.join(", ")}`,
          weight: 0.25,
        });
        score += 0.22;
      }

      const spanH = hoursBetween(a.createdAt, b.createdAt);
      if (spanH <= 96) {
        signals.push({
          kind: "temporal_proximity",
          label: `Observed ${Math.round(spanH)}h apart`,
          weight: 0.2,
        });
        score += 0.18;
      }

      if (complementaryTypes(a, b)) {
        signals.push({
          kind: "kill_chain_types",
          label: `Complementary types: ${a.type} + ${b.type}`,
          weight: 0.25,
        });
        score += 0.2;
      }

      const tagOverlap = a.tags.filter((t) => b.tags.includes(t));
      if (tagOverlap.length > 0) {
        signals.push({
          kind: "tag_overlap",
          label: `Shared tags: ${tagOverlap.join(", ")}`,
          weight: 0.15,
        });
        score += 0.12;
      }

      const campaigns = sharedCampaigns(a, b);
      if (campaigns.length > 0) {
        signals.push({
          kind: "shared_campaign",
          label: `Shared campaign ${campaigns[0]}`,
          weight: 0.2,
        });
        score += 0.15;
      }

      if (a.activityClass === b.activityClass && a.activityClass !== "unknown") {
        signals.push({
          kind: "activity_class",
          label: `Same activity: ${a.activityClass.replace(/_/g, " ")}`,
          weight: 0.15,
        });
        score += 0.1;
      }

      if (signals.length < 2 || score < 0.35) continue;

      const relatedEvidence = evidence.filter(
        (ev) =>
          ev.subjectKind === "indicator" &&
          (ev.subjectId === a.id || ev.subjectId === b.id)
      );

      out.push({
        id: `disc_comp_${hashStr(pk)}`,
        novelty: "composite_weak_signals",
        label: `Emergent pair · ${a.type} + ${b.type}`,
        bridge: `${signals.length} weak signals align — no shared infra fingerprint or threat-group tag`,
        indicatorIds: [a.id, b.id],
        supportingEvidenceIds: relatedEvidence.slice(0, 6).map((e) => e.id),
        discoverySignals: signals,
        discoveryScore: Math.min(0.88, score),
      });
      seen.add(pk);
    }
  }
  return out;
}

/** Independent source dimensions report on the same indicator in a tight window. */
export function discoverCrossDimensionConvergence(
  indicators: Indicator[],
  evidence: Evidence[],
  sources: Record<string, Source>
): DiscoveredAssociation[] {
  const bySubject = new Map<string, Evidence[]>();
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    const list = bySubject.get(ev.subjectId) ?? [];
    list.push(ev);
    bySubject.set(ev.subjectId, list);
  }

  const out: DiscoveredAssociation[] = [];

  for (const ind of indicators) {
    const rows = bySubject.get(ind.id) ?? [];
    const dimensions = new Map<string, { sourceName: string; evidenceId: string; at: string }>();

    for (const ev of rows) {
      const src = sources[ev.sourceId];
      if (!src || src.reliability < 0.65) continue;
      const dim = src.independentDimension;
      if (dimensions.has(dim)) continue;
      dimensions.set(dim, {
        sourceName: src.name,
        evidenceId: ev.id,
        at: ev.observedAt,
      });
    }

    if (dimensions.size < 3) continue;

    const times = [...dimensions.values()].map((d) => new Date(d.at).getTime());
    const spanH = (Math.max(...times) - Math.min(...times)) / 3_600_000;
    if (spanH > 24 * 7) continue;

    const names = [...dimensions.values()].map((d) => d.sourceName);
    out.push({
      id: `disc_dim_${hashStr(ind.id)}`,
      novelty: "cross_dimension",
      label: `Multi-source convergence · ${ind.value.slice(0, 24)}${ind.value.length > 24 ? "…" : ""}`,
      bridge: `${dimensions.size} independent dimensions corroborated within ${Math.round(spanH)}h — ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` +${names.length - 3}` : ""}`,
      indicatorIds: [ind.id],
      supportingEvidenceIds: [...dimensions.values()].map((d) => d.evidenceId),
      discoverySignals: [...dimensions.entries()].map(([dim, d]) => ({
        kind: "independent_dimension",
        label: `${dim} · ${d.sourceName}`,
        weight: 1 / dimensions.size,
        evidenceIds: [d.evidenceId],
      })),
      discoveryScore: Math.min(0.9, 0.45 + dimensions.size * 0.1),
    });
  }

  return out;
}

export function discoverAssociations(
  indicators: Indicator[],
  evidence: Evidence[],
  sources: Record<string, Source>
): DiscoveredAssociation[] {
  const { adjacency } = buildAssociationGraph(indicators, evidence);
  const directPairs = new Set<string>();
  for (const [id, neighbors] of adjacency) {
    for (const n of neighbors) directPairs.add(pairKey(id, n.to));
  }

  const all = [
    ...discoverHiddenGraphPaths(indicators, evidence),
    ...discoverCampaignChoreography(indicators),
    ...discoverCompositeWeakSignals(indicators, evidence, directPairs),
    ...discoverCrossDimensionConvergence(indicators, evidence, sources),
  ];

  return all.sort((a, b) => b.discoveryScore - a.discoveryScore);
}
