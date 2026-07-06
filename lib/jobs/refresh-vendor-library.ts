export type VendorLibraryRefreshResult = {
  skipped: boolean;
  reason?: string;
  candidates: number;
  refreshed: number;
  errors: number;
};

/** Bulk vendor refresh is disabled — enrichment is view-driven. Weekly Postgres flush: vendor-cache-flush cron. */
export async function refreshVendorLibraryJob(): Promise<VendorLibraryRefreshResult> {
  return {
    skipped: true,
    reason: "view_driven_enrichment",
    candidates: 0,
    refreshed: 0,
    errors: 0,
  };
}
