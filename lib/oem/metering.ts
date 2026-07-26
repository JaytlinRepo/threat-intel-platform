/**
 * Unique-observable metering for OEM tiers.
 * Repeat lookups of the same observable in the billing month do not burn quota.
 * Soft-cap: overage is countable for invoice; callers are never hard-blocked.
 */

import {
  OEM_OVERAGE_USD,
  OEM_UNIQUE_OBSERVABLES_MONTHLY,
  normalizeOemPlan,
  type OemPlan,
} from "./plans";

export interface OemUsageSnapshot {
  plan: OemPlan;
  periodStart: string;
  periodEnd: string;
  uniqueUsed: number;
  uniqueLimit: number;
  uniqueRemaining: number | null;
  overageUnits: number;
  overageUsdPerUnit: number | null;
  softCapped: true;
  alertAt80: boolean;
  alertAt100: boolean;
}

/** In-process unique set — keyed tenantId|YYYY-MM|type:value. Survives a request; reset in tests. */
const uniqueHits = new Map<string, Set<string>>();

export function resetOemUniqueMeterForTests(): void {
  uniqueHits.clear();
}

export function oemBillingMonthKey(now = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function oemPeriodBounds(now = new Date()): { start: Date; end: Date } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start, end };
}

function bucketKey(tenantId: string, now = new Date()): string {
  return `${tenantId}|${oemBillingMonthKey(now)}`;
}

export function normalizeObservableKey(type: string, value: string): string {
  return `${type.toLowerCase()}:${value.trim().toLowerCase()}`;
}

/**
 * Record a unique-observable hit. Returns whether this was a *new* unique in the month
 * (billable) and the updated snapshot.
 */
export function recordOemUniqueObservable(input: {
  tenantId: string;
  plan: OemPlan;
  type: string;
  value: string;
  now?: Date;
}): { isNewUnique: boolean; snapshot: OemUsageSnapshot } {
  const now = input.now ?? new Date();
  const key = bucketKey(input.tenantId, now);
  let set = uniqueHits.get(key);
  if (!set) {
    set = new Set();
    uniqueHits.set(key, set);
  }
  const obs = normalizeObservableKey(input.type, input.value);
  const isNewUnique = !set.has(obs);
  if (isNewUnique) set.add(obs);
  return {
    isNewUnique,
    snapshot: buildOemUsageSnapshot({
      tenantId: input.tenantId,
      plan: input.plan,
      now,
    }),
  };
}

export function buildOemUsageSnapshot(input: {
  tenantId: string;
  plan: OemPlan;
  now?: Date;
}): OemUsageSnapshot {
  const plan = normalizeOemPlan(input.plan);
  const now = input.now ?? new Date();
  const { start, end } = oemPeriodBounds(now);
  const used = uniqueHits.get(bucketKey(input.tenantId, now))?.size ?? 0;
  const limit = OEM_UNIQUE_OBSERVABLES_MONTHLY[plan];
  const remaining = Number.isFinite(limit) ? Math.max(0, limit - used) : null;
  const overageUnits = Number.isFinite(limit) ? Math.max(0, used - limit) : 0;
  const ratio = Number.isFinite(limit) && limit > 0 ? used / limit : 0;

  return {
    plan,
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
    uniqueUsed: used,
    uniqueLimit: limit,
    uniqueRemaining: remaining,
    overageUnits,
    overageUsdPerUnit: OEM_OVERAGE_USD[plan],
    softCapped: true,
    alertAt80: ratio >= 0.8,
    alertAt100: ratio >= 1,
  };
}

/** Usage / rate-limit headers for OEM responses. Never use to hard-block. */
export function oemUsageHeaders(snapshot: OemUsageSnapshot): Record<string, string> {
  const headers: Record<string, string> = {
    "X-Intellescope-Usage-Plan": snapshot.plan,
    "X-Intellescope-Usage-Unique-Used": String(snapshot.uniqueUsed),
    "X-Intellescope-Usage-Unique-Limit": Number.isFinite(snapshot.uniqueLimit)
      ? String(snapshot.uniqueLimit)
      : "unlimited",
    "X-Intellescope-Usage-Period-End": snapshot.periodEnd,
    "X-Intellescope-Usage-Soft-Cap": "1",
  };
  if (snapshot.uniqueRemaining != null) {
    headers["X-Intellescope-Usage-Unique-Remaining"] = String(snapshot.uniqueRemaining);
  }
  if (snapshot.alertAt80) headers["X-Intellescope-Usage-Alert"] = snapshot.alertAt100 ? "100" : "80";
  return headers;
}
