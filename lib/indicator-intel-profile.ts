// Organizes indicator detail into categorized sections — deterministic synthesis
// feeds tool context for the agent brief (Azure) and rules-based fallback.

import type { AbuseIPDBIndicatorContext } from "./connectors/abuseipdb-types";
import type { VirusTotalIndicatorContext } from "./enrichment/virustotal-display";
import type { EnrichmentResult } from "./enrichment/types";
import type { IndicatorOpenContext } from "./indicator-open-context";
import type { IndicatorSuggestedStep } from "./indicator-suggested-actions";
import type { IntegrationKind } from "./types";
import {
  buildExternalIntelSummary,
  mergeBulletLists,
  type ExternalIntelSummary,
} from "./vendor-intel-snapshot";

export type { ExternalIntelSummary };

export type IntelSectionId =
  | "assessment"
  | "platform"
  | "external"
  | "actions";

export interface IndicatorIntelProfile {
  assessment: {
    headline: string;
    summary: string;
    verdictLine: string;
    reasoning: string[];
  };
  platform: {
    links: IndicatorOpenContext["links"];
    linkCount: number;
  };
  external: ExternalIntelSummary & {
    loading: boolean;
  };
  /** Platform assessment + external vendor facts, deduplicated */
  unifiedBullets: string[];
  suggestedSteps: IndicatorSuggestedStep[];
}

const STRUCTURED_VENDOR_KINDS = new Set<IntegrationKind>(["virustotal", "abuseipdb"]);

export function buildIndicatorIntelProfile(input: {
  openContext: IndicatorOpenContext;
  indicatorValue: string;
  enrichment: EnrichmentResult | null;
  enrichmentLoading?: boolean;
  virustotalContext?: VirusTotalIndicatorContext | null;
  abuseipdbContext?: AbuseIPDBIndicatorContext | null;
}): IndicatorIntelProfile {
  const {
    openContext,
    indicatorValue,
    enrichment,
    enrichmentLoading,
    virustotalContext,
    abuseipdbContext,
  } = input;

  const external = buildExternalIntelSummary({
    indicatorValue,
    enrichment,
    virustotalContext,
    abuseipdbContext,
    enrichmentLines: openContext.enrichmentLines,
  });

  const unifiedBullets = mergeBulletLists(
    openContext.reasoning.slice(0, 4),
    external.bullets
  );

  return {
    assessment: {
      headline: openContext.headline,
      summary: openContext.summary,
      verdictLine: openContext.verdictLine,
      reasoning: openContext.reasoning,
    },
    platform: {
      links: openContext.links,
      linkCount: openContext.links.length,
    },
    external: {
      ...external,
      loading: Boolean(enrichmentLoading) && external.bullets.length === 0,
    },
    unifiedBullets,
    suggestedSteps: [],
  };
}

export function vendorHasStructuredPanel(kind: IntegrationKind): boolean {
  return STRUCTURED_VENDOR_KINDS.has(kind);
}
