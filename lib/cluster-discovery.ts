// Association discovery — surfaces links a data scientist would graph-mine but
// analysts miss when viewing indicators in isolation. Uses the same mock vendor /
// SIEM evidence shapes production will ingest (Mandiant, RF, passive DNS, etc.).
// Every discovery is inspectable: scored signals + evidence ids, not a black box.

import {
  extractIndicatorBridgeKeys,
  groupByBridgeKey,
  hashStr,
} from "./cluster-bridges";
import { knownInfrastructure } from "./special-use-classification";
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
  const setB = new Set(
    (b.mitreTechniques ?? []).filter((t) => !WEAK_SIGNAL_IGNORED_MITRE.has(t.toUpperCase()))
  );
  return (a.mitreTechniques ?? []).filter(
    (t) => !WEAK_SIGNAL_IGNORED_MITRE.has(t.toUpperCase()) && setB.has(t)
  );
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
        bridge: `${path.length - 1}-hop path via ${intermediaries.join(" → ")} — no shared threat-actor tag`,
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

// Signals that carry real linking meaning on their own. A pair joined only by
// generic signals (different types, close timing, same activity) is ubiquitous
// noise — it only counts once it corroborates into a larger component.
const SUBSTANTIVE_SIGNAL_KINDS = new Set(["mitre_overlap", "shared_campaign", "tag_overlap"]);

/**
 * Tags that must not form weak-signal clusters. Includes:
 * - Platform provenance stamped on every promote/ingest
 * - Commodity AbuseIPDB / scanner categories that appear as collateral on
 *   shared infra (resolvers, CDNs) and on real scanners alike
 * - Generic noise / hosting labels
 */
export const WEAK_SIGNAL_IGNORED_TAGS = new Set([
  "from-vendor-cache",
  "lookup-promoted",
  "corpus-hit",
  "internet-noise",
  "commercial",
  "whitelisted",
  "content-delivery-network",
  "data-center-web-hosting-transit",
  "port-scan",
  "brute-force",
  "web-app-attack",
  "bad-web-bot",
  "hacking",
  "ssh",
  "sql-injection",
  "web-spam",
  "email-spam",
  "phishing",
]);

/**
 * Commodity ATT&CK IDs stamped from AbuseIPDB / scanner category maps.
 * Shared across unrelated internet-noise hosts; must not alone (or with
 * ignored tags) glue Tor exits to public resolvers.
 */
export const WEAK_SIGNAL_IGNORED_MITRE = new Set([
  "T1046",
  "T1110",
  "T1110.001",
  "T1110.003",
  "T1110.004",
  "T1595",
  "T1595.001",
  "T1595.002",
]);

/** Tags that can substantiate a weak-signal link between indicators. */
export function linkingTagsForWeakSignals(tags: string[]): string[] {
  return tags.filter((tag) => !WEAK_SIGNAL_IGNORED_TAGS.has(tag.toLowerCase()));
}

/**
 * Public resolvers / NTP / captive-portal hosts must not enter emergent
 * weak-signal clusters — they share commodity abuse tags and batch timing
 * with everything else but are not adversary infrastructure.
 */
export function isWeakSignalClusterIneligible(indicator: Indicator): boolean {
  return knownInfrastructure(indicator.type, indicator.value) != null;
}

function earliestEvidenceObservedAt(
  indicatorId: string,
  evidence: Evidence[]
): string | null {
  let earliest: string | null = null;
  for (const row of evidence) {
    if (row.subjectKind !== "indicator" || row.subjectId !== indicatorId) continue;
    if (!earliest || row.observedAt < earliest) earliest = row.observedAt;
  }
  return earliest;
}

const SIGNAL_PHRASE: Record<string, string> = {
  mitre_overlap: "shared ATT&CK techniques",
  shared_campaign: "a shared campaign",
  tag_overlap: "shared tags",
  temporal_proximity: "tight timing",
  kill_chain_types: "complementary types",
  activity_class: "the same activity class",
};

interface WeakEdge {
  a: string;
  b: string;
  score: number;
  signals: DiscoverySignal[];
  substantive: boolean;
}

/** Score a candidate pair on weak, individually-unremarkable signals. Returns an
 *  edge when the pair clears the bar, else null. */
