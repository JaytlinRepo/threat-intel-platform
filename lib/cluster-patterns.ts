// Shared pattern checks — clusters require inspectable overlap (actor, campaign,
// technique, tag, infra) combined with activity, not indicator type alone.

import type { ClusterDimension, Indicator } from "./types";

const TIME_DIMENSIONS = new Set<ClusterDimension>(["within_7_days", "within_30_days"]);

/** Dimensions that encode a real association pattern (not IOC shape). */
export const PATTERN_CLUSTER_DIMENSIONS = new Set<ClusterDimension>([
  "shared_threat_group",
  "shared_campaign",
  "shared_mitre_technique",
  "shared_tag",
  "shared_tls_cert_template",
  "shared_passive_dns_pool",
  "shared_whois_registrar",
  "shared_ja3_profile",
  "shared_source_high_reliability",
]);

/** Activity / environment context — meaningful only when paired. */
export const ACTIVITY_CONTEXT_DIMENSIONS = new Set<ClusterDimension>([
  "shared_activity_class",
  "internal_observation",
]);

export type SharedPatternKind = "threat_group" | "campaign" | "technique" | "tag";

export interface SharedPattern {
  kind: SharedPatternKind;
  id: string;
  label: string;
}

export function substantiveDimensions(dimensions: ClusterDimension[]): ClusterDimension[] {
  return dimensions.filter((d) => !TIME_DIMENSIONS.has(d));
}

/** Custom rules need a pattern dimension, or two activity/context dimensions together. */
export function hasMeaningfulClusterGrouping(dimensions: ClusterDimension[]): boolean {
  const substantive = substantiveDimensions(dimensions);
  if (substantive.length === 0) return false;
  if (substantive.some((d) => PATTERN_CLUSTER_DIMENSIONS.has(d))) return true;
  return substantive.filter((d) => ACTIVITY_CONTEXT_DIMENSIONS.has(d)).length >= 2;
}

function commonAcrossAll<T>(items: Indicator[], pick: (i: Indicator) => T[]): T | undefined {
  if (items.length === 0) return undefined;
  const [first, ...rest] = items;
  for (const value of pick(first!)) {
    if (rest.every((item) => pick(item).includes(value))) return value;
  }
  return undefined;
}

/** Pattern shared by every member — used for auto behavioral cohorts. */
export function sharedPatternAcrossIndicators(items: Indicator[]): SharedPattern | null {
  if (items.length < 2) return null;

  const tg = commonAcrossAll(items, (i) => i.threatGroupIds);
  if (tg) return { kind: "threat_group", id: tg, label: tg };

  const camp = commonAcrossAll(items, (i) => i.campaignIds);
  if (camp) return { kind: "campaign", id: camp, label: camp };

  const tech = commonAcrossAll(items, (i) => i.mitreTechniques ?? []);
  if (tech) return { kind: "technique", id: tech, label: tech };

  const tag = commonAcrossAll(items, (i) => i.tags);
  if (tag) return { kind: "tag", id: tag, label: tag };

  return null;
}

export function patternKindLabel(kind: SharedPatternKind): string {
  switch (kind) {
    case "threat_group":
      return "threat actor";
    case "campaign":
      return "campaign";
    case "technique":
      return "MITRE technique";
    case "tag":
      return "tag";
  }
}
