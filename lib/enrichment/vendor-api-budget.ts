/**
 * Soft platform-wide daily budget for live vendor enrichment calls triggered
 * by feed ingest. Cache hits do not count. Crossing the budget never blocks
 * enrichment — it only surfaces an ops alert once per vendor per UTC day.
 */

import type { IntegrationKind } from "@/lib/types";
import { ingestEnrichVendorDailyBudget } from "./ingest-auto-enrich-config";

type DayKey = string; // YYYY-MM-DD UTC

const usageByDay = new Map<string, number>();
/** Keys already alerted this process lifetime for a given day:vendor. */
const budgetAlertSent = new Set<string>();

function utcDayKey(nowMs: number = Date.now()): DayKey {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function counterKey(kind: IntegrationKind, day: DayKey): string {
  return `${day}:${kind}`;
}

export function vendorLiveCallsUsed(
  kind: IntegrationKind,
  nowMs: number = Date.now()
): number {
  return usageByDay.get(counterKey(kind, utcDayKey(nowMs))) ?? 0;
}

export function vendorLiveCallsRemaining(
  kind: IntegrationKind,
  nowMs: number = Date.now()
): number {
  const budget = ingestEnrichVendorDailyBudget();
  return Math.max(0, budget - vendorLiveCallsUsed(kind, nowMs));
}

/** True when usage is still under the soft daily budget (informational only). */
export function isWithinVendorLiveCallBudget(
  kind: IntegrationKind,
  nowMs: number = Date.now()
): boolean {
  return vendorLiveCallsRemaining(kind, nowMs) > 0;
}

/** @deprecated Use isWithinVendorLiveCallBudget — budget never gates enrichment. */
export function canSpendVendorLiveCall(
  kind: IntegrationKind,
  nowMs: number = Date.now()
): boolean {
  return isWithinVendorLiveCallBudget(kind, nowMs);
}

export type VendorLiveCallRecordResult = {
  used: number;
  budget: number;
  /** True the first time this vendor crosses the soft budget today (this process). */
  shouldAlertBudgetExceeded: boolean;
};

/** Record a live vendor call after it happens (not for cache hits). */
export function recordVendorLiveCall(
  kind: IntegrationKind,
  nowMs: number = Date.now()
): VendorLiveCallRecordResult {
  const day = utcDayKey(nowMs);
  const key = counterKey(kind, day);
  const budget = ingestEnrichVendorDailyBudget();
  const used = (usageByDay.get(key) ?? 0) + 1;
  usageByDay.set(key, used);

  let shouldAlertBudgetExceeded = false;
  if (used > budget && !budgetAlertSent.has(key)) {
    budgetAlertSent.add(key);
    shouldAlertBudgetExceeded = true;
  }

  return { used, budget, shouldAlertBudgetExceeded };
}

/** Test helper — clear in-memory counters and alert dedupe. */
export function resetVendorLiveCallBudgetsForTests(): void {
  usageByDay.clear();
  budgetAlertSent.clear();
}
