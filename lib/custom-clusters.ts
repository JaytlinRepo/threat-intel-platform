// User-defined cluster rules — analysts pick dimension combinations from a
// catalog; clusters materialize at render time from tenant indicator data.

import { extractIndicatorBridgeKeys, hashStr } from "./cluster-bridges";
import {
  hasMeaningfulClusterGrouping,
  substantiveDimensions,
} from "./cluster-patterns";
import type { ComputedCluster } from "./clusters";
import type {
  ClusterDefinition,
  ClusterDimension,
  Evidence,
  Indicator,
  Source,
} from "./types";

export interface ClusterDimensionOption {
  value: ClusterDimension;
  label: string;
  description: string;
  group: "Attribution" | "Behavior" | "Infrastructure" | "Evidence" | "Time";
}

export const CLUSTER_DIMENSION_OPTIONS: ClusterDimensionOption[] = [
  {
    value: "shared_threat_group",
    label: "Shared threat actor",
    description: "Same attributed actor tag",
    group: "Attribution",
  },
  {
    value: "shared_campaign",
    label: "Shared campaign",
    description: "Same campaign association",
    group: "Attribution",
  },
  {
    value: "shared_activity_class",
    label: "Shared activity class",
    description: "Same activity class (C2, phishing, etc.) — pair with a pattern dimension",
    group: "Behavior",
  },
  {
    value: "shared_mitre_technique",
    label: "Shared MITRE technique",
    description: "Overlapping ATT&CK technique id",
    group: "Behavior",
  },
  {
    value: "shared_tag",
    label: "Shared tag",
    description: "At least one common indicator tag",
    group: "Behavior",
  },
  {
    value: "internal_observation",
    label: "Internal observation",
    description: "Seen inside your environment — pair with activity or a pattern dimension",
    group: "Behavior",
  },
  {
    value: "shared_source_high_reliability",
    label: "Shared high-reliability source",
    description: "Same feed or internal source (≥70% reliability)",
    group: "Evidence",
  },
  {
    value: "shared_tls_cert_template",
    label: "Shared TLS cert template",
    description: "TLS observation with matching cert CN template",
    group: "Infrastructure",
  },
  {
    value: "shared_passive_dns_pool",
    label: "Shared passive DNS pool",
    description: "Vendor passive DNS pool id from evidence",
    group: "Infrastructure",
  },
  {
    value: "shared_whois_registrar",
    label: "Shared WHOIS registrar",
    description: "Domain registered via same registrar",
    group: "Infrastructure",
  },
  {
    value: "shared_ja3_profile",
    label: "Shared JA3 profile",
    description: "Network telemetry JA3 fingerprint match",
    group: "Infrastructure",
  },
  {
    value: "within_7_days",
    label: "Within 7 days",
    description: "All members observed inside a 7-day window",
    group: "Time",
  },
  {
    value: "within_30_days",
    label: "Within 30 days",
    description: "All members observed inside a 30-day window",
    group: "Time",
  },
];

const TIME_DIMENSIONS = new Set<ClusterDimension>(["within_7_days", "within_30_days"]);

export function dimensionLabel(dim: ClusterDimension): string {
  return CLUSTER_DIMENSION_OPTIONS.find((o) => o.value === dim)?.label ?? dim;
}

export { substantiveDimensions } from "./cluster-patterns";

export function validateClusterDefinition(
  def: Pick<ClusterDefinition, "name" | "dimensions">
): string | null {
  if (!def.name.trim()) return "Name is required.";
  const substantive = substantiveDimensions(def.dimensions);
  if (substantive.length === 0) {
    return "Pick at least one grouping dimension (not time-only).";
  }
  if (!hasMeaningfulClusterGrouping(def.dimensions)) {
    return "Combine activity or environment signals with a pattern dimension (actor, campaign, technique, tag, or infrastructure).";
  }
  const seen = new Set<ClusterDimension>();
  for (const d of def.dimensions) {
    if (seen.has(d)) return "Duplicate dimensions are not allowed.";
    seen.add(d);
  }
  return null;
}

function timeWindowDays(def: ClusterDefinition): number | null {
  if (def.dimensions.includes("within_7_days")) return 7;
  if (def.dimensions.includes("within_30_days")) return 30;
  return null;
}

function highReliabilitySources(
  indicatorId: string,
  evidence: Evidence[],
  sources: Record<string, Source>
): string[] {
  const ids = new Set<string>();
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator" || ev.subjectId !== indicatorId) continue;
    if ((sources[ev.sourceId]?.reliability ?? 0) < 0.7) continue;
    ids.add(ev.sourceId);
  }
  return [...ids].sort();
}

function bridgeKeysForIndicator(
  indicator: Indicator,
  evidence: Evidence[],
  kind: ClusterDimension
): string[] {
  const subjectEvidence = evidence.filter(
    (e) => e.subjectKind === "indicator" && e.subjectId === indicator.id
  );
  const keys = extractIndicatorBridgeKeys(indicator, subjectEvidence);
  switch (kind) {
    case "shared_tls_cert_template":
      return keys.filter((k) => k.kind === "tls_cert_template").map((k) => k.key);
    case "shared_passive_dns_pool":
      return keys.filter((k) => k.kind === "passive_dns_pool").map((k) => k.key);
    case "shared_whois_registrar":
      return keys.filter((k) => k.kind === "whois_registrant").map((k) => k.key);
    case "shared_ja3_profile":
      return keys.filter((k) => k.kind === "tls_ja3").map((k) => k.key);
    default:
      return [];
  }
}

