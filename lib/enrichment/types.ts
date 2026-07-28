import type { NormalizedClaim } from "../connectors/types";
import type { ClaimType, IntegrationKind } from "../types";

export type EnrichmentSourceStatus = "success" | "skipped" | "empty" | "error";

export interface EnrichmentSourceResult {
  kind: IntegrationKind;
  displayName: string;
  vendor: string;
  status: EnrichmentSourceStatus;
  claims: NormalizedClaim[];
  /** Why the source was skipped or failed — never a verdict, just facts. */
  message?: string;
  quotaUsedPct?: number;
  /** When served from VendorEnrichmentCache — used for staleness checks. */
  libraryFetchedAt?: string;
}

import type { EnrichmentToolPlan } from "./vendor-tools";

export interface EnrichmentResult {
  indicatorType: import("../types").IndicatorType;
  indicatorValue: string;
  sources: EnrichmentSourceResult[];
  /** Flattened claims from all successful sources. */
  claims: NormalizedClaim[];
  /** Claim types satisfied by enrichment (for gap detection). */
  filledClaimTypes: ClaimType[];
  durationMs: number;
  /** NVD / CISA KEV / EPSS reference snapshots for CVEs surfaced by vendors
   *  (e.g. Shodan host banners). Materialized into indicator evidence at scoring
   *  time — see lib/enrichment/cve-references.ts. */
  cveReferences?: import("../platform-feeds/types").CvePlatformSnapshot[];
  /** Served from the platform-wide vendor library (no live API call). */
  fromVendorLibrary?: boolean;
  /** Which vendor tools were selected for this run (MCP-style plan). */
  toolPlan?: EnrichmentToolPlan;
  /**
   * Session-level probe stamps (e.g. `otx_associated_files_v1`). Used so Lookup
   * recovery re-pulls once for missing OTX associations, then stops even when
   * the vendor keeps erroring.
   */
  completedEnrichmentProbes?: string[];
}
