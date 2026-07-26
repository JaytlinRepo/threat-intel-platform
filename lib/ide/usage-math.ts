import type { IdePlan, UsageKind } from "./plans";
import {
  IDE_PLAN_LIMITS,
  isUnlimited,
  normalizeIdePlan,
  quotaIsMonthlyPaced,
} from "./plans";

export type UsageResetCadence = "daily" | "monthly";

export interface UsageSummary {
  plan: IdePlan;
  /** Primary meter window for the usage bars (UTC day for Free ceiling; month for Analyst). */
  resetCadence: UsageResetCadence;
  periodStart: string;
  periodEnd: string;
  used: Record<UsageKind, number>;
  /** Effective limits for the primary meter window. */
  limits: Record<UsageKind, number>;
  /** Lookups + bulk rows + agent turns against the daily ceiling (Free) or monthly pool. */
  sharedUsed: number;
  sharedLimit: number;
  /** Month-to-date shared pool (always populated for Lookup meters). */
  monthlySharedUsed: number;
  monthlySharedLimit: number;
  /** UTC-day shared pool. */
  dailySharedUsed: number;
  dailySharedLimit: number;
  /** @deprecated Agent turns share the Usage bar; kept for summary compat. */
  agentTokensUsed: number;
  /** @deprecated Same as sharedLimit for agent turns. */
  agentTokensLimit: number;
  /** Always null — agent no longer has a separate monthly token pool. */
  monthlyAgentTokensLimit: number | null;
}

const USAGE_KINDS: UsageKind[] = [
  "lookup",
  "brief",
  "report",
  "agent_message",
  "bulk_row",
  "manual_refresh",
];

/** Event kinds that burn the shared lookups allowance. */
export const SHARED_USAGE_KINDS: readonly UsageKind[] = [
  "lookup",
  "bulk_row",
  "agent_message",
];

export function isSharedUsageKind(kind: UsageKind): boolean {
  return (SHARED_USAGE_KINDS as readonly string[]).includes(kind);
}

export function sharedUsageUsed(used: Partial<Record<UsageKind, number>>): number {
  let total = 0;
  for (const kind of SHARED_USAGE_KINDS) {
    total += used[kind] ?? 0;
  }
  return total;
}

/** Number of UTC calendar days in the month containing `anchor`. */
export function utcDaysInMonth(anchor?: Date | null): number {
  const now = anchor ?? new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
}

/**
 * Pace a monthly total into a per-day allowance.
 * Uses ceil so a full month of daily use can reach the monthly total;
 * the monthly hard cap in assertUsageAllowed prevents overshoot.
 */
export function dailyAllowanceFromMonthly(
  monthlyLimit: number,
  anchor?: Date | null
): number {
  if (isUnlimited(monthlyLimit)) return Number.POSITIVE_INFINITY;
  if (monthlyLimit <= 0) return 0;
  return Math.max(1, Math.ceil(monthlyLimit / utcDaysInMonth(anchor)));
}

/** Monthly shared-pool cap (lookups / bulk / agent). */
export function planMonthlySharedLimit(plan: IdePlan): number {
  return IDE_PLAN_LIMITS[plan].lookupsMonthly;
}

/** Daily shared-pool ceiling (Free = 10; Analyst/Max = unlimited within month). */
export function planDailySharedLimit(plan: IdePlan): number {
  return IDE_PLAN_LIMITS[plan].lookupsDailyMax;
}

/** Raw plan table value for a kind (monthly for shared; daily for others). */
export function planQuotaLimit(plan: IdePlan, kind: UsageKind): number {
  const limits = IDE_PLAN_LIMITS[plan];
  switch (kind) {
    case "lookup":
    case "agent_message":
      return limits.lookupsMonthly;
    case "brief":
      return limits.briefs;
    case "report":
      return limits.reports;
    case "bulk_row":
      return limits.bulkLookup ? limits.lookupsMonthly : 0;
    case "manual_refresh":
      return limits.manualRefreshes;
    case "plan_change":
      return 0;
    default:
      return 0;
  }
}

