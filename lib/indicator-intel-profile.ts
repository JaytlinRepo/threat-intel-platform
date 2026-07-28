// Organizes indicator detail into categorized sections — deterministic synthesis
// feeds tool context for the agent brief (Azure) and rules-based fallback.

import type { AbuseIPDBIndicatorContext } from "./connectors/abuseipdb-types";
import type { VirusTotalIndicatorContext } from "./enrichment/virustotal-display";
import type { DetonationIndicatorContext } from "./enrichment/detonation-display";
import type { EnrichmentResult } from "./enrichment/types";
import type { IndicatorOpenContext } from "./indicator-open-context";
import type { IndicatorSuggestedStep } from "./indicator-suggested-actions";
import type { IntegrationKind, IndicatorType } from "./types";
import { deriveConditionalDisposition } from "./agent/conditional-disposition";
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
    /** Factor-math one-liner (top lifts + holdback). Set by Lookup derived view. */
    glanceWhy?: string | null;
  };
  platform: {
    links: IndicatorOpenContext["links"];
    linkCount: number;
  };
  external: ExternalIntelSummary & {
    loading: boolean;
  };
  /** Raw enrichment result — feeds the brief agent structured vendor facts */
  enrichmentResult?: EnrichmentResult | null;
  /** Platform assessment + external vendor facts, deduplicated */
  unifiedBullets: string[];
  /** "Where this matters most" — 0–2 grounded conditional-disposition clauses
   *  inferred from the IOC's own evidence (tenant-blind, framed as conditions). */
  conditionalDisposition: string[];
  suggestedSteps: IndicatorSuggestedStep[];
}

const STRUCTURED_VENDOR_KINDS = new Set<IntegrationKind>(["virustotal", "abuseipdb"]);

export function buildIndicatorIntelProfile(input: {
  openContext: IndicatorOpenContext;
  indicatorType: IndicatorType;
  indicatorValue: string;
  enrichment: EnrichmentResult | null;
  enrichmentLoading?: boolean;
  virustotalContext?: VirusTotalIndicatorContext | null;
  abuseipdbContext?: AbuseIPDBIndicatorContext | null;
  detonationContext?: DetonationIndicatorContext | null;
}): IndicatorIntelProfile {
  const {
    openContext,
    indicatorType,
    indicatorValue,
    enrichment,
    enrichmentLoading,
    virustotalContext,
    abuseipdbContext,
    detonationContext,
  } = input;

  const external = buildExternalIntelSummary({
    indicatorType,
    indicatorValue,
    enrichment,
    virustotalContext,
    abuseipdbContext,
    detonationContext,
    enrichmentLines: openContext.enrichmentLines,
  });

  const unifiedBullets = mergeBulletLists(
    openContext.reasoning.slice(0, 4),
    external.bullets
  );

  // Clause text carries **markdown** for the agent chat; the card renders plain
  // text, so strip inline emphasis markers.
  const conditionalDisposition = deriveConditionalDisposition(enrichment).map((c) =>
    c.text.replace(/\*\*(.*?)\*\*/g, "$1").replace(/\*(.*?)\*/g, "$1")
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
    enrichmentResult: enrichment ?? null,
    unifiedBullets,
    conditionalDisposition,
    suggestedSteps: [],
  };
}

export function vendorHasStructuredPanel(kind: IntegrationKind): boolean {
  return STRUCTURED_VENDOR_KINDS.has(kind);
}
