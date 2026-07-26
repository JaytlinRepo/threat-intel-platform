/**
 * Platform list pricing — sales-led, volume + connector instances (not seats).
 * Soft usage allotments; excess is billed as overage, never hard-blocked.
 * Internal tier ids stay `pro` / `max` for Stripe/DB continuity:
 *   pro  → Platform
 *   max  → Platform Scale
 */

import type { IdePlan, UsageKind } from "@/lib/ide/plans";
import { planQuotaLimit } from "@/lib/ide/usage-math";
import { stripeEnv } from "./env";
import type { BillingInterval } from "./pricing";

export type EnterpriseTier = Exclude<IdePlan, "free">;

/** Customer-facing tier names. */
export const PLATFORM_TIER_LABEL: Record<EnterpriseTier, string> = {
  pro: "Platform",
  max: "Platform Scale",
};

/** Annual list price (USD). Platform is annual-contract; monthly is list/12 for display. */
export const PLATFORM_LIST_PRICING_USD: Record<
  EnterpriseTier,
  { monthly: number; annual: number }
> = {
  pro: { monthly: 5_000, annual: 60_000 },
  max: { monthly: 10_000, annual: 120_000 },
};

/** @deprecated Use PLATFORM_LIST_PRICING_USD — kept for older call sites. */
export const ENTERPRISE_SEAT_PRICING_USD = PLATFORM_LIST_PRICING_USD;

/** Soft included lookups / mo (pooled tenant-wide). */
export const PLATFORM_LOOKUPS_MONTHLY: Record<EnterpriseTier, number> = {
  pro: 25_000,
  max: 100_000,
};

/** Soft included connector instances (active integrations). Infinity = unlimited. */
export const PLATFORM_CONNECTOR_INSTANCES: Record<EnterpriseTier, number> = {
  pro: 3,
  max: Number.POSITIVE_INFINITY,
};

export type EnterpriseOverageKind =
  | "shared_usage"
  | "brief"
  | "report"
  | "manual_refresh";

/** USD per originating lookup above the monthly pool (tier-specific for shared). */
export const PLATFORM_SHARED_OVERAGE_USD: Record<EnterpriseTier, number> = {
  pro: 0.2,
  max: 0.15,
};

/** USD per unit for non-shared meters (same across tiers). */
export const ENTERPRISE_OVERAGE_USD: Record<EnterpriseOverageKind, number> = {
  shared_usage: 0.2,
  brief: 0.1,
  report: 0.5,
  manual_refresh: 0.25,
};

export function platformSharedOverageUsd(tier: EnterpriseTier): number {
  return PLATFORM_SHARED_OVERAGE_USD[tier];
}

const SEAT_PRICE_ENV_KEYS: Record<EnterpriseTier, Record<BillingInterval, string>> = {
  pro: {
    monthly: "STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_MONTHLY",
    annual: "STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_ANNUAL",
  },
  max: {
    monthly: "STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_MONTHLY",
    annual: "STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_ANNUAL",
  },
};

const OVERAGE_PRICE_ENV_KEYS: Record<EnterpriseOverageKind, string> = {
  shared_usage: "STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_SHARED",
  brief: "STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_BRIEF",
  report: "STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_REPORT",
  manual_refresh: "STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_MANUAL_REFRESH",
};

export function normalizeEnterpriseTier(raw: string | null | undefined): EnterpriseTier {
  return raw === "max" ? "max" : "pro";
}

/** Stripe Billing Meter event_name values — must match setup script meters. */
export const ENTERPRISE_OVERAGE_EVENT_NAME: Record<EnterpriseOverageKind, string> = {
  shared_usage: "enterprise_overage_shared_usage",
  brief: "enterprise_overage_brief",
  report: "enterprise_overage_report",
  manual_refresh: "enterprise_overage_manual_refresh",
};

export function enterpriseSeatPriceEnvVarName(
  tier: EnterpriseTier,
  interval: BillingInterval
): string {
  return SEAT_PRICE_ENV_KEYS[tier][interval];
}

