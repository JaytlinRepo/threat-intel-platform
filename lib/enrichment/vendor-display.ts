// Which vendor enrichment rows have real data worth showing in the UI.
// Corpus absence / empty / error / skipped are kept in the enrichment payload
// for scoring and audit — they must not render as vendor cards.

import type { NormalizedClaim } from "../connectors/types";
import type { AbuseIPDBIndicatorContext } from "../connectors/abuseipdb-types";
import type { VirusTotalIndicatorContext } from "./virustotal-display";
import type { EnrichmentResult, EnrichmentSourceResult } from "./types";
import type { IntegrationKind } from "../types";

export interface VendorDisplayContexts {
  virustotal?: VirusTotalIndicatorContext | null;
  abuseipdb?: AbuseIPDBIndicatorContext | null;
}

/** Absence claims prove coverage for scoring; they are not vendor "data" in the UI. */
export function claimIsDisplayableInVendorUi(claim: NormalizedClaim): boolean {
  return claim.claimType !== "corpus_absence";
}

export function displayableClaimsForVendorUi(
  claims: NormalizedClaim[]
): NormalizedClaim[] {
  return claims.filter(claimIsDisplayableInVendorUi);
}

export function enrichmentSourceHasDisplayableData(
  source: EnrichmentSourceResult,
  contexts: VendorDisplayContexts = {}
): boolean {
  if (source.kind === "virustotal" && contexts.virustotal) return true;
  if (source.kind === "abuseipdb" && contexts.abuseipdb) return true;
  if (source.status !== "success") return false;
  return displayableClaimsForVendorUi(source.claims).length > 0;
}

export function isEnrichmentSourceVisibleInResourceList(
  source: EnrichmentSourceResult,
  options?: { hideUnavailable?: boolean }
): boolean {
  if (source.status === "empty" || source.status === "error") return false;
  if (source.status === "skipped") {
    return options?.hideUnavailable === false;
  }
  return enrichmentSourceHasDisplayableData(source);
}

export function filterEnrichmentSourcesForResourceList(
  sources: EnrichmentSourceResult[],
  options?: { hideUnavailable?: boolean }
): EnrichmentSourceResult[] {
  return sources.filter((source) => isEnrichmentSourceVisibleInResourceList(source, options));
}

export function filterEnrichmentSourcesForDisplay(
  enrichment: EnrichmentResult | null,
  contexts: VendorDisplayContexts = {}
): EnrichmentSourceResult[] {
  if (!enrichment) return [];
  return enrichment.sources.filter((s) => enrichmentSourceHasDisplayableData(s, contexts));
}

export function hasVendorDisplayData(input: {
  enrichment: EnrichmentResult | null;
  virustotalContext?: VirusTotalIndicatorContext | null;
  abuseipdbContext?: AbuseIPDBIndicatorContext | null;
}): boolean {
  const contexts: VendorDisplayContexts = {
    virustotal: input.virustotalContext,
    abuseipdb: input.abuseipdbContext,
  };
  if (input.virustotalContext || input.abuseipdbContext) return true;
  return filterEnrichmentSourcesForDisplay(input.enrichment, contexts).length > 0;
}

export type VendorDisplayPanel =
  | { type: "virustotal"; context: VirusTotalIndicatorContext }
  | { type: "abuseipdb"; context: AbuseIPDBIndicatorContext }
  | { type: "source"; source: EnrichmentSourceResult };

/** Ordered panels for indicator UI — evidence context first, then other successful sources. */
export function buildVendorDisplayPanels(input: {
  enrichment: EnrichmentResult | null;
  virustotalContext?: VirusTotalIndicatorContext | null;
  abuseipdbContext?: AbuseIPDBIndicatorContext | null;
}): VendorDisplayPanel[] {
  const contexts: VendorDisplayContexts = {
    virustotal: input.virustotalContext,
    abuseipdb: input.abuseipdbContext,
  };
  const panels: VendorDisplayPanel[] = [];
  const seen = new Set<IntegrationKind>();

  if (input.virustotalContext) {
    panels.push({ type: "virustotal", context: input.virustotalContext });
    seen.add("virustotal");
  }
  if (input.abuseipdbContext) {
    panels.push({ type: "abuseipdb", context: input.abuseipdbContext });
    seen.add("abuseipdb");
  }

  for (const source of filterEnrichmentSourcesForDisplay(input.enrichment, contexts)) {
    if (seen.has(source.kind)) continue;
    panels.push({ type: "source", source });
    seen.add(source.kind);
  }

  return panels;
}
