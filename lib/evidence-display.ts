// Groups evidence for indicator detail — collapses vendor enrichment duplicates.

import { isEnrichmentEvidence } from "./source-contributions";
import { isPlatformMaterializedEvidence } from "./platform-feeds/evidence";
import type { Evidence, Source } from "./types";

export interface EvidenceDisplayGroup {
  id: string;
  label: string;
  items: Evidence[];
  collapsed: boolean;
  summary?: string;
}

export function groupEvidenceForDisplay(
  evidence: Evidence[],
  sources: Record<string, Source>
): EvidenceDisplayGroup[] {
  const analystAndInternal: Evidence[] = [];
  const vendorBuckets = new Map<string, Evidence[]>();

  for (const row of evidence) {
    if (isEnrichmentEvidence(row)) {
      const bucket = vendorBuckets.get(row.sourceId) ?? [];
      bucket.push(row);
      vendorBuckets.set(row.sourceId, bucket);
      continue;
    }
    analystAndInternal.push(row);
  }

  const groups: EvidenceDisplayGroup[] = [];

  if (analystAndInternal.length > 0) {
    groups.push({
      id: "contributions",
      label: `Analyst & curated sources · ${analystAndInternal.length}`,
      items: analystAndInternal,
      collapsed: false,
    });
  }

  for (const [sourceId, items] of vendorBuckets.entries()) {
    const name = sources[sourceId]?.name ?? sourceId;
    const sorted = [...items].sort(
      (a, b) => new Date(b.observedAt).getTime() - new Date(a.observedAt).getTime()
    );
    const latest = sorted[0];
    groups.push({
      id: `vendor-${sourceId}`,
      label: `${name} enrichment · ${items.length} claim${items.length === 1 ? "" : "s"}`,
      items: sorted,
      collapsed: true,
      summary: latest?.claimValue,
    });
  }

  return groups;
}

/** Vulnerability detail — platform corpora separate from analyst tenant context. */
export function groupVulnerabilityEvidenceForDisplay(
  evidence: Evidence[],
  sources: Record<string, Source>
): EvidenceDisplayGroup[] {
  const platform: Evidence[] = [];
  const analyst: Evidence[] = [];

  for (const row of evidence) {
    if (isPlatformMaterializedEvidence(row)) {
      platform.push(row);
    } else {
      analyst.push(row);
    }
  }

  const groups: EvidenceDisplayGroup[] = [];

  if (platform.length > 0) {
    const sorted = [...platform].sort(
      (a, b) => new Date(b.observedAt).getTime() - new Date(a.observedAt).getTime()
    );
    groups.push({
      id: "platform-corpora",
      label: `Platform corpora · ${platform.length}`,
      items: sorted,
      collapsed: false,
      summary: "NVD, CISA KEV, and FIRST EPSS — global reference, materialized per tenant",
    });
  }

  if (analyst.length > 0) {
    groups.push({
      id: "tenant-context",
      label: `Analyst & tenant context · ${analyst.length}`,
      items: analyst,
      collapsed: false,
    });
  }

  void sources;
  return groups;
}
