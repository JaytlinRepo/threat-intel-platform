import type { IdePlan, UsageKind } from "./plans";
import { IDE_PLAN_LIMITS, isUnlimited, normalizeIdePlan } from "./plans";

export type UsageResetCadence = "daily" | "monthly";

export interface UsageSummary {
  plan: IdePlan;
  /** How the allowance resets — Free is a fresh daily bucket; paid is monthly. */
  resetCadence: UsageResetCadence;
  periodStart: string;
  periodEnd: string;
  used: Record<UsageKind, number>;
  limits: Record<UsageKind, number>;
}

const USAGE_KINDS: UsageKind[] = [
  "lookup",
  "brief",
  "report",
  "agent_message",
  "bulk_row",
];

export function usageLimitForPlan(plan: IdePlan, kind: UsageKind): number {
  const limits = IDE_PLAN_LIMITS[plan];
  switch (kind) {
    case "lookup":
      return limits.lookups;
    case "brief":
      return limits.briefs;
    case "report":
      return limits.reports;
    case "agent_message":
      return limits.agentMessages;
    case "bulk_row":
      return limits.bulkLookup ? limits.lookups : 0;
    case "plan_change":
      return 0;
    default:
      return 0;
  }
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

/** Start of the current UTC day — the Free tier's rolling daily allowance window. */
export function startOfUtcDay(anchor?: Date | null): Date {
  const now = anchor ?? new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
  );
}

export function usageResetCadence(plan: IdePlan): UsageResetCadence {
  return normalizeIdePlan(plan) === "free" ? "daily" : "monthly";
}

/**
 * The usage window a plan is counted against. Free resets every UTC day so it
 * can become a daily habit without a burst-abuse ceiling; paid tiers keep the
 * monthly billing-aligned window.
 */
export function usagePeriodStartForPlan(
  plan: IdePlan,
  monthlyStart?: Date | null,
  anchor?: Date | null
): Date {
  if (usageResetCadence(plan) === "daily") return startOfUtcDay(anchor);
  return monthlyStart ?? currentUsagePeriodStart(anchor);
}

export function buildUsageSummary(input: {
  plan: IdePlan;
  periodStart: Date;
  used: Partial<Record<UsageKind, number>>;
}): UsageSummary {
  const plan = normalizeIdePlan(input.plan);
  const cadence = usageResetCadence(plan);
  const periodEnd =
    cadence === "daily"
      ? new Date(input.periodStart.getTime() + 24 * 60 * 60 * 1000)
      : nextUsagePeriodStart(input.periodStart);
  const used = Object.fromEntries(
    USAGE_KINDS.map((kind) => [kind, input.used[kind] ?? 0])
  ) as Record<UsageKind, number>;
  const limits = Object.fromEntries(
    USAGE_KINDS.map((kind) => [kind, usageLimitForPlan(plan, kind)])
  ) as Record<UsageKind, number>;
  return {
    plan,
    resetCadence: cadence,
    periodStart: input.periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    used,
    limits,
  };
}

export function quotaExceeded(
  plan: IdePlan,
  kind: UsageKind,
  used: number,
  requested = 1
): boolean {
  const limit = usageLimitForPlan(plan, kind);
  if (kind === "bulk_row" && !IDE_PLAN_LIMITS[plan].bulkLookup) return true;
  if (isUnlimited(limit)) return false;
  return used + requested > limit;
}

export function quotaRemaining(plan: IdePlan, kind: UsageKind, used: number): number {
  const limit = usageLimitForPlan(plan, kind);
  if (isUnlimited(limit)) return Number.POSITIVE_INFINITY;
  return Math.max(0, limit - used);
}
