/**
 * CVE ids related to a Lookup enrichment — from vendor hints and resolved
 * NVD/KEV/EPSS snapshots.
 */

import { collectCveIdsFromClaims } from "@/lib/enrichment/cve-references";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { normalizeCveId, isValidCveId } from "@/lib/platform-feeds/cve-id";
import type { CvePlatformSnapshot } from "@/lib/platform-feeds/types";

export type LookupRelatedCve = {
  cveId: string;
  onKev: boolean;
  cvssV3Score?: number;
  cvssV3Severity?: string;
  description?: string;
};

export function collectLookupRelatedCves(
  enrichment: EnrichmentResult
): LookupRelatedCve[] {
  const byId = new Map<string, LookupRelatedCve>();

  const upsert = (cveIdRaw: string, snap?: CvePlatformSnapshot) => {
    const cveId = normalizeCveId(cveIdRaw);
    if (!isValidCveId(cveId)) return;
    const existing = byId.get(cveId);
    byId.set(cveId, {
      cveId,
      onKev: existing?.onKev || Boolean(snap?.kev),
      cvssV3Score: snap?.nvd?.cvssV3Score ?? existing?.cvssV3Score,
      cvssV3Severity: snap?.nvd?.cvssV3Severity ?? existing?.cvssV3Severity,
      description: snap?.nvd?.description ?? existing?.description,
    });
  };

  for (const snap of enrichment.cveReferences ?? []) {
    upsert(snap.cveId, snap);
  }
  for (const cveId of collectCveIdsFromClaims(enrichment.claims)) {
    upsert(cveId);
  }

  return [...byId.values()].sort((left, right) => {
    if (left.onKev !== right.onKev) return left.onKev ? -1 : 1;
    const leftScore = left.cvssV3Score ?? -1;
    const rightScore = right.cvssV3Score ?? -1;
    if (leftScore !== rightScore) return rightScore - leftScore;
    return left.cveId.localeCompare(right.cveId);
  });
}
