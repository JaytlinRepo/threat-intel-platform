/**
 * Enterprise platform list pricing — sales-led, per-seat at Lookup Pro/Max rates.
 * Soft usage allotments (seats × tier quotas); excess is billed as overage, not blocked.
 * Separate Stripe prices from freemium Lookup — quotes / invoices / portal only.
 */

import type { IdePlan, UsageKind } from "@/lib/ide/plans";
import { planQuotaLimit } from "@/lib/ide/usage-math";
import { stripeEnv } from "./env";
import { PLAN_PRICING_USD, type BillingInterval } from "./pricing";

export type EnterpriseTier = Exclude<IdePlan, "free">;

/** Per-seat licensed rates — match Lookup Pro/Max list prices. */
export const ENTERPRISE_SEAT_PRICING_USD: Record<
  EnterpriseTier,
  { monthly: number; annual: number }
> = {
  pro: { monthly: PLAN_PRICING_USD.pro!.monthly, annual: PLAN_PRICING_USD.pro!.annual },
  max: { monthly: PLAN_PRICING_USD.max!.monthly, annual: PLAN_PRICING_USD.max!.annual },
};

export type EnterpriseOverageKind =
  | "shared_usage"
  | "brief"
  | "report"
  | "manual_refresh";

/** USD per unit above the soft included allotment (billed monthly via metered prices). */
export const ENTERPRISE_OVERAGE_USD: Record<EnterpriseOverageKind, number> = {
  /** Lookups + bulk rows + agent turns above seats × tier daily shared pool. */
  shared_usage: 0.2,
  brief: 0.1,
  report: 0.5,
  manual_refresh: 0.25,
};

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

/** Lookup freemium hard-caps; enterprise soft-includes and bills overage. */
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
 * Soft included units for a billing day (UTC) — seats × Lookup tier daily quota.
 * Unlimited tier quotas stay unlimited (no overage for that meter).
 */
export function enterpriseIncludedUnits(
  tier: EnterpriseTier,
  seats: number,
  kind: UsageKind
): number {
  const seatCount = Math.max(1, Math.floor(seats));
  const perSeat = planQuotaLimit(tier, kind);
  if (!Number.isFinite(perSeat)) return Number.POSITIVE_INFINITY;
  return seatCount * perSeat;
}

export function enterpriseOverageUnits(included: number, used: number): number {
  if (!Number.isFinite(included)) return 0;
  return Math.max(0, Math.floor(used) - Math.floor(included));
}

export function formatEnterpriseSeatPrice(
  tier: EnterpriseTier,
  interval: BillingInterval
): string {
  const amount = ENTERPRISE_SEAT_PRICING_USD[tier][interval];
  return interval === "monthly" ? `$${amount}/seat/mo` : `$${amount}/seat/yr`;
}

export function formatEnterpriseSeatPriceOptions(tier: EnterpriseTier): string {
  return `${formatEnterpriseSeatPrice(tier, "monthly")} · ${formatEnterpriseSeatPrice(tier, "annual")}`;
}

export function enterpriseSeatListTotalUsd(
  tier: EnterpriseTier,
  seats: number,
  interval: BillingInterval
): number {
  if (!Number.isFinite(seats) || seats < 1) {
    throw new Error("Enterprise seat count must be at least 1");
  }
  return Math.floor(seats) * ENTERPRISE_SEAT_PRICING_USD[tier][interval];
}
