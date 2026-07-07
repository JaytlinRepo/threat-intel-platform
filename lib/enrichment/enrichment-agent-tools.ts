// Enrichment tool invocations for the indicator brief agent (MCP-style context).

import type { EnrichmentResult } from "./types";
import {
  planVendorEnrichmentTools,
  vendorEnrichmentToolForKind,
  vendorEnrichmentToolsForType,
  type EnrichmentToolPlanMode,
} from "./vendor-tools";
import type { IndicatorType, IntegrationKind } from "../types";

export interface VendorEnrichmentToolAvailability {
  kind: IntegrationKind;
  toolName: string;
  description: string;
  roles: string[];
  selected: boolean;
  comprehensiveOnly: boolean;
}

export interface VendorEnrichmentToolInvocation {
  kind: IntegrationKind;
  toolName: string;
  status: string;
  claimCount: number;
  summary?: string;
  message?: string;
}

export interface IndicatorBriefEnrichmentTools {
  planMode: EnrichmentToolPlanMode;
  rationale: string;
  available: VendorEnrichmentToolAvailability[];
  invoked: VendorEnrichmentToolInvocation[];
}

export function buildEnrichmentAgentToolContext(input: {
  indicatorType: IndicatorType;
  enrichment: EnrichmentResult | null | undefined;
}): IndicatorBriefEnrichmentTools {
  const plan = input.enrichment?.toolPlan ?? planVendorEnrichmentTools({
    indicatorType: input.indicatorType,
    mode: "standard",
  });
  const selected = new Set(plan.selectedKinds);

  const available = vendorEnrichmentToolsForType(input.indicatorType).map((tool) => ({
    kind: tool.kind,
    toolName: tool.toolName,
    description: tool.description,
    roles: [...tool.roles],
    selected: selected.has(tool.kind),
    comprehensiveOnly: Boolean(tool.comprehensiveOnly),
  }));

  const invoked: VendorEnrichmentToolInvocation[] = (input.enrichment?.sources ?? []).map(
    (source) => {
      const def = vendorEnrichmentToolForKind(source.kind);
      return {
        kind: source.kind,
        toolName: def?.toolName ?? source.kind,
        status: source.status,
        claimCount: source.claims.length,
        summary: source.claims[0]?.claimSummary,
        message: source.message,
      };
    }
  );

  return {
    planMode: plan.mode,
    rationale: plan.rationale,
    available,
    invoked,
  };
}