function scoreWeakPair(
  a: Indicator,
  b: Indicator,
  evidence: Evidence[]
): Omit<WeakEdge, "a" | "b"> | null {
  if (sharedThreatGroups(a, b)) return null;
  if (isWeakSignalClusterIneligible(a) || isWeakSignalClusterIneligible(b)) {
    return null;
  }

  const signals: DiscoverySignal[] = [];
  let score = 0;

  const techniques = mitreOverlap(a, b);
  if (techniques.length > 0) {
    signals.push({ kind: "mitre_overlap", label: `Shared techniques: ${techniques.join(", ")}`, weight: 0.25 });
    score += 0.22;
  }
  // Evidence observation time — not createdAt. Batch promote/ingest stamps the
  // same createdAt on every IOC and must not look like coordinated activity.
  const aObserved = earliestEvidenceObservedAt(a.id, evidence);
  const bObserved = earliestEvidenceObservedAt(b.id, evidence);
  if (aObserved && bObserved) {
    const spanH = hoursBetween(aObserved, bObserved);
    if (spanH <= 96) {
      signals.push({
        kind: "temporal_proximity",
        label: `Observed ${Math.round(spanH)}h apart`,
        weight: 0.2,
      });
      score += 0.18;
    }
  }
  if (complementaryTypes(a, b)) {
    signals.push({ kind: "kill_chain_types", label: `Complementary types: ${a.type} + ${b.type}`, weight: 0.25 });
    score += 0.2;
  }
  const tagOverlap = linkingTagsForWeakSignals(a.tags).filter((t) =>
    linkingTagsForWeakSignals(b.tags).includes(t)
  );
  if (tagOverlap.length > 0) {
    signals.push({ kind: "tag_overlap", label: `Shared tags: ${tagOverlap.join(", ")}`, weight: 0.15 });
    score += 0.12;
  }
  const campaigns = sharedCampaigns(a, b);
  if (campaigns.length > 0) {
    signals.push({ kind: "shared_campaign", label: `Shared campaign ${campaigns[0]}`, weight: 0.2 });
    score += 0.15;
  }
  if (a.activityClass === b.activityClass && a.activityClass !== "unknown") {
    signals.push({ kind: "activity_class", label: `Same activity: ${a.activityClass.replace(/_/g, " ")}`, weight: 0.15 });
    score += 0.1;
  }

  if (signals.length < 2 || score < 0.35) return null;
  // Require a substantive anchor (shared techniques / campaign / tags). Generic
  // signals (timing, complementary types, same activity) only corroborate — on
  // their own they transitively merge everything created the same week into one
  // meaningless hairball. With this bar, generic signals ride along as context.
  const substantive = signals.some((s) => SUBSTANTIVE_SIGNAL_KINDS.has(s.kind));
  if (!substantive) return null;
  return { score: Math.min(0.88, score), signals, substantive };
}

