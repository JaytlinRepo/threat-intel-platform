import type { EnrichmentResult } from "@/lib/enrichment/types";
import { relativeTime } from "@/lib/utils";

/**
 * Library-first freshness label for Lookup enrichment.
 * Uses per-source libraryFetchedAt / fromVendorLibrary — never invents Redis.
 */
export function describeLookupEnrichmentFreshness(
  enrichment: EnrichmentResult | null | undefined
): string | null {
  if (!enrichment || enrichment.sources.length === 0) return null;

  const successSources = enrichment.sources.filter((source) => source.status === "success");
  if (successSources.length === 0) return null;

  const withLibrary = successSources.filter((source) => Boolean(source.libraryFetchedAt));
  if (enrichment.fromVendorLibrary || withLibrary.length === successSources.length) {
    const times = withLibrary
      .map((source) => Date.parse(source.libraryFetchedAt!))
      .filter((ms) => !Number.isNaN(ms));
    if (times.length === 0) return "Sources · library cache";
    const oldestIso = new Date(Math.min(...times)).toISOString();
    return `Sources · library cache · ${relativeTime(oldestIso)}`;
  }

  if (withLibrary.length > 0) {
    return "Sources · mixed library + live";
  }

  return "Sources · live";
}
