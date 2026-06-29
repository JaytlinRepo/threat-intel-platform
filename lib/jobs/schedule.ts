import type { IntegrationKind } from "@/lib/types";

/** Customer connectors with a real scheduled pull implementation. */
export const SCHEDULED_CONNECTOR_KINDS: readonly IntegrationKind[] = [
  "splunk_es",
  "microsoft_sentinel",
  "servicenow_cmdb",
];

export type ScheduledCronJob = "connector-sync" | "platform-feeds-sync";

const CRON_TO_JOB: Record<string, ScheduledCronJob> = {
  "0 * * * *": "connector-sync",
  "0 6 * * *": "platform-feeds-sync",
};

export function cronJobForSchedule(cron: string): ScheduledCronJob | null {
  return CRON_TO_JOB[cron] ?? null;
}

export {
  DEFAULT_SCHEDULED_PULL_INTERVAL_SECONDS,
  resolvePullIntervalSeconds,
  isIntegrationDueForScheduledPull,
} from "./usage-policy";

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