function dedupeSignals(signals: DiscoverySignal[]): DiscoverySignal[] {
  const seen = new Set<string>();
  const out: DiscoverySignal[] = [];
  for (const s of signals) {
    const key = `${s.kind}|${s.label}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

/** Indicator pairs that share at least one tag, MITRE technique, or campaign —
 *  the only pairs `scoreWeakPair()` can ever accept. Keyed by pairKey() so
 *  a pair sharing multiple dimensions is only scored once.
 *
 *  Per-bucket member cap: skewed tags (activity-class, "c2", "phishing") can
 *  cover thousands of indicators. Without a cap, one such bucket alone is
 *  still O(k²). Members beyond the cap remain discoverable via narrower
 *  buckets (specific MITRE / campaign / less-common tags). See decisions.md
 *  §36 for the analytical tradeoff. */
export const WEAK_SIGNAL_BUCKET_MEMBER_CAP = 64;

function cappedBucketMemberIndexes(
  memberIndexes: number[],
  indicators: Indicator[],
  cap: number
): number[] {
  if (memberIndexes.length <= cap) return memberIndexes;
  // Deterministic: lowest indicator ids keep the densest cross-links stable
  // across runs instead of depending on inventory insertion order.
  return [...memberIndexes]
    .sort((left, right) => {
      const a = indicators[left]!.id;
      const b = indicators[right]!.id;
      return a < b ? -1 : a > b ? 1 : 0;
    })
    .slice(0, cap);
}

/** Exported for unit tests of the bucket-cap bound. */
export function candidateWeakPairsByBucket(
  indicators: Indicator[]
): Map<string, [Indicator, Indicator]> {
  const bucketByKey = new Map<string, number[]>();
  const addToBucket = (bucketKey: string, index: number) => {
    const bucket = bucketByKey.get(bucketKey);
    if (bucket) bucket.push(index);
    else bucketByKey.set(bucketKey, [index]);
  };

  indicators.forEach((indicator, index) => {
    if (isWeakSignalClusterIneligible(indicator)) return;
    for (const tag of linkingTagsForWeakSignals(indicator.tags)) {
      addToBucket(`tag:${tag}`, index);
    }
    for (const technique of indicator.mitreTechniques ?? []) {
      if (WEAK_SIGNAL_IGNORED_MITRE.has(technique.toUpperCase())) continue;
      addToBucket(`mitre:${technique}`, index);
    }
    for (const campaignId of indicator.campaignIds) {
      addToBucket(`campaign:${campaignId}`, index);
    }
  });

  const candidatePairs = new Map<string, [Indicator, Indicator]>();
  for (const memberIndexes of bucketByKey.values()) {
    if (memberIndexes.length < 2) continue;
    const capped = cappedBucketMemberIndexes(
      memberIndexes,
      indicators,
      WEAK_SIGNAL_BUCKET_MEMBER_CAP
    );
    for (let i = 0; i < capped.length; i++) {
      for (let j = i + 1; j < capped.length; j++) {
        const a = indicators[capped[i]!]!;
        const b = indicators[capped[j]!]!;
        const key = pairKey(a.id, b.id);
        if (!candidatePairs.has(key)) candidatePairs.set(key, [a, b]);
      }
    }
  }
  return candidatePairs;
}

/**
 * Several weak signals align — none alone would surface in a feed dashboard.
 * Overlapping links are merged into connected components, so the output is real
 * multi-indicator clusters instead of a combinatorial spray of pairs. An
 * isolated pair only survives when it's substantively linked (shared techniques,
 * campaign, or tags); anything that corroborates into 3+ indicators is kept as an
 * emerging cluster.
 */
export function discoverCompositeWeakSignals(
  indicators: Indicator[],
  evidence: Evidence[],
  directPairs: Set<string>
): DiscoveredAssociation[] {
  // 1) Build weak-signal edges, but only score pairs that could possibly pass:
  // scoreWeakPair() always requires a substantive anchor (shared MITRE
  // technique, campaign, or tag — see SUBSTANTIVE_SIGNAL_KINDS), so a pair
  // that shares none of those three can never qualify. Bucketing by them
  // first turns the all-pairs scan into per-bucket scans, which is far
  // cheaper than O(n²) once indicators spread across many distinct tags,
  // techniques, and campaigns.
  const candidatePairs = candidateWeakPairsByBucket(indicators);
  const edges: WeakEdge[] = [];
  for (const [a, b] of candidatePairs.values()) {
    if (directPairs.has(pairKey(a.id, b.id))) continue;
    const scored = scoreWeakPair(a, b, evidence);
    if (scored) edges.push({ a: a.id, b: b.id, ...scored });
  }
  if (edges.length === 0) return [];

  // 2) Union-find → connected components over the edge graph.
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while ((parent.get(r) ?? r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  const union = (x: string, y: string) => {
    parent.set(x, parent.get(x) ?? x);
    parent.set(y, parent.get(y) ?? y);
    const rx = find(x);
    const ry = find(y);
    if (rx !== ry) parent.set(rx, ry);
  };
  for (const e of edges) union(e.a, e.b);

  const componentMembers = new Map<string, Set<string>>();
  const componentEdges = new Map<string, WeakEdge[]>();
  for (const e of edges) {
    const root = find(e.a);
    if (!componentMembers.has(root)) componentMembers.set(root, new Set());
    if (!componentEdges.has(root)) componentEdges.set(root, []);
    componentMembers.get(root)!.add(e.a);
    componentMembers.get(root)!.add(e.b);
    componentEdges.get(root)!.push(e);
  }

  // 3) Emit one cluster per meaningful component.
  const byId = new Map(indicators.map((i) => [i.id, i]));
  const out: DiscoveredAssociation[] = [];
  for (const [root, memberSet] of componentMembers) {
    const members = [...memberSet].sort();
    const compEdges = componentEdges.get(root)!;
    const substantive = compEdges.some((e) => e.substantive);
    if (members.length < 3 && !substantive) continue;

    const kindCounts = new Map<string, number>();
    const allSignals: DiscoverySignal[] = [];
    for (const e of compEdges) {
      for (const s of e.signals) {
        kindCounts.set(s.kind, (kindCounts.get(s.kind) ?? 0) + 1);
        allSignals.push(s);
      }
    }
    const topKinds = [...kindCounts.entries()]
      .sort((x, y) => y[1] - x[1])
      .slice(0, 3)
      .map(([k]) => SIGNAL_PHRASE[k] ?? k);

    const avgScore = compEdges.reduce((s, e) => s + e.score, 0) / compEdges.length;
    const discoveryScore = Math.min(0.92, avgScore + 0.04 * Math.max(0, members.length - 2));

    const relatedEvidence = evidence.filter(
      (ev) => ev.subjectKind === "indicator" && memberSet.has(ev.subjectId)
    );

    const isPair = members.length === 2;
    const label = isPair
      ? `Emergent pair · ${byId.get(members[0]!)?.type ?? "?"} + ${byId.get(members[1]!)?.type ?? "?"}`
      : `Emerging cluster · ${members.length} indicators`;
    // NB: the cluster row renders "Linked by {bridge}", so don't prefix it here.
    const bridge = isPair
      ? topKinds.join(" + ")
      : `${members.length} indicators interlinked by ${topKinds.join(" + ")}`;

    out.push({
      id: `disc_comp_${hashStr(members.join("|"))}`,
      novelty: "composite_weak_signals",
      label,
      bridge,
      indicatorIds: members,
      supportingEvidenceIds: relatedEvidence.slice(0, 8).map((e) => e.id),
      discoverySignals: dedupeSignals(allSignals).slice(0, 6),
      discoveryScore,
    });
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