/**
 * Limit enforced against the UTC-day meter window.
 * Shared kinds use the daily ceiling; other kinds use their daily table value.
 */
export function usageLimitForPlan(
  plan: IdePlan,
  kind: UsageKind,
  _anchor?: Date | null
): number {
  if (isSharedUsageKind(kind)) {
    if (kind === "bulk_row" && !IDE_PLAN_LIMITS[plan].bulkLookup) return 0;
    return planDailySharedLimit(plan);
  }
  return planQuotaLimit(plan, kind);
}

export function currentUsagePeriodStart(anchor?: Date | null): Date {
  const now = anchor ?? new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

export function nextUsagePeriodStart(periodStart: Date): Date {
  return new Date(
    Date.UTC(periodStart.getUTCFullYear(), periodStart.getUTCMonth() + 1, 1, 0, 0, 0, 0)
  );
}

/** Start of the current UTC day — the rolling daily allowance window. */
export function startOfUtcDay(anchor?: Date | null): Date {
  const now = anchor ?? new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
  );
}

/**
 * Primary UI cadence: Free emphasizes the daily ceiling; Analyst/Max the month.
 */
export function usageResetCadence(plan: IdePlan): UsageResetCadence {
  return isUnlimited(planDailySharedLimit(plan)) ? "monthly" : "daily";
}

/**
 * The usage window counted for the primary meter bar.
 * Free → UTC day; Analyst/Max → billing/calendar month.
 */
export function usagePeriodStartForPlan(
  plan: IdePlan,
  monthlyStart?: Date | null,
  anchor?: Date | null
): Date {
  if (usageResetCadence(plan) === "daily") return startOfUtcDay(anchor);
  return monthlyStart ?? currentUsagePeriodStart(anchor);
}

/** Billing/calendar month start used for monthly shared-pool hard caps. */
export function monthlyUsagePeriodStart(
  monthlyStart?: Date | null,
  anchor?: Date | null
): Date {
  return monthlyStart ?? currentUsagePeriodStart(anchor);
}

export function buildUsageSummary(input: {
  plan: IdePlan;
  periodStart: Date;
  used: Partial<Record<UsageKind, number>>;
  /** Month-to-date shared usage (required for accurate Free dual meters). */
  monthlyUsed?: Partial<Record<UsageKind, number>>;
  /** Day-to-date shared usage when periodStart is monthly. */
  dailyUsed?: Partial<Record<UsageKind, number>>;
  /** Anchor for pacing (defaults to periodStart / now). */
  anchor?: Date | null;
}): UsageSummary {
  const plan = normalizeIdePlan(input.plan);
  const anchor = input.anchor ?? input.periodStart;
  const cadence = usageResetCadence(plan);
  const periodEnd =
    cadence === "daily"
      ? new Date(input.periodStart.getTime() + 24 * 60 * 60 * 1000)
      : nextUsagePeriodStart(input.periodStart);
  const used = Object.fromEntries(
    USAGE_KINDS.map((kind) => [kind, input.used[kind] ?? 0])
  ) as Record<UsageKind, number>;
  used.plan_change = input.used.plan_change ?? 0;

  const dailyUsedMap = input.dailyUsed ?? (cadence === "daily" ? used : {});
  const monthlyUsedMap = input.monthlyUsed ?? (cadence === "monthly" ? used : {});

  const limits = Object.fromEntries(
    USAGE_KINDS.map((kind) => {
      if (isSharedUsageKind(kind)) {
        return [
          kind,
          cadence === "daily" ? planDailySharedLimit(plan) : planMonthlySharedLimit(plan),
        ];
      }
      return [kind, usageLimitForPlan(plan, kind, anchor)];
    })
  ) as Record<UsageKind, number>;
  limits.plan_change = 0;

  const dailySharedUsed = sharedUsageUsed(dailyUsedMap);
  const dailySharedLimit = planDailySharedLimit(plan);
  const monthlySharedUsed = sharedUsageUsed(
    cadence === "monthly" ? used : monthlyUsedMap
  );
  const monthlySharedLimit = planMonthlySharedLimit(plan);
  const sharedUsed = cadence === "daily" ? dailySharedUsed : monthlySharedUsed;
  const sharedLimit = cadence === "daily" ? dailySharedLimit : monthlySharedLimit;

  return {
    plan,
    resetCadence: cadence,
    periodStart: input.periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    used,
    limits,
    sharedUsed,
    sharedLimit,
    monthlySharedUsed,
    monthlySharedLimit,
    dailySharedUsed,
    dailySharedLimit,
    agentTokensUsed: used.agent_message ?? 0,
    agentTokensLimit: sharedLimit,
    monthlyAgentTokensLimit: null,
  };
}

