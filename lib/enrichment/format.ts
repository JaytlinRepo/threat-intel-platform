// Transforms vendor NormalizedClaims into display rows (submit UI) and stored
// Evidence shape (indicator trail). Keeps presentation separate from adapters.

import type { NormalizedClaim } from "../connectors/types";
import { sourceIdForKind } from "../integration-catalog";
import type { ClaimType, Evidence, IntegrationKind } from "../types";
import type { EnrichmentResult, EnrichmentSourceResult } from "./types";
import { vendorClaimsFromEnrichment } from "./apply";
import { claimsToEvidence, kindFromClaimExternalId } from "./evidence";

/** Deduped vendor tag hints from an enrichment result (top-level or per-source claims). */
export function enrichmentTagsFromResult(result: EnrichmentResult): string[] {
  return Array.from(
    new Set(vendorClaimsFromEnrichment(result).flatMap((claim) => claim.hints?.tags ?? []))
  );
}

/** What the submit enrichment panel renders per vendor claim. */
export interface EnrichmentClaimDisplay {
  sourceKind: IntegrationKind;
  sourceName: string;
  vendor: string;
  externalId: string;
  summary: string;
  claimType: ClaimType;
  claimTypeLabel: string;
  signal: NormalizedClaim["signal"];
  confidencePct: number;
  observedAt: string;
  tags: string[];
  isMassScanner?: boolean;
}

/** Evidence fields we persist when enrichment claims attach on submit. */
export interface StoredEnrichmentEvidence {
  evidenceId: string;
  sourceId: string;
  subjectId: string;
  claimType: ClaimType;
  claimValue: string;
  sourceConfidence: number;
  observedAt: string;
  assertedAt: string;
  signal: Evidence["signal"];
  externalId: string;
}

export function claimTypeLabel(claimType: ClaimType): string {
  return claimType.replace(/_/g, " ");
}

export function formatClaimForDisplay(
  claim: NormalizedClaim,
  meta: { kind: IntegrationKind; displayName: string; vendor: string }
): EnrichmentClaimDisplay {
  return {
    sourceKind: meta.kind,
    sourceName: meta.displayName,
    vendor: meta.vendor,
    externalId: claim.externalId,
    summary: claim.claimSummary,
    claimType: claim.claimType,
    claimTypeLabel: claimTypeLabel(claim.claimType),
    signal: claim.signal,
    confidencePct: Math.round(claim.sourceConfidence * 100),
    observedAt: claim.observedAt,
    tags: claim.hints?.tags ?? [],
    isMassScanner: claim.hints?.isMassScanner,
  };
}

export function formatSourceClaimsForDisplay(source: EnrichmentSourceResult): EnrichmentClaimDisplay[] {
  return source.claims.map((claim) =>
    formatClaimForDisplay(claim, {
      kind: source.kind,
      displayName: source.displayName,
      vendor: source.vendor,
    })
  );
}

export function formatEnrichmentResultForDisplay(result: EnrichmentResult): EnrichmentClaimDisplay[] {
  return result.sources.flatMap((source) => formatSourceClaimsForDisplay(source));
}

export function formatClaimForStorage(
  claim: NormalizedClaim,
  indicatorId: string,
  kind?: IntegrationKind
): StoredEnrichmentEvidence {
  const integrationKind = kind ?? kindFromClaimExternalId(claim.externalId);
  if (!integrationKind) {
    throw new Error(`Cannot infer integration kind from claim ${claim.externalId}`);
  }

  const [evidence] = claimsToEvidence([claim], indicatorId, () => integrationKind);
  return {
    evidenceId: evidence.id,
    sourceId: sourceIdForKind(integrationKind),
    subjectId: indicatorId,
    claimType: evidence.claimType,
    claimValue: evidence.claimValue,
    sourceConfidence: evidence.sourceConfidence,
    observedAt: evidence.observedAt,
    assertedAt: evidence.assertedAt,
    signal: evidence.signal,
    externalId: claim.externalId,
  };
}