function valuesForDimension(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>,
  dim: ClusterDimension
): string[] {
  switch (dim) {
    case "shared_threat_group":
      return indicator.threatGroupIds.length > 0 ? [...indicator.threatGroupIds].sort() : [];
    case "shared_campaign":
      return indicator.campaignIds.length > 0 ? [...indicator.campaignIds].sort() : [];
    case "shared_activity_class":
      return indicator.activityClass !== "unknown" ? [indicator.activityClass] : [];
    case "shared_mitre_technique":
      return [...(indicator.mitreTechniques ?? [])].sort();
    case "shared_tag":
      return indicator.tags.length > 0 ? [...indicator.tags].sort() : [];
    case "internal_observation":
      return [indicator.internalObservation ? "internal" : "external"];
    case "shared_source_high_reliability":
      return highReliabilitySources(indicator.id, evidence, sources);
    case "shared_tls_cert_template":
    case "shared_passive_dns_pool":
    case "shared_whois_registrar":
    case "shared_ja3_profile":
      return bridgeKeysForIndicator(indicator, evidence, dim);
    default:
      return [];
  }
}

/** Cartesian-combine dimension values into composite grouping signatures. */
export function signaturesForIndicator(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>,
  dimensions: ClusterDimension[]
): string[] {
  const substantive = dimensions.filter((d) => !TIME_DIMENSIONS.has(d));
  if (substantive.length === 0) return [];

  let sigs: string[] = [""];
  for (const dim of substantive) {
    const values = valuesForDimension(indicator, evidence, sources, dim);
    if (values.length === 0) return [];
    const next: string[] = [];
    for (const sig of sigs) {
      for (const value of values) {
        const part = `${dim}:${value}`;
        next.push(sig ? `${sig}|${part}` : part);
      }
    }
    sigs = next;
  }
  return sigs;
}

function clusterWindowMs(items: Indicator[]): number {
  const times = items.map((i) => new Date(i.createdAt).getTime()).sort((a, b) => a - b);
  return times[times.length - 1]! - times[0]!;
}

function passesTimeWindow(items: Indicator[], windowDays: number | null): boolean {
  if (windowDays == null || items.length < 2) return true;
  return clusterWindowMs(items) <= windowDays * 24 * 3_600_000;
}

export function evaluateClusterDefinition(
  def: ClusterDefinition,
  indicators: Indicator[],
  evidence: Evidence[],
  sources: Record<string, Source>
): ComputedCluster[] {
  const error = validateClusterDefinition(def);
  if (error) return [];
  if (!hasMeaningfulClusterGrouping(def.dimensions)) return [];

  const buckets = new Map<string, Set<string>>();
  for (const indicator of indicators) {
    for (const sig of signaturesForIndicator(indicator, evidence, sources, def.dimensions)) {
      const set = buckets.get(sig) ?? new Set<string>();
      set.add(indicator.id);
      buckets.set(sig, set);
    }
  }

  const windowDays = timeWindowDays(def);
  const bridge = substantiveDimensions(def.dimensions)
    .map((d) => dimensionLabel(d))
    .join(" + ");
  const out: ComputedCluster[] = [];

  for (const [sig, memberIds] of buckets) {
    if (memberIds.size < def.minMembers) continue;
    const items = [...memberIds]
      .map((id) => indicators.find((i) => i.id === id))
      .filter((i): i is Indicator => i != null);
    if (!passesTimeWindow(items, windowDays)) continue;

    const times = items.map((i) => i.createdAt).sort();
    out.push({
      id: `cluster_custom_${def.id}_${hashStr(sig)}`,
      kind: "custom",
      bridgeType: "user_defined",
      label: def.name,
      bridge: `${bridge}${windowDays ? ` · within ${windowDays}d` : ""} · ${items.length} indicators`,
      indicatorIds: items.map((i) => i.id),
      firstSeen: times[0]!,
      lastSeen: times[times.length - 1]!,
      topSourceIds: [],
      hasInternal: items.some((i) => i.internalObservation),
      supportingEvidenceIds: [],
      customRuleId: def.id,
      customRuleName: def.name,
      customDimensions: [...def.dimensions],
    });
  }

  return out.sort((a, b) => b.indicatorIds.length - a.indicatorIds.length);
}

export function evaluateCustomClusters(
  definitions: ClusterDefinition[],
  indicators: Indicator[],
  evidence: Evidence[],
  sources: Record<string, Source>
): ComputedCluster[] {
  return definitions.flatMap((def) =>
    evaluateClusterDefinition(def, indicators, evidence, sources)
  );
}

export function previewClusterDefinition(
  def: Pick<ClusterDefinition, "dimensions" | "minMembers">,
  indicators: Indicator[],
  evidence: Evidence[],
  sources: Record<string, Source>
): { clusterCount: number; indicatorCount: number } {
  const full: ClusterDefinition = {
    id: "preview",
    name: "preview",
    dimensions: def.dimensions,
    minMembers: def.minMembers,
    createdBy: "",
    createdAt: new Date().toISOString(),
  };
  const clusters = evaluateClusterDefinition(full, indicators, evidence, sources);
  const indicatorCount = new Set(clusters.flatMap((c) => c.indicatorIds)).size;
  return { clusterCount: clusters.length, indicatorCount };
}
