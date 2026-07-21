// STIX 2.1 bundle export — indicators + minimal identity for interoperability.

import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import type { Evidence, Indicator, Source, ThreatGroup } from "@/lib/types";

import { BRAND_NAME } from "@/lib/brand";

const PLATFORM_ID = "identity--intellescope-platform";
const PLATFORM_NAME = BRAND_NAME;

function stixId(type: string, indicatorId: string): string {
  return `${type}--${indicatorId.replace(/^ind_/, "")}`;
}

function patternForIndicator(indicator: Indicator): string {
  switch (indicator.type) {
    case "ip":
      return `[ipv4-addr:value = '${indicator.value}']`;
    case "domain":
      return `[domain-name:value = '${indicator.value}']`;
    case "url":
      return `[url:value = '${indicator.value}']`;
    case "email":
      return `[email-addr:value = '${indicator.value}']`;
    case "hash_sha256":
      return `[file:hashes.'SHA-256' = '${indicator.value}']`;
    case "hash_md5":
      return `[file:hashes.MD5 = '${indicator.value}']`;
  }
}

function indicatorStixType(indicator: Indicator): string {
  return indicator.activityClass === "malware_distribution" ? "malware" : "indicator";
}

export interface StixBundleOptions {
  indicators: Indicator[];
  evidence: Evidence[];
  sources: Record<string, Source>;
  threatGroups?: ThreatGroup[];
  /** Include deprecated indicators (default false). */
  includeDeprecated?: boolean;
}

export function indicatorsToStixBundle(options: StixBundleOptions): {
  type: "bundle";
  id: string;
  spec_version: "2.1";
  objects: Record<string, unknown>[];
} {
  const { indicators, evidence, sources, threatGroups = [], includeDeprecated = false } =
    options;

  const rows = indicators.filter(
    (i) => includeDeprecated || i.state !== "deprecated"
  );

  const objects: Record<string, unknown>[] = [
    {
      type: "identity",
      spec_version: "2.1",
      id: PLATFORM_ID,
      name: PLATFORM_NAME,
      identity_class: "organization",
      created: new Date().toISOString(),
      modified: new Date().toISOString(),
    },
  ];

  const tgById = new Map(threatGroups.map((g) => [g.id, g]));

  for (const indicator of rows) {
    const scoped = evidence.filter(
      (e) => e.subjectId === indicator.id && e.subjectKind === "indicator"
    );
    const verdict = computeIndicatorVerdict(indicator, scoped, sources);
    const stixIdValue = stixId("indicator", indicator.id);
    const labels = [...indicator.tags];
    if (indicator.isMassScanner) labels.push("mass-scanner");

    const actor = indicator.threatGroupIds
      .map((id) => tgById.get(id)?.canonicalName)
      .filter(Boolean)
      .join(", ");

    objects.push({
      type: indicatorStixType(indicator),
      spec_version: "2.1",
      id: stixIdValue,
      created: indicator.createdAt,
      modified: indicator.createdAt,
      name: `${indicator.type}:${indicator.value}`,
      description: indicator.description ?? undefined,
      pattern: patternForIndicator(indicator),
      pattern_type: "stix",
      valid_from: indicator.createdAt,
      valid_until: indicator.expiresAt,
      indicator_types: [indicator.type === "hash_sha256" || indicator.type === "hash_md5" ? "malicious-activity" : "malicious-activity"],
      labels,
      confidence: Math.round(verdict.completeness * 100),
      external_references: actor
        ? [{ source_name: "threat-actor", description: actor }]
        : undefined,
      created_by_ref: PLATFORM_ID,
      object_marking_refs: indicator.sensitivity.startsWith("TLP:")
        ? [`marking-definition--${indicator.sensitivity.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`]
        : undefined,
      x_intellescope_score: verdict.score,
      x_intellescope_activity_class: indicator.activityClass,
      x_intellescope_state: indicator.state,
    });
  }

  return {
    type: "bundle",
    id: `bundle--${Date.now()}`,
    spec_version: "2.1",
    objects,
  };
}

export function stixBundleJson(options: StixBundleOptions): string {
  return JSON.stringify(indicatorsToStixBundle(options), null, 2);
}
