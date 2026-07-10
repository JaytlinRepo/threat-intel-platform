/**
 * Lookup subscription tiers and quotas.
 *
 * Lookups, briefs, reports, and manual refreshes are true per-day allowances
 * (00:00 UTC). Agent tokens on Pro/Max are monthly totals paced into a daily
 * allowance of ceil(monthly / daysInUtcMonth), with the monthly total as a
 * hard cap. Free agent tokens stay a true daily bucket. Lookups and bulk
 * rows share one pool (`lookups`); manual enrichment refresh is a separate
 * daily budget (`manualRefreshes`). Lookup history is kept indefinitely on
 * every tier and survives plan changes.
 */

export type IdePlan = "free" | "pro" | "max";

export type UsageKind =
  | "lookup"
  | "brief"
  | "report"
  | "agent_message"
  | "bulk_row"
  | "manual_refresh"
  | "plan_change";

export interface IdePlanLimits {
  /** Per-day shared pool (lookups + bulk rows). */
  lookups: number;
  /** Per-day brief allowance. */
  briefs: number;
  /** Per-day report allowance. */
  reports: number;
  /**
   * Agent LLM token budget. Free: per-day. Pro/Max: monthly total
   * (paced daily in usage-math).
   */
  agentTokens: number;
  /** Per-day manual "Refresh from sources" allowance (separate from lookups). */
  manualRefreshes: number;
  bulkLookup: boolean;
  compare: boolean;
}

export const IDE_PLAN_LIMITS: Record<IdePlan, IdePlanLimits> = {
  free: {
    lookups: 10,
    briefs: 10,
    reports: 3,
    agentTokens: 50_000,
    manualRefreshes: 0,
    bulkLookup: true,
    compare: true,
  },
  pro: {
    lookups: 30,
    briefs: 200,
    reports: 50,
    agentTokens: 500_000,
    manualRefreshes: 10,
    bulkLookup: true,
    compare: true,
  },
  max: {
    lookups: 100,
    briefs: Number.POSITIVE_INFINITY,
    reports: Number.POSITIVE_INFINITY,
    // 3× Pro monthly agent budget.
    agentTokens: 1_500_000,
    manualRefreshes: 20,
    bulkLookup: true,
    compare: true,
  },
};

export const IDE_PLAN_LABEL: Record<IdePlan, string> = {
  free: "Free",
  pro: "Pro",
  max: "Max",
};

/** Plan picker / upgrade card blurbs — multipliers vs Free only. */
export const IDE_PLAN_SUMMARY: Record<IdePlan, string> = {
  free: "Base usage",
  pro: "3× usage",
  max: "10× usage",
};

export function normalizeIdePlan(raw: string | null | undefined): IdePlan {
  if (raw === "pro" || raw === "max") return raw;
  return "free";
}

export function isUnlimited(limit: number): boolean {
  return !Number.isFinite(limit);
}

/** Only Pro/Max agent tokens are monthly totals paced into a daily allowance. */
export function quotaIsMonthlyPaced(plan: IdePlan, kind: UsageKind): boolean {
  return (plan === "pro" || plan === "max") && kind === "agent_message";
}
