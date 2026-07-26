/**
 * Lookup subscription tiers and quotas (analyst_ide only — not enterprise).
 *
 * Meter originating lookups (and shared pool peers), never permalink views.
 * Free keeps full verdict decomposition; gate volume and convenience instead.
 *
 * Shared usage pool = lookups + CVE/malware searches + bulk rows + agent turns.
 * Free: monthly pool + daily ceiling. Analyst: monthly pool (no daily ceiling).
 * Max is retired from sale; existing Max tenants keep grandfathered limits.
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

export type LookupExportFormatId = "markdown" | "csv" | "stix";

export interface IdePlanLimits {
  /** Monthly shared-pool cap (lookups + bulk + agent). */
  lookupsMonthly: number;
  /**
   * Daily ceiling on the shared pool. Free uses 10; Analyst/Max use Infinity
   * (monthly pool is the only hard stop).
   */
  lookupsDailyMax: number;
  /** Per-day brief allowance. */
  briefs: number;
  /** Per-day report allowance. */
  reports: number;
  /**
   * @deprecated Agent turns share the lookups pool. Kept for plan-table compat.
   */
  agentTokens: number;
  /** Per-day manual "Refresh from sources" allowance. */
  manualRefreshes: number;
  bulkLookup: boolean;
  compare: boolean;
  /** Personal API tokens + remote MCP — Analyst (and grandfathered Max) only. */
  apiAccess: boolean;
  /** History rows retained in the sidebar / list. */
  historyLimit: number;
  /** Copy-as formats allowed on this plan. */
  exportFormats: readonly LookupExportFormatId[];
  /**
   * Opt-in overage USD per originating lookup above the monthly pool.
   * Cap defaults to zero (hard block) until the account enables a positive cap.
   * Stripe meter wiring is separate — this is the product contract.
   */
  overageUsdPerUnit: number | null;
}

export const IDE_PLAN_LIMITS: Record<IdePlan, IdePlanLimits> = {
  free: {
    lookupsMonthly: 40,
    lookupsDailyMax: 10,
    briefs: 10,
    reports: 3,
    agentTokens: 50_000,
    manualRefreshes: 0,
    bulkLookup: false,
    compare: true,
    apiAccess: false,
    historyLimit: 10,
    exportFormats: ["markdown"],
    overageUsdPerUnit: null,
  },
  pro: {
    // Product name: Analyst ($49/mo). Internal id stays `pro` for Stripe/DB.
    lookupsMonthly: 600,
    lookupsDailyMax: Number.POSITIVE_INFINITY,
    briefs: 200,
    reports: 50,
    agentTokens: 500_000,
    manualRefreshes: 20,
    bulkLookup: true,
    compare: true,
    apiAccess: true,
    historyLimit: Number.POSITIVE_INFINITY,
    exportFormats: ["markdown", "csv", "stix"],
    overageUsdPerUnit: 0.15,
  },
  max: {
    // Retired from sale — grandfathered tenants only.
    lookupsMonthly: 3_000,
    lookupsDailyMax: Number.POSITIVE_INFINITY,
    briefs: Number.POSITIVE_INFINITY,
    reports: Number.POSITIVE_INFINITY,
    agentTokens: 1_500_000,
    manualRefreshes: 40,
    bulkLookup: true,
    compare: true,
    apiAccess: true,
    historyLimit: Number.POSITIVE_INFINITY,
    exportFormats: ["markdown", "csv", "stix"],
    overageUsdPerUnit: 0.15,
  },
};

/** Plans offered on signup / upgrade UI (Max retired). */
export const IDE_PLANS_FOR_SALE: readonly IdePlan[] = ["free", "pro"];

export const IDE_PLAN_LABEL: Record<IdePlan, string> = {
  free: "Free",
  pro: "Analyst",
  max: "Max",
};

/** Plan picker / upgrade card blurbs. */
export const IDE_PLAN_SUMMARY: Record<IdePlan, string> = {
  free: "40 lookups/mo · full verdict reasoning",
  pro: "600 lookups/mo · refresh, bulk, API & MCP",
  max: "Grandfathered — no longer offered",
};

export function normalizeIdePlan(raw: string | null | undefined): IdePlan {
  if (raw === "pro" || raw === "max") return raw;
  return "free";
}

/** True when the plan may mint and use Lookup personal API tokens / remote MCP. */
export function planAllowsLookupApiAccess(plan: IdePlan): boolean {
  return IDE_PLAN_LIMITS[plan].apiAccess;
}

export function planAllowsBulkLookup(plan: IdePlan): boolean {
  return IDE_PLAN_LIMITS[plan].bulkLookup;
}

export function planExportFormats(plan: IdePlan): readonly LookupExportFormatId[] {
  return IDE_PLAN_LIMITS[plan].exportFormats;
}

export function planHistoryLimit(plan: IdePlan): number {
  return IDE_PLAN_LIMITS[plan].historyLimit;
}

export function isUnlimited(limit: number): boolean {
  return !Number.isFinite(limit);
}

/**
 * Shared-pool kinds are monthly-capped (and Free also has a daily ceiling).
 * Briefs / reports / refreshes stay daily-only.
 */
export function quotaIsMonthlyPaced(_plan: IdePlan, kind: UsageKind): boolean {
  return kind === "lookup" || kind === "bulk_row" || kind === "agent_message";
}
