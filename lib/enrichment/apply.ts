// Apply on-demand enrichment results to an existing indicator — merge vendor
// hints onto the record and append evidence idempotently on externalId.

import type { NormalizedClaim } from "../connectors/types";
import { canonicalizeIndicator } from "../indicator-normalize";
import type { Evidence, Indicator } from "../types";
import type { EnrichmentResult } from "./types";
import { claimsToEvidence, kindFromClaimExternalId } from "./evidence";

export interface ApplyEnrichmentResult {
  indicator: Indicator;
  newEvidence: Evidence[];
  evidenceCreated: number;
  vendorClaims: NormalizedClaim[];
}

export function vendorClaimsFromEnrichment(result: EnrichmentResult): NormalizedClaim[] {
  const claims =
    result.claims.length > 0
      ? result.claims
      : result.sources.flatMap((source) => source.claims);
  return claims.filter((c) => kindFromClaimExternalId(c.externalId));
}

export function mergeEnrichmentHints(
  indicator: Indicator,
  claims: NormalizedClaim[]
): Indicator {
  const tags = Array.from(new Set([...indicator.tags, ...claims.flatMap((c) => c.hints?.tags ?? [])]));
  const threatGroupIds = Array.from(
    new Set([
      ...indicator.threatGroupIds,
      ...claims.flatMap((c) => c.hints?.threatGroupIds ?? []),
    ])
  );
  const mitreTechniques = Array.from(
    new Set([
      ...(indicator.mitreTechniques ?? []),
      ...claims.flatMap((c) => c.hints?.mitreTechniques ?? []),
    ])
  );
  const isMassScanner =
    indicator.isMassScanner || claims.some((c) => c.hints?.isMassScanner);

  return canonicalizeIndicator({
    ...indicator,
    tags,
    threatGroupIds,
    mitreTechniques: mitreTechniques.length > 0 ? mitreTechniques : indicator.mitreTechniques,
    isMassScanner,
  });
}

/** Merge enrichment onto an indicator; skips evidence rows that already exist. */
export function applyEnrichmentToIndicator(
  indicator: Indicator,
  existingEvidence: Evidence[],
  enrichment: EnrichmentResult
): ApplyEnrichmentResult {
  const vendorClaims = vendorClaimsFromEnrichment(enrichment);
  const existingIds = new Set(existingEvidence.map((e) => e.id));

  const newEvidence = claimsToEvidence(
    vendorClaims,
    indicator.id,
    (claim) => kindFromClaimExternalId(claim.externalId)!
  ).filter((e) => !existingIds.has(e.id));

  return {
    indicator: mergeEnrichmentHints(indicator, vendorClaims),
    newEvidence,
    evidenceCreated: newEvidence.length,
    vendorClaims,
  };
}
