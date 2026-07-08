import type { IndicatorType, IntegrationKind } from "../types";
import type { EnrichmentResult } from "./types";
import { planVendorEnrichmentTools, vendorEnrichmentToolsForType } from "./vendor-tools";

export interface DeferredEnrichmentCoverageRow {
  kind: IntegrationKind;
}

export function buildDeferredEnrichmentCoverage(input: {
  indicatorType: IndicatorType;
  enrichment: EnrichmentResult | null;
}): DeferredEnrichmentCoverageRow[] {
  const plan =
    input.enrichment?.toolPlan ??
    planVendorEnrichmentTools({
      indicatorType: input.indicatorType,
      mode: "standard",
    });

  if (plan.mode === "comprehensive") {
    return [];
  }

  const queriedKinds = new Set(input.enrichment?.sources.map((source) => source.kind) ?? []);

  return vendorEnrichmentToolsForType(input.indicatorType)
    .filter((tool) => tool.comprehensiveOnly)
    .filter((tool) => !queriedKinds.has(tool.kind))
    .map((tool) => ({ kind: tool.kind }));
}
