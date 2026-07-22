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

/** Merge enrichment onto an indicator; skips evidence rows that already exist.
 *  When an existing row shares the same externalId-derived id but the claim's
 *  signal / summary / confidence changed (e.g. AbuseIPDB no-report flipped from
 *  contradicting → neutral), append a successor that supersedes the stale row so
 *  same-day refresh does not leave the old signal active. */
export function applyEnrichmentToIndicator(
  indicator: Indicator,
  existingEvidence: Evidence[],
  enrichment: EnrichmentResult
): ApplyEnrichmentResult {
  const vendorClaims = vendorClaimsFromEnrichment(enrichment);
  const existingById = new Map(existingEvidence.map((e) => [e.id, e]));
  const reservedIds = new Set(existingById.keys());

  const newEvidence: Evidence[] = [];
  for (const row of claimsToEvidence(
    vendorClaims,
    indicator.id,
    (claim) => kindFromClaimExternalId(claim.externalId)!
  )) {
    const prior = existingById.get(row.id);
    if (!prior) {
      if (reservedIds.has(row.id)) continue;
      reservedIds.add(row.id);
      newEvidence.push(row);
      continue;
    }

    const unchanged =
      prior.signal === row.signal &&
      prior.claimValue === row.claimValue &&
      prior.sourceConfidence === row.sourceConfidence;
    if (unchanged) continue;

    const successorId = `${row.id}__${row.signal}`;
    if (reservedIds.has(successorId)) continue;
    reservedIds.add(successorId);
    newEvidence.push({
      ...row,
      id: successorId,
      supersedes: prior.id,
    });
  }

  return {
    indicator: mergeEnrichmentHints(indicator, vendorClaims),
    newEvidence,
    evidenceCreated: newEvidence.length,
    vendorClaims,
  };
}
