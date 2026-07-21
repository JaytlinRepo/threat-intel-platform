/**
 * Lookup subscription tiers and quotas.
 *
 * Lookups, CVE searches, agent turns, and bulk rows share one per-day pool
 * (`lookups`, 00:00 UTC). Briefs, reports, and manual enrichment refresh are
 * separate daily budgets. Lookup history is kept indefinitely on every tier
 * and survives plan changes.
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
  /** Per-day shared pool (lookups + CVE searches + bulk rows + agent turns). */
  lookups: number;
  /** Per-day brief allowance. */
  briefs: number;
  /** Per-day report allowance. */
  reports: number;
  /**
   * @deprecated Agent turns share `lookups`. Kept for plan-table compatibility.
   */
  agentTokens: number;
  /** Per-day manual "Refresh from sources" allowance (separate from lookups). */
  manualRefreshes: number;
  bulkLookup: boolean;
  compare: boolean;
  /** Personal API tokens + remote MCP (`/api/lookup/mcp`) — Pro and Max only. */
  apiAccess: boolean;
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
    apiAccess: false,
  },
  pro: {
    lookups: 30,
    briefs: 200,
    reports: 50,
    agentTokens: 500_000,
    manualRefreshes: 10,
    bulkLookup: true,
    compare: true,
    apiAccess: true,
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
    apiAccess: true,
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

/** True when the plan may mint and use Lookup personal API tokens / remote MCP. */
export function planAllowsLookupApiAccess(plan: IdePlan): boolean {
  return IDE_PLAN_LIMITS[plan].apiAccess;
}

export function isUnlimited(limit: number): boolean {
  return !Number.isFinite(limit);
}

/** No quotas are monthly-paced; all meter windows are the UTC day. */
export function quotaIsMonthlyPaced(_plan: IdePlan, _kind: UsageKind): boolean {
  return false;
}
