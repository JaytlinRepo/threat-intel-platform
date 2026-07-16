// §13.7 — evidence-backed association clusters. Indicators group when they share
// an inspectable bridge (TLS fingerprint, cert template, transitive artifact,
// source pipeline, activity + pattern). Type-only overlap (all IPs) never clusters.

import {
  groupByBridgeKey,
  groupTransitiveArtifacts,
  hashStr,
  type BridgeKeyKind,
} from "./cluster-bridges";
import { discoverAssociations, type DiscoverySignal } from "./cluster-discovery";
import { evaluateCustomClusters } from "./custom-clusters";
import {
  patternKindLabel,
  sharedPatternAcrossIndicators,
} from "./cluster-patterns";
import type { ClusterDefinition, Indicator, Source, Evidence, ThreatGroup, ClusterDimension } from "./types";

export type ClusterKind =
  | "infrastructure"
  | "artifact"
  | "emergent"
  | "custom"
  | "attribution"
  | "behavioral"
  | "source";

export type ClusterBridgeType =
  | "infra_fingerprint"
  | "transitive_artifact"
  | "graph_path"
  | "campaign_choreography"
  | "composite_weak_signals"
  | "cross_dimension"
  | "attribution_overlap"
  | "activity_window"
  | "source_pipeline"
  | "user_defined";

export interface ComputedCluster {
  id: string;
  /** ThreatConnect-style numeric group id — always set by `computeClusters()`. */
  groupId: number;
  kind: ClusterKind;
  bridgeType: ClusterBridgeType;
  /** Short human label that the bridging signal makes obvious. */
  label: string;
  /** What attribute is the bridge — surfaced in the entity page. */
  bridge: string;
  indicatorIds: string[];
  /** Earliest/latest indicator timestamps in the cluster — the "active window". */
  firstSeen: string;
  lastSeen: string;
  /** Top contributing source IDs (for source clusters; otherwise empty). */
  topSourceIds: string[];
  /** Whether any cluster member is internally observed. */
  hasInternal: boolean;
  /** Optional threat-group attribution if the bridge involves one. */
  threatGroupId?: string;
  /** Evidence rows that justify this cluster (inspectable association). */
  supportingEvidenceIds: string[];
  /** Fine-grained bridge key kind when fingerprint-based. */
  fingerprintKind?: BridgeKeyKind;
  /** Association engine confidence (emergent clusters). */
  discoveryScore?: number;
  /** Inspectable reasoning chain for non-obvious discoveries. */
  discoverySignals?: DiscoverySignal[];
  /** Path through intermediaries (graph-path discoveries). */
  discoveryPath?: string[];
  /** User-defined rule that produced this cluster. */
  customRuleId?: string;
  customRuleName?: string;
  customDimensions?: ClusterDimension[];
}

type ClusterDraft = Omit<ComputedCluster, "groupId">;
export type { ClusterDraft };

export const CLUSTER_KIND_LABEL: Record<ClusterKind, string> = {
  infrastructure: "Infrastructure",
  artifact: "Artifact bridge",
  emergent: "Discovered",
  custom: "Custom rule",
  attribution: "Attribution",
  behavioral: "Behavioral",
  source: "Source",
};

/** Deterministic TC-style group id from the cluster's internal id. */
export function clusterGroupId(clusterId: string): number {
  const digest = parseInt(hashStr(clusterId), 36);
  return 400_000 + (digest % 600_000);
}

export function formatClusterGroupId(groupId: number): string {
  return String(groupId);
}

function clusterWindow(items: Indicator[]) {
  const times = items.map((i) => i.createdAt).sort();
  return { firstSeen: times[0]!, lastSeen: times[times.length - 1]! };
}

function membersFromIds(indicatorIds: string[], indicators: Indicator[]): Indicator[] {
  return indicatorIds
    .map((id) => indicators.find((i) => i.id === id))
    .filter((i): i is Indicator => i != null);
}

const CLUSTER_DAY_MS = 24 * 3600 * 1000;

export interface ClusterComputeOptions {
  /** Keep only clusters with a member seen within this many days — bounds the
   *  list to currently-active clusters so it doesn't grow without limit over the
   *  years. Omit for all-time. */
  activeWithinDays?: number;
  /** Clock override for tests. */
  now?: number;
}

/** Retired indicators (soft-deleted, deprecated, or past their expiry) shouldn't
 *  drive clusters — excluding them also shrinks the corpus as IOCs are retired. */
function isRetiredForClustering(i: Indicator, now: number): boolean {
  if (i.deletedAt) return true;
  if (i.state === "deprecated") return true;
  if (i.expiresAt && new Date(i.expiresAt).getTime() < now) return true;
  return false;
}

