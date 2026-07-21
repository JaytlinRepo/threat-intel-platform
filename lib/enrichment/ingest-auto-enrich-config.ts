/**
 * Auto-enrich indicators created by feed/connector ingest — with hard
 * per-vendor live-call budgets so a large sync cannot burn VT/GN quotas.
 *
 * Enable: INGEST_AUTO_ENRICH=1 (default on when unset in production persistence).
 */

export function isIngestAutoEnrichEnabled(): boolean {
  const raw = process.env.INGEST_AUTO_ENRICH?.trim().toLowerCase();
  if (raw === "0" || raw === "false" || raw === "off") return false;
  if (raw === "1" || raw === "true" || raw === "on") return true;
  // Default: on when persistence is intended, off only if explicitly disabled.
  return process.env.USE_PERSISTENCE !== "0";
}

/** Max indicators enriched per cron tick (across all tenants). */
export function ingestEnrichBatchSize(): number {
  const n = Number(process.env.INGEST_ENRICH_BATCH_SIZE);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 25;
}

/** Max live (non-cache) vendor API calls per vendor per UTC day before ops alert.
 *  Soft limit only — enrichment continues past this threshold. */
export function ingestEnrichVendorDailyBudget(): number {
  const n = Number(process.env.INGEST_ENRICH_VENDOR_DAILY_BUDGET);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 200;
}

export function ingestEnrichMaxAttempts(): number {
  const n = Number(process.env.INGEST_ENRICH_MAX_ATTEMPTS);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 5;
}

/** Backoff when budget exhausted or vendor rate-limits (minutes). */
export function ingestEnrichRetryMinutes(): number {
  const n = Number(process.env.INGEST_ENRICH_RETRY_MINUTES);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 30;
}