export function enterpriseSeatPriceId(
  tier: EnterpriseTier,
  interval: BillingInterval
): string | null {
  return stripeEnv(SEAT_PRICE_ENV_KEYS[tier][interval]);
}

export function enterpriseOveragePriceId(kind: EnterpriseOverageKind): string | null {
  return stripeEnv(OVERAGE_PRICE_ENV_KEYS[kind]);
}

export function enterprisePortalConfigurationId(): string | null {
  return stripeEnv("STRIPE_PORTAL_CONFIGURATION_ID_ENTERPRISE");
}

export function isEnterpriseStripeCatalogConfigured(): boolean {
  if (!stripeEnv("STRIPE_SECRET_KEY")) return false;
  for (const tier of ["pro", "max"] as const) {
    for (const interval of ["monthly", "annual"] as const) {
      if (!enterpriseSeatPriceId(tier, interval)) return false;
    }
  }
  for (const kind of Object.keys(OVERAGE_PRICE_ENV_KEYS) as EnterpriseOverageKind[]) {
    if (!enterpriseOveragePriceId(kind)) return false;
  }
  return true;
}

/** Lookup freemium hard-caps; Platform soft-includes and bills overage. */
export function enterpriseUsageIsSoftCapped(
  productKind: string | null | undefined
): boolean {
  return productKind === "enterprise";
}

export function overageKindForUsage(kind: UsageKind): EnterpriseOverageKind | null {
  switch (kind) {
    case "lookup":
    case "bulk_row":
    case "agent_message":
      return "shared_usage";
    case "brief":
      return "brief";
    case "report":
      return "report";
    case "manual_refresh":
      return "manual_refresh";
    default:
      return null;
  }
}

/**
 * Soft included units for the billing month — tenant-wide pool.
 * Shared usage ignores seat count (unlimited users); other meters stay
 * generous soft allotments derived from the legacy per-seat daily tables.
 */
export function enterpriseIncludedUnits(
  tier: EnterpriseTier,
  _seats: number,
  kind: UsageKind
): number {
  if (kind === "lookup" || kind === "bulk_row" || kind === "agent_message") {
    return PLATFORM_LOOKUPS_MONTHLY[tier];
  }
  const perSeat = planQuotaLimit(tier, kind);
  if (!Number.isFinite(perSeat)) return Number.POSITIVE_INFINITY;
  // Soft allotment for briefs/reports/refresh — not the product headline meter.
  return perSeat * 30;
}

export function enterpriseOverageUnits(included: number, used: number): number {
  if (!Number.isFinite(included)) return 0;
  return Math.max(0, Math.floor(used) - Math.floor(included));
}

export function formatPlatformListPrice(
  tier: EnterpriseTier,
  interval: BillingInterval
): string {
  const amount = PLATFORM_LIST_PRICING_USD[tier][interval];
  return interval === "monthly"
    ? `$${amount.toLocaleString("en-US")} / mo`
    : `$${amount.toLocaleString("en-US")} / yr`;
}

/** @deprecated Prefer formatPlatformListPrice */
export function formatEnterpriseSeatPrice(
  tier: EnterpriseTier,
  interval: BillingInterval
): string {
  return formatPlatformListPrice(tier, interval);
}

export function formatEnterpriseSeatPriceOptions(tier: EnterpriseTier): string {
  return `${formatPlatformListPrice(tier, "monthly")} · ${formatPlatformListPrice(tier, "annual")}`;
}

/** List ACV for quotes — seats no longer multiply (unlimited users). */
export function enterpriseSeatListTotalUsd(
  tier: EnterpriseTier,
  _seats: number,
  interval: BillingInterval
): number {
  return PLATFORM_LIST_PRICING_USD[tier][interval];
}

export function platformConnectorInstanceLimit(tier: EnterpriseTier): number {
  return PLATFORM_CONNECTOR_INSTANCES[tier];
}
