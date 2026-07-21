// Pure model for the Lookup association graph — turns the current indicator plus
// its passive-DNS / co-occurrence peers into nodes + links a force graph can
// render. Serializable and framework-free so it is unit-testable and the 3D
// component stays a thin view.

import { collectRelatedIndicators, type RelatedIndicator } from "@/lib/enrichment/related-indicators";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { Bucket, IndicatorType } from "@/lib/types";

export interface AssocGraphNode {
  /** Stable id — `${type}:${value.toLowerCase()}`. */
  id: string;
  value: string;
  type: IndicatorType;
  kind: "center" | "peer";
  /** Center node only — drives its color. */
  severity?: Bucket | null;
  /** Peer node only — where the relationship came from. */
  source?: string;
  relation?: string;
  /** Optional tenant entity id (enterprise browse → open indicator overlay). */
  entityId?: string;
}

export interface AssocGraphLink {
  source: string; // node id
  target: string; // node id
  label?: string;
}

export interface AssocGraph {
  nodes: AssocGraphNode[];
  links: AssocGraphLink[];
}

export function assocNodeId(type: string, value: string): string {
  return `${type}:${value.trim().toLowerCase()}`;
}

/** "virustotal_passive_dns" → "passive DNS"; otherwise a readable source label. */
export function prettyRelationSource(source: string): string {
  if (/passive_dns/i.test(source)) return "passive DNS";
  return source.replace(/_/g, " ").replace(/\bvirustotal\b/i, "VirusTotal").trim();
}

export function buildLookupAssociationGraph(input: {
  value: string;
  indicatorType: IndicatorType;
  severity?: Bucket | null;
  enrichment?: EnrichmentResult | null;
}): AssocGraph {
  const centerId = assocNodeId(input.indicatorType, input.value);
  const nodes: AssocGraphNode[] = [
    {
      id: centerId,
      value: input.value,
      type: input.indicatorType,
      kind: "center",
      severity: input.severity ?? null,
    },
  ];
  const links: AssocGraphLink[] = [];
  const seen = new Set<string>([centerId]);

  const related = input.enrichment ? collectRelatedIndicators(input.enrichment) : [];
  for (const peer of related) {
    const id = assocNodeId(peer.type, peer.value);
    if (id === centerId) continue; // never self-link
    if (!seen.has(id)) {
      seen.add(id);
      nodes.push({
        id,
        value: peer.value,
        type: peer.type,
        kind: "peer",
        source: peer.source,
        relation: peer.relation,
      });
    }
    links.push({
      source: centerId,
      target: id,
      label: peer.relation ?? prettyRelationSource(peer.source),
    });
  }

  return { nodes, links };
}

// --- 3D scene palette -------------------------------------------------------
// A WebGL scene needs literal color values (CSS tokens can't cross into three.js),
// so this is the one sanctioned place for them. Center node reads severity; peers
// read indicator type. Kept bright for legibility on the dark graph backdrop.

// Tuned to read on the light "atom" stage while staying vivid (the lit spheres
// still give each hue plenty of 3D form).
const SEVERITY_COLOR: Record<string, string> = {
  critical: "#ef4444",
  high: "#f97316",
  medium: "#f59e0b",
  low: "#64748b",
  benign: "#22c55e",
  unknown: "#737373",
};

const TYPE_COLOR: Record<string, string> = {
  ip: "#3b82f6",
  domain: "#8b5cf6",
  url: "#06b6d4",
  hash_sha256: "#f59e0b",
  hash_md5: "#d97706",
  email: "#ec4899",
};

export function assocNodeColor(node: AssocGraphNode): string {
  if (node.kind === "center") {
    return SEVERITY_COLOR[node.severity ?? "unknown"] ?? "#e5e7eb";
  }
  return TYPE_COLOR[node.type] ?? "#9ca3af";
}

/**
 * Grow the graph in place: attach `peers` to an existing node (the one the user
 * expanded), adding only nodes/links not already present. Returns a NEW graph so
 * React state updates cleanly; `MAX_NODES` bounds runaway expansion.
 */
export const MAX_GRAPH_NODES = 60;

export function mergePeersIntoGraph(
  graph: AssocGraph,
  parent: { value: string; type: IndicatorType },
  peers: RelatedIndicator[]
): AssocGraph {
  const parentId = assocNodeId(parent.type, parent.value);
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  const linkKeys = new Set(graph.links.map((l) => `${l.source}→${l.target}`));
  const nodes = [...graph.nodes];
  const links = [...graph.links];

  for (const peer of peers) {
    if (nodes.length >= MAX_GRAPH_NODES) break;
    const id = assocNodeId(peer.type, peer.value);
    if (id === parentId) continue;
    if (!nodeById.has(id)) {
      const node: AssocGraphNode = {
        id,
        value: peer.value,
        type: peer.type,
        kind: "peer",
        source: peer.source,
        relation: peer.relation,
      };
      nodeById.set(id, node);
      nodes.push(node);
    }
    // Undirected: skip if either orientation of the edge already exists.
    if (!linkKeys.has(`${parentId}→${id}`) && !linkKeys.has(`${id}→${parentId}`)) {
      linkKeys.add(`${parentId}→${id}`);
      links.push({ source: parentId, target: id, label: peer.relation ?? prettyRelationSource(peer.source) });
    }
  }

  return { nodes, links };
}