export function computeClusters(
  allIndicators: Indicator[],
  evidence: Evidence[],
  sources: Record<string, Source>,
  threatGroups: ThreatGroup[] = [],
  clusterDefinitions: ClusterDefinition[] = [],
  options: ClusterComputeOptions = {}
): ComputedCluster[] {
  const now = options.now ?? Date.now();
  const indicators = allIndicators.filter((i) => !isRetiredForClustering(i, now));
  const out: ClusterDraft[] = [];
  const groupNameById = new Map(threatGroups.map((g) => [g.id, g.canonicalName]));
  const nameFor = (gid: string) => groupNameById.get(gid) ?? gid;

  // 1) Infrastructure — shared TLS / WHOIS / hosting fingerprints from evidence
  for (const group of groupByBridgeKey(indicators, evidence)) {
    const items = membersFromIds(group.indicatorIds, indicators);
    if (items.length < 2) continue;
    const { firstSeen, lastSeen } = clusterWindow(items);
    out.push({
      id: `cluster_fp_${hashStr(group.bridgeKey)}`,
      kind: "infrastructure",
      bridgeType: "infra_fingerprint",
      label: group.label,
      bridge: `same ${group.label} on ${items.length} indicators`,
      indicatorIds: group.indicatorIds,
      firstSeen,
      lastSeen,
      topSourceIds: [],
      hasInternal: items.some((i) => i.internalObservation),
      supportingEvidenceIds: group.evidenceIds,
      fingerprintKind: group.bridgeKind,
    });
  }

  // 2) Artifact — transitive infrastructure_overlap (connected components)
  for (const group of groupTransitiveArtifacts(indicators, evidence)) {
    const items = membersFromIds(group.indicatorIds, indicators);
    if (items.length < 2) continue;
    const { firstSeen, lastSeen } = clusterWindow(items);
    out.push({
      id: `cluster_art_${hashStr(group.indicatorIds.sort().join("|"))}`,
      kind: "artifact",
      bridgeType: "transitive_artifact",
      label: "Shared infrastructure artifact",
      bridge: group.label,
      indicatorIds: group.indicatorIds,
      firstSeen,
      lastSeen,
      topSourceIds: [],
      hasInternal: items.some((i) => i.internalObservation),
      supportingEvidenceIds: group.evidenceIds,
    });
  }

  // 3) Attribution overlap — threat-group co-membership (weaker than fingerprints)
  const byGroup: Record<string, Indicator[]> = {};
  for (const i of indicators) {
    for (const gid of i.threatGroupIds) (byGroup[gid] ||= []).push(i);
  }
  for (const [gid, items] of Object.entries(byGroup)) {
    if (items.length < 2) continue;
    const groupName = nameFor(gid);
    const { firstSeen, lastSeen } = clusterWindow(items);
    out.push({
      id: `cluster_attr_${gid}`,
      kind: "attribution",
      bridgeType: "attribution_overlap",
      label: `${groupName} attribution overlap`,
      bridge: `${groupName} attributed on ${items.length} indicators — corroborate with infra fingerprints before merging`,
      indicatorIds: items.map((i) => i.id),
      firstSeen,
      lastSeen,
      topSourceIds: [],
      hasInternal: items.some((i) => i.internalObservation),
      threatGroupId: gid,
      supportingEvidenceIds: [],
    });
  }

  // 4) Behavioral cohorts — shared activity + a common pattern (not type alone)
  const byActivity: Record<string, Indicator[]> = {};
  for (const i of indicators) {
    if (i.activityClass === "unknown") continue;
    (byActivity[i.activityClass] ||= []).push(i);
  }
  const behavEmitted = new Set<string>();
  for (const [act, items] of Object.entries(byActivity)) {
    if (items.length < 3) continue;
    const sorted = [...items].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    const windowMs = 30 * 24 * 3600 * 1000;
    let windowItems: Indicator[] = [];
    for (let i = 0; i < sorted.length; i++) {
      const startT = new Date(sorted[i].createdAt).getTime();
      const group = sorted.filter(
        (s) => Math.abs(new Date(s.createdAt).getTime() - startT) <= windowMs
      );
      if (group.length >= 3 && group.length > windowItems.length) {
        windowItems = group;
      }
    }
    if (windowItems.length < 3) continue;

    const pattern = sharedPatternAcrossIndicators(windowItems);
    if (!pattern) continue;

    const clusterKey = `${act}|${pattern.kind}|${pattern.id}`;
    if (behavEmitted.has(clusterKey)) continue;
    behavEmitted.add(clusterKey);

    const { firstSeen, lastSeen } = clusterWindow(windowItems);
    out.push({
      id: `cluster_behav_${hashStr(clusterKey)}`,
      kind: "behavioral",
      bridgeType: "activity_window",
      label: `${humanActivity(act)} · shared ${patternKindLabel(pattern.kind)}`,
      bridge: `same ${humanActivity(act).toLowerCase()} activity and shared ${patternKindLabel(pattern.kind)} within 30 days`,
      indicatorIds: windowItems.map((i) => i.id),
      firstSeen,
      lastSeen,
      topSourceIds: [],
      hasInternal: windowItems.some((i) => i.internalObservation),
      supportingEvidenceIds: [],
      threatGroupId: pattern.kind === "threat_group" ? pattern.id : undefined,
    });
  }

  // 5) Source clusters — indicators with two-or-more overlapping high-reliability sources
  const indSources = new Map<string, Set<string>>();
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    if ((sources[ev.sourceId]?.reliability ?? 0) < 0.7) continue;
    const set = indSources.get(ev.subjectId) ?? new Set<string>();
    set.add(ev.sourceId);
    indSources.set(ev.subjectId, set);
  }
  const bySrcFingerprint: Record<string, string[]> = {};
  for (const [iid, set] of indSources) {
    if (set.size < 2) continue;
    const fp = [...set].sort().join("|");
    (bySrcFingerprint[fp] ||= []).push(iid);
  }
  for (const [fp, ids] of Object.entries(bySrcFingerprint)) {
    if (ids.length < 2) continue;
    const items = membersFromIds(ids, indicators);
    if (items.length < 2) continue;
    const srcNames = fp.split("|").map((s) => sources[s]?.name ?? s);
    const { firstSeen, lastSeen } = clusterWindow(items);
    out.push({
      id: `cluster_src_${hashStr(fp)}`,
      kind: "source",
      bridgeType: "source_pipeline",
      label: `Shared source set · ${srcNames.slice(0, 2).join(" + ")}${srcNames.length > 2 ? ` +${srcNames.length - 2}` : ""}`,
      bridge: `${srcNames.length} shared high-reliability sources`,
      indicatorIds: items.map((i) => i.id),
      firstSeen,
      lastSeen,
      topSourceIds: fp.split("|"),
      hasInternal: items.some((i) => i.internalObservation),
      supportingEvidenceIds: [],
    });
  }

  // 6) Emergent — graph paths, composite weak signals, campaign choreography,
  //    cross-dimension convergence (mock vendor evidence → production-shaped)
  for (const disc of discoverAssociations(indicators, evidence, sources)) {
    if (disc.novelty === "cross_dimension") continue;
    const memberIds = [...new Set(disc.indicatorIds)];
    const items = membersFromIds(memberIds, indicators);
    if (items.length < 2) continue;

    const { firstSeen, lastSeen } = clusterWindow(items);

    out.push({
      id: disc.id,
      kind: "emergent",
      bridgeType: disc.novelty,
      label: disc.label,
      bridge: disc.bridge,
      indicatorIds: memberIds,
      firstSeen,
      lastSeen,
      topSourceIds: [],
      hasInternal: items.some((i) => i.internalObservation),
      supportingEvidenceIds: disc.supportingEvidenceIds,
      discoveryScore: disc.discoveryScore,
      discoverySignals: disc.discoverySignals,
      discoveryPath: disc.path,
    });
  }

  out.push(...evaluateCustomClusters(clusterDefinitions, indicators, evidence, sources));

  const kindRank: Record<ClusterKind, number> = {
    emergent: 0,
    custom: 1,
    infrastructure: 2,
    artifact: 3,
    behavioral: 4,
    source: 5,
    attribution: 6,
  };

  const result = out
    .sort((a, b) => {
      const rank = kindRank[a.kind] - kindRank[b.kind];
      if (rank !== 0) return rank;
      const scoreA = a.discoveryScore ?? 0;
      const scoreB = b.discoveryScore ?? 0;
      if (scoreA !== scoreB) return scoreB - scoreA;
      return b.indicatorIds.length - a.indicatorIds.length;
    })
    .map((c) => ({ ...c, groupId: clusterGroupId(c.id) }));

  // Bound the list to clusters with recent activity. IDs are membership/bridge
  // hashes that don't depend on the window, so a windowed list still deep-links
  // cleanly to the (unwindowed) detail view.
  if (options.activeWithinDays == null) return result;
  const cutoff = now - options.activeWithinDays * CLUSTER_DAY_MS;
  return result.filter((c) => new Date(c.lastSeen).getTime() >= cutoff);
}

function humanActivity(activityClass: string): string {
  switch (activityClass) {
    case "c2":
      return "C2 / beaconing";
    case "phishing_infrastructure":
      return "Phishing infrastructure";
    case "credential_harvesting":
      return "Credential harvesting";
    case "malware_distribution":
      return "Malware distribution";
    case "exploit_kit":
      return "Exploit kit";
    case "lateral_movement":
      return "Lateral movement";
    case "exfiltration":
      return "Exfiltration";
    case "scanning":
      return "Scanning";
    case "ddos":
      return "DDoS";
    case "unknown":
      return "Unclassified";
    default:
      return activityClass.replace(/_/g, " ");
  }
}
