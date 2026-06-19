// Organizes indicator detail into categorized sections — deterministic synthesis
// (no LLM). Feeds the intel brief and deduplicates vendor summaries.

import type { AbuseIPDBIndicatorContext } from "./connectors/abuseipdb-types";
import type { VirusTotalIndicatorContext } from "./enrichment/virustotal-display";
import { abuseipdbMetadataSummary } from "./enrichment/abuseipdb-display";
import type { EnrichmentResult } from "./enrichment/types";
import type { IndicatorOpenContext } from "./indicator-open-context";
import type { IntegrationKind } from "./types";

export type IntelSectionId =
  | "assessment"
  | "platform"
  | "external"
  | "actions";

export interface VendorIntelSnapshot {
  kind: IntegrationKind;
  name: string;
  summary: string;
  detailHref?: string;
}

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
  external: {
    snapshots: VendorIntelSnapshot[];
    loading: boolean;
    hasStructuredDetail: boolean;
  };
  actions: string[];
}

function snapshotFromVirustotal(ctx: VirusTotalIndicatorContext): string {
  const parts: string[] = [];
  if (ctx.metadataSummary) parts.push(ctx.metadataSummary);
  if (ctx.peers.length > 0) {
    parts.push(`${ctx.peers.length} associated IOC${ctx.peers.length === 1 ? "" : "s"}`);
  }
  return parts.join(" · ") || "Network and reputation data on file";
}

function snapshotFromAbuseipdb(ctx: AbuseIPDBIndicatorContext): string {
  const parts = [`${ctx.abuseConfidenceScore}% abuse confidence`];
  if (ctx.totalReports > 0) parts.push(`${ctx.totalReports} reports`);
  const meta = abuseipdbMetadataSummary(ctx);
  if (meta) parts.push(meta);
  return parts.join(" · ");
}

function snapshotFromEnrichmentSource(
  source: EnrichmentResult["sources"][number]
): string | null {
  if (source.status !== "success" || source.claims.length === 0) return null;
  const reputation = source.claims.find((c) => c.claimType === "reputation_assertion");
  if (reputation) return reputation.claimSummary;
  return source.claims[0]?.claimSummary ?? null;
}

const STRUCTURED_VENDOR_KINDS = new Set<IntegrationKind>(["virustotal", "abuseipdb"]);

export function buildIndicatorIntelProfile(input: {
  openContext: IndicatorOpenContext;
  enrichment: EnrichmentResult | null;
  enrichmentLoading?: boolean;
  virustotalContext?: VirusTotalIndicatorContext | null;
  abuseipdbContext?: AbuseIPDBIndicatorContext | null;
}): IndicatorIntelProfile {
  const { openContext, enrichment, enrichmentLoading, virustotalContext, abuseipdbContext } =
    input;

  const snapshots: VendorIntelSnapshot[] = [];
  const seen = new Set<IntegrationKind>();

  if (virustotalContext) {
    seen.add("virustotal");
    snapshots.push({
      kind: "virustotal",
      name: "VirusTotal",
      summary: snapshotFromVirustotal(virustotalContext),
    });
  }

  if (abuseipdbContext) {
    seen.add("abuseipdb");
    snapshots.push({
      kind: "abuseipdb",
      name: "AbuseIPDB",
      summary: snapshotFromAbuseipdb(abuseipdbContext),
    });
  }

  for (const source of enrichment?.sources ?? []) {
    if (seen.has(source.kind)) continue;
    if (STRUCTURED_VENDOR_KINDS.has(source.kind)) continue;
    if (source.status !== "success" || source.claims.length === 0) continue;
    const summary = snapshotFromEnrichmentSource(source);
    if (!summary) continue;
    seen.add(source.kind);
    snapshots.push({
      kind: source.kind,
      name: source.displayName,
      summary,
    });
  }

  // Fallback one-liners from persisted evidence when live enrichment hasn't run.
  if (snapshots.length === 0 && openContext.enrichmentLines.length > 0) {
    for (const line of openContext.enrichmentLines) {
      const colon = line.indexOf(":");
      if (colon <= 0) continue;
      snapshots.push({
        kind: "greynoise",
        name: line.slice(0, colon).trim(),
        summary: line.slice(colon + 1).trim(),
      });
    }
  }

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
      snapshots,
      loading: Boolean(enrichmentLoading) && snapshots.length === 0,
      hasStructuredDetail: Boolean(virustotalContext || abuseipdbContext),
    },
    actions: openContext.suggestedActions,
  };
}

export function vendorHasStructuredPanel(kind: IntegrationKind): boolean {
  return STRUCTURED_VENDOR_KINDS.has(kind);
}
