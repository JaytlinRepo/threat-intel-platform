// Groups evidence for indicator detail — collapses vendor enrichment duplicates.

import { isEnrichmentEvidence } from "./source-contributions";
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
