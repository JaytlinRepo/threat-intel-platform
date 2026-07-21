export type VendorLibraryRefreshResult = {
  skipped: boolean;
  reason?: string;
  candidates: number;
  refreshed: number;
  errors: number;
};

/** Bulk vendor refresh of the whole inventory is disabled — use view-driven
 *  refresh on open, plus post-ingest pending-indicator-enrichment for new IOCs. */
export async function refreshVendorLibraryJob(): Promise<VendorLibraryRefreshResult> {
  return {
    skipped: true,
    reason: "view_driven_enrichment",
    candidates: 0,
    refreshed: 0,
    errors: 0,
  };
}
