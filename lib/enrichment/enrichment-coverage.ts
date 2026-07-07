// Deferred vendor tools — comprehensive-only sources not queried in a standard lookup.

import { getCatalogEntry } from "@/lib/integration-catalog";
import type { IndicatorType, IntegrationKind } from "@/lib/types";
import type { EnrichmentResult } from "./types";
import { planVendorEnrichmentTools, vendorEnrichmentToolsForType } from "./vendor-tools";

export interface DeferredEnrichmentCoverageRow {
  kind: IntegrationKind;
  displayName: string;
  vendor: string;
  message: string;
}

export function buildDeferredEnrichmentCoverage(input: {
  indicatorType: IndicatorType;
  enrichment: EnrichmentResult | null | undefined;
}): DeferredEnrichmentCoverageRow[] {
  const plan =
    input.enrichment?.toolPlan ??
    planVendorEnrichmentTools({
      indicatorType: input.indicatorType,
      mode: "standard",
    });
  const selectedKinds = new Set(plan.selectedKinds);
  const invokedKinds = new Set((input.enrichment?.sources ?? []).map((source) => source.kind));

  return vendorEnrichmentToolsForType(input.indicatorType)
    .filter(
      (tool) =>
        tool.comprehensiveOnly &&
        !selectedKinds.has(tool.kind) &&
        !invokedKinds.has(tool.kind)
    )
    .map((tool) => {
      const catalog = getCatalogEntry(tool.kind);
      return {
        kind: tool.kind,
        displayName: catalog?.displayName ?? tool.toolName,
        vendor: catalog?.vendor ?? "",
        message: "Available on comprehensive refresh — not queried in standard lookup.",
      };
    });
}
