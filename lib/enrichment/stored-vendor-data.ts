// Reuse persisted vendor enrichment evidence — skip live API calls when data exists.
// Includes demo/seed vendor claims (ingested) and on-demand enrichment rows (enriched).

import type { NormalizedClaim } from "../connectors/types";
import { getCatalogEntry, kindForSourceId } from "../integration-catalog";
import { isEnrichmentEvidence } from "../source-contributions";
import type { ClaimType, Evidence, Indicator, IntegrationKind, Source } from "../types";
import type { EnrichmentResult, EnrichmentSourceResult } from "./types";

/** Vendor claims on an indicator — live enrichment rows or seeded connector evidence. */
export function vendorIndicatorEvidence(
  indicatorId: string,
  evidence: Evidence[],
  sources: Record<string, Source> = {}
): Evidence[] {
  return evidence.filter((row) => {
    if (row.subjectId !== indicatorId) return false;
    if (isEnrichmentEvidence(row)) return true;
    return sources[row.sourceId]?.category === "vendor";
  });
}

export function enrichmentEvidenceForIndicator(
  indicatorId: string,
  evidence: Evidence[]
): Evidence[] {
  return evidence.filter(
    (e) => e.subjectId === indicatorId && isEnrichmentEvidence(e)
  );
}

/** True when vendor intelligence claims are already on the indicator evidence trail. */
export function indicatorHasStoredVendorEnrichment(
  indicatorId: string,
  evidence: Evidence[],
  sources: Record<string, Source> = {}
): boolean {
  return vendorIndicatorEvidence(indicatorId, evidence, sources).length > 0;
}

function evidenceToClaim(indicator: Indicator, ev: Evidence): NormalizedClaim {
  return {
    externalId: ev.id,
    indicatorType: indicator.type,
    indicatorValue: indicator.value,
    claimType: ev.claimType,
    claimSummary: ev.claimValue,
    sourceConfidence: ev.sourceConfidence,
    observedAt: ev.observedAt,
    assertedAt: ev.assertedAt,
    signal: ev.signal,
  };
}

function sourcesFromStoredEvidence(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>
): EnrichmentSourceResult[] {
  const rows = vendorIndicatorEvidence(indicator.id, evidence, sources);
  if (rows.length === 0) return [];

  const byKind = new Map<IntegrationKind, Evidence[]>();
  for (const row of rows) {
    const kind = kindForSourceId(row.sourceId);
    if (!kind) continue;
    const list = byKind.get(kind) ?? [];
    list.push(row);
    byKind.set(kind, list);
  }

  const out: EnrichmentSourceResult[] = [];
  for (const [kind, kindRows] of byKind) {
    const entry = getCatalogEntry(kind);
    const claims = kindRows.map((row) => evidenceToClaim(indicator, row));
    out.push({
      kind,
      displayName: entry?.displayName ?? sources[kindRows[0]!.sourceId]?.name ?? kind,
      vendor: entry?.vendor ?? kind,
      status: "success",
      claims,
    });
  }
  return out;
}

/** Reconstruct enrichment display shape from persisted evidence (no API calls). */
export function enrichmentResultFromStoredEvidence(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>
): EnrichmentResult | null {
  const sourceResults = sourcesFromStoredEvidence(indicator, evidence, sources);
  if (sourceResults.length === 0) return null;

  const claims = sourceResults.flatMap((s) => s.claims);
  const filledClaimTypes = [...new Set(claims.map((c) => c.claimType))] as ClaimType[];

  return {
    indicatorType: indicator.type,
    indicatorValue: indicator.value,
    sources: sourceResults,
    claims,
    filledClaimTypes,
    durationMs: 0,
  };
}
