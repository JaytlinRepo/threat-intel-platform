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
      const associatedFileLines = source.claims.flatMap((claim) =>
        claim.claimType === "document_reference" &&
        (claim.hints?.associatedIndicators?.length ?? 0) > 0
          ? [claim.claimSummary]
          : []
      );
      const primary = source.claims.find((c) => c.claimType === "reputation_assertion");
      const summaryParts = [
        primary?.claimSummary ?? source.claims[0]?.claimSummary,
        ...associatedFileLines,
      ].filter(Boolean);
      return {
        kind: source.kind,
        toolName: def?.toolName ?? source.kind,
        status: source.status,
        claimCount: source.claims.length,
        summary: summaryParts.join(" | ") || undefined,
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