export function usedCountForKind(
  kind: UsageKind,
  used: number | Partial<Record<UsageKind, number>>
): number {
  if (typeof used === "number") return used;
  return isSharedUsageKind(kind) ? sharedUsageUsed(used) : (used[kind] ?? 0);
}

/**
 * Daily-window quota check (Free shared ceiling; daily briefs/reports/refreshes).
 */
export function quotaExceeded(
  plan: IdePlan,
  kind: UsageKind,
  used: number | Partial<Record<UsageKind, number>>,
  requested = 1,
  anchor?: Date | null
): boolean {
  const limitKind = isSharedUsageKind(kind) ? "lookup" : kind;
  const limit = usageLimitForPlan(plan, limitKind, anchor);
  if (kind === "bulk_row" && !IDE_PLAN_LIMITS[plan].bulkLookup) return true;
  if (isUnlimited(limit)) return false;
  return usedCountForKind(kind, used) + requested > limit;
}

/** Hard monthly cap for shared-pool kinds. */
export function monthlyQuotaExceeded(
  plan: IdePlan,
  kind: UsageKind,
  used: number | Partial<Record<UsageKind, number>>,
  requested = 1
): boolean {
  if (!quotaIsMonthlyPaced(plan, kind)) return false;
  const limit = planQuotaLimit(plan, kind === "bulk_row" ? "bulk_row" : "lookup");
  if (kind === "bulk_row" && !IDE_PLAN_LIMITS[plan].bulkLookup) return true;
  if (isUnlimited(limit)) return false;
  return usedCountForKind(kind, used) + requested > limit;
}

export function quotaRemaining(
  plan: IdePlan,
  kind: UsageKind,
  used: number | Partial<Record<UsageKind, number>>,
  anchor?: Date | null
): number {
  const limitKind = isSharedUsageKind(kind) ? "lookup" : kind;
  const limit = usageLimitForPlan(plan, limitKind, anchor);
  if (isUnlimited(limit)) return Number.POSITIVE_INFINITY;
  return Math.max(0, limit - usedCountForKind(kind, used));
}

/** True when the shared Usage pool (lookups + bulk + agent) is spent. */
export function isSharedUsageExhausted(summary: UsageSummary): boolean {
  if (!isUnlimited(summary.dailySharedLimit) && summary.dailySharedUsed >= summary.dailySharedLimit) {
    return true;
  }
  if (
    !isUnlimited(summary.monthlySharedLimit) &&
    summary.monthlySharedUsed >= summary.monthlySharedLimit
  ) {
    return true;
  }
  return false;
}

/** True when a non-shared meter (refresh / report) is spent. */
export function isKindUsageExhausted(
  summary: UsageSummary,
  kind: "manual_refresh" | "report" | "brief"
): boolean {
  const limit = summary.limits[kind];
  if (isUnlimited(limit)) return false;
  return (summary.used[kind] ?? 0) >= limit;
}
