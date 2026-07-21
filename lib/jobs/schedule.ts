import type { IntegrationKind } from "@/lib/types";

/** Customer connectors with a real scheduled pull implementation. */
export const SCHEDULED_CONNECTOR_KINDS: readonly IntegrationKind[] = [
  "splunk_es",
  "microsoft_sentinel",
  "servicenow_cmdb",
];

export const DEFAULT_SCHEDULED_PULL_INTERVAL_SECONDS = 3600;

export type ScheduledCronJob =
  | "connector-sync"
  | "platform-feeds-sync"
  | "vendor-cache-flush"
  | "openai-ping"
  | "weekly-digest"
  | "verdict-ledger-snapshot"
  | "oracle-join"
  | "calibration-proposal"
  | "pending-indicator-enrichment";

const CRON_TO_JOB: Record<string, ScheduledCronJob> = {
  "0 * * * *": "connector-sync",
  "0 6 * * *": "platform-feeds-sync",
  "0 3 * * 0": "vendor-cache-flush",
  "0 8 * * 1": "weekly-digest",
  "30 2 * * *": "verdict-ledger-snapshot", // nightly — accumulate real verdicts
  "30 4 * * *": "oracle-join", // nightly, after snapshot — grade matured verdicts
  "0 9 * * 1": "calibration-proposal", // weekly — human-gated calibration proposal
  "*/15 * * * *": "pending-indicator-enrichment", // drain post-ingest enrich outbox
};

export function cronJobForSchedule(cron: string): ScheduledCronJob | null {
  return CRON_TO_JOB[cron] ?? null;
}

export function resolvePullIntervalSeconds(input: {
  pullIntervalSeconds?: number;
  pollIntervalMinutes?: number;
  fallbackSeconds?: number;
}): number {
  if (input.pullIntervalSeconds && input.pullIntervalSeconds > 0) {
    return input.pullIntervalSeconds;
  }
  if (input.pollIntervalMinutes && input.pollIntervalMinutes > 0) {
    return input.pollIntervalMinutes * 60;
  }
  return input.fallbackSeconds ?? DEFAULT_SCHEDULED_PULL_INTERVAL_SECONDS;
}

/** True when enough time has passed since the last pull for a scheduled sync.
 *  Circuit-breaker-lite: a `rateLimitedUntil` in the future (set after a
 *  vendor 429) defers the next pull regardless of the normal interval. */
export function isIntegrationDueForScheduledPull(input: {
  nowMs: number;
  lastPullAt?: string;
  pullIntervalSeconds?: number;
  pollIntervalMinutes?: number;
  fallbackSeconds?: number;
  rateLimitedUntil?: string;
}): boolean {
  if (input.rateLimitedUntil) {
    const rateLimitedUntilMs = Date.parse(input.rateLimitedUntil);
    if (!Number.isNaN(rateLimitedUntilMs) && input.nowMs < rateLimitedUntilMs) {
      return false;
    }
  }
  if (!input.lastPullAt) return true;
  const last = Date.parse(input.lastPullAt);
  if (Number.isNaN(last)) return true;
  const intervalMs =
    resolvePullIntervalSeconds(input) * 1000;
  return input.nowMs >= last + intervalMs;
}

export interface VendorCacheRefreshCandidate {
  indicatorType: string;
  indicatorValue: string;
  earliestExpiryMs: number;
}

/** Collapse cache rows into one refresh target per indicator identity. */
export function groupVendorCacheRowsForRefresh(
  rows: Array<{ indicatorType: string; indicatorValue: string; expiresAt: Date }>,
  limit: number
): VendorCacheRefreshCandidate[] {
  const byKey = new Map<string, VendorCacheRefreshCandidate>();
  for (const row of rows) {
    const key = `${row.indicatorType}\0${row.indicatorValue}`;
    const expiryMs = row.expiresAt.getTime();
    const existing = byKey.get(key);
    if (!existing || expiryMs < existing.earliestExpiryMs) {
      byKey.set(key, {
        indicatorType: row.indicatorType,
        indicatorValue: row.indicatorValue,
        earliestExpiryMs: expiryMs,
      });
    }
  }
  return [...byKey.values()]
    .sort((a, b) => a.earliestExpiryMs - b.earliestExpiryMs)
    .slice(0, limit);
}
