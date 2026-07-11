/**
 * Build a STIX 2.1 bundle from an indicator report — the machine-readable
 * artifact analysts attach to a report or push over TAXII. Pure/client-safe.
 */

import type { IndicatorReport } from "@/lib/indicator-report";
import type { IndicatorType, Sensitivity } from "@/lib/types";
import { lookupTechnique, mitreUrl } from "@/lib/mitre";

/** Standard STIX 2.1 TLP marking-definition ids. */
const TLP_MARKING: Record<string, string> = {
  red: "marking-definition--5e57c739-391a-4eb3-b6be-7d15ca92d5ed",
  amber: "marking-definition--f88d31f6-486f-44da-b317-01333bde0b82",
  green: "marking-definition--34098fce-860f-48ae-8e50-ebd3cc5e41da",
  white: "marking-definition--613f2e26-407d-48c7-9eca-b8e91df99dc9",
  clear: "marking-definition--94868c89-83c2-464b-929b-a1a8aa3c8487",
};

function tlpMarkingRef(sensitivity: Sensitivity | undefined): string | null {
  if (!sensitivity) return null;
  const key = String(sensitivity).toLowerCase().replace(/[^a-z]/g, "");
  for (const level of Object.keys(TLP_MARKING)) {
    if (key.includes(level)) return TLP_MARKING[level]!;
  }
  return null;
}

function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** STIX pattern for the indicator value by type. */
export function stixPattern(type: IndicatorType | undefined, value: string): string {
  const v = value.replace(/'/g, "\\'");
  switch (type) {
    case "ip":
      return v.includes(":") ? `[ipv6-addr:value = '${v}']` : `[ipv4-addr:value = '${v}']`;
    case "domain":
      return `[domain-name:value = '${v}']`;
    case "url":
      return `[url:value = '${v}']`;
    case "email":
      return `[email-addr:value = '${v}']`;
    case "hash_md5":
      return `[file:hashes.'MD5' = '${v}']`;
    case "hash_sha256":
      return `[file:hashes.'SHA-256' = '${v}']`;
    default:
      return `[x-intellescope:value = '${v}']`;
  }
}

export interface StixBundle {
  type: "bundle";
  id: string;
  objects: Array<Record<string, unknown>>;
}

export function buildStixBundle(report: IndicatorReport): StixBundle {
  const now = new Date().toISOString();
  const value = report.indicatorValue ?? "";
  const objects: Array<Record<string, unknown>> = [];
  const markingRef = tlpMarkingRef(report.reportSensitivity);
  const markingRefs = markingRef ? [markingRef] : [];

  const indicatorId = `indicator--${uuid()}`;
  objects.push({
    type: "indicator",
    spec_version: "2.1",
    id: indicatorId,
    created: now,
    modified: now,
    name: report.headline || `Indicator ${value}`,
    description: report.maliciousnessParagraph || undefined,
    indicator_types: ["malicious-activity"],
    pattern: stixPattern(report.indicatorType, value),
    pattern_type: "stix",
    valid_from: now,
    ...(report.verdict ? { confidence: report.verdict.confidence } : {}),
    ...(markingRefs.length ? { object_marking_refs: markingRefs } : {}),
  });

  for (const techId of report.mitreTechniques ?? []) {
    const ref = lookupTechnique(techId);
    const apId = `attack-pattern--${uuid()}`;
    objects.push({
      type: "attack-pattern",
      spec_version: "2.1",
      id: apId,
      created: now,
      modified: now,
      name: ref.name || techId,
      external_references: [
        { source_name: "mitre-attack", external_id: techId, url: mitreUrl(techId) },
      ],
    });
    objects.push({
      type: "relationship",
      spec_version: "2.1",
      id: `relationship--${uuid()}`,
      created: now,
      modified: now,
      relationship_type: "indicates",
      source_ref: indicatorId,
      target_ref: apId,
    });
  }

  return { type: "bundle", id: `bundle--${uuid()}`, objects };
}

export function stixBundleFilename(report: IndicatorReport): string {
  const safe = (report.indicatorValue ?? "indicator").replace(/[^a-z0-9._-]+/gi, "-");
  return `stix-${safe}.json`;
}
