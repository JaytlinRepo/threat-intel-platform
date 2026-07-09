/**
 * Lookup subscription tiers and quotas.
 *
 * Free resets **daily** (a fresh allowance every UTC day) so it can become a
 * daily habit and be evaluated on a real investigation without a monthly wall;
 * Pro and Max reset **monthly**. See `usagePeriodStartForPlan` in usage-math.
 */

export type IdePlan = "free" | "pro" | "max";

export type UsageKind = "lookup" | "brief" | "report" | "agent_message" | "bulk_row" | "plan_change";

export interface IdePlanLimits {
  lookups: number;
  briefs: number;
  reports: number;
  agentMessages: number;
  historyDays: number;
  bulkLookup: boolean;
  compare: boolean;
}

export const IDE_PLAN_LIMITS: Record<IdePlan, IdePlanLimits> = {
  // Free — per-day allowance (resets 00:00 UTC).
  free: {
    lookups: 10,
    briefs: 10,
    reports: 3,
    agentMessages: 25,
    historyDays: 7,
    bulkLookup: false,
    compare: true,
  },
  pro: {
    lookups: 100,
    briefs: 200,
    reports: 50,
    agentMessages: 500,
    historyDays: 90,
    bulkLookup: true,
    compare: true,
  },
  max: {
    lookups: 1_000,
    briefs: Number.POSITIVE_INFINITY,
    reports: Number.POSITIVE_INFINITY,
    agentMessages: Number.POSITIVE_INFINITY,
    historyDays: 365,
    bulkLookup: true,
    compare: true,
  },
};

export const IDE_PLAN_LABEL: Record<IdePlan, string> = {
  free: "Free",
  pro: "Pro",
  max: "Max",
};

export function normalizeIdePlan(raw: string | null | undefined): IdePlan {
  if (raw === "pro" || raw === "max") return raw;
  return "free";
}

export function isUnlimited(limit: number): boolean {
  return !Number.isFinite(limit);
}
