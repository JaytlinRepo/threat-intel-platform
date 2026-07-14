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
  /** Meter window — always the UTC day for the usage bars. */
  resetCadence: UsageResetCadence;
  periodStart: string;
  periodEnd: string;
  used: Record<UsageKind, number>;
  /** Effective limits for the meter window (agent tokens paced on Pro/Max). */
  limits: Record<UsageKind, number>;
  /** Lookups + bulk rows + agent turns against the shared lookups limit. */
  sharedUsed: number;
  sharedLimit: number;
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

/** Raw plan table value (daily for most quotas; monthly for Pro/Max agent tokens). */
export function planQuotaLimit(plan: IdePlan, kind: UsageKind): number {
  const limits = IDE_PLAN_LIMITS[plan];
  switch (kind) {
    case "lookup":
      return limits.lookups;
    case "agent_message":
      // Agent turns share the lookups pool (one unit per turn).
      return limits.lookups;
    case "brief":
      return limits.briefs;
    case "report":
      return limits.reports;
    case "bulk_row":
      return limits.bulkLookup ? limits.lookups : 0;
    case "manual_refresh":
      return limits.manualRefreshes;
    case "plan_change":
      return 0;
    default:
      return 0;
  }
}

/** Limit enforced against the UTC-day meter window. */
export function usageLimitForPlan(
  plan: IdePlan,
  kind: UsageKind,
  anchor?: Date | null
): number {
  const raw = planQuotaLimit(plan, kind);
  if (!quotaIsMonthlyPaced(plan, kind)) return raw;
  return dailyAllowanceFromMonthly(raw, anchor);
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

/** Meter window cadence — every plan uses a fresh UTC daily bucket. */
export function usageResetCadence(_plan: IdePlan): UsageResetCadence {
  return "daily";
}

/**
 * The usage window counted for the daily meter. All tiers use the UTC day;
 * Pro/Max agent tokens additionally hard-cap against the billing month.
 */
export function usagePeriodStartForPlan(
  plan: IdePlan,
  _monthlyStart?: Date | null,
  anchor?: Date | null
): Date {
  if (usageResetCadence(plan) === "daily") return startOfUtcDay(anchor);
  return _monthlyStart ?? currentUsagePeriodStart(anchor);
}

/** Billing/calendar month start used for Pro/Max agent-token hard caps. */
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
  const limits = Object.fromEntries(
    USAGE_KINDS.map((kind) => [kind, usageLimitForPlan(plan, kind, anchor)])
  ) as Record<UsageKind, number>;
  limits.plan_change = 0;
  const sharedUsed = sharedUsageUsed(used);
  const sharedLimit = usageLimitForPlan(plan, "lookup", anchor);
  return {
    plan,
    resetCadence: cadence,
    periodStart: input.periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    used,
    limits,
    sharedUsed,
    sharedLimit,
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
 * @param used - For shared kinds, pass the full used-by-kind map (or a number
 *   already equal to the shared pool total). For other kinds, pass that kind's count.
 * @param anchor - Day used to pace Pro/Max monthly → daily allowances.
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

/** Hard monthly cap for Pro/Max agent tokens (no-op for other kinds / Free). */
export function monthlyQuotaExceeded(
  plan: IdePlan,
  kind: UsageKind,
  used: number | Partial<Record<UsageKind, number>>,
  requested = 1
): boolean {
  if (!quotaIsMonthlyPaced(plan, kind)) return false;
  const limit = planQuotaLimit(plan, kind);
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
  if (isUnlimited(summary.sharedLimit)) return false;
  return summary.sharedUsed >= summary.sharedLimit;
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
