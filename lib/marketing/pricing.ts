/**
 * Public pricing catalog for /pricing. Sourced from the live plan limits and
 * Stripe list prices so the marketing page cannot drift from billing.
 *
 * Lookup column: Free + Analyst only (Max retired). Enterprise is separate.
 */

import {
  IDE_PLAN_LABEL,
  IDE_PLAN_LIMITS,
  IDE_PLAN_SUMMARY,
  IDE_PLANS_FOR_SALE,
  isUnlimited,
  type IdePlan,
} from "@/lib/ide/plans";
import {
  ENTERPRISE_SEAT_PRICING_USD,
  PLATFORM_LIST_PRICING_USD,
  type EnterpriseTier,
} from "@/lib/stripe/enterprise-pricing";
import { PLAN_PRICING_USD, type BillingInterval } from "@/lib/stripe/pricing";
import {
  OEM_FEATURES,
  OEM_LIST_PRICING_USD,
  OEM_OVERAGE_USD,
  OEM_PLAN_LABEL,
  OEM_PLAN_SUMMARY,
  OEM_UNIQUE_OBSERVABLES_MONTHLY,
  type OemPlan,
} from "@/lib/oem/plans";

export type PublicLookupPlanId = IdePlan;
export type PublicEnterprisePlanId = EnterpriseTier;

export interface PublicPlanFeature {
  label: string;
}

export interface PublicLookupPlan {
  id: PublicLookupPlanId;
  name: string;
  summary: string;
  /** Highlighted as the usual starting paid tier. */
  featured?: boolean;
  ctaLabel: string;
  ctaHref: string;
  features: PublicPlanFeature[];
  price: { monthly: number; annual: number } | null;
}

export interface PublicEnterprisePlan {
  id: PublicEnterprisePlanId;
  name: string;
  summary: string;
  featured?: boolean;
  features: PublicPlanFeature[];
  /** Annual-contract list; monthly shown as list/12. */
  listPrice: { monthly: number; annual: number };
  /** @deprecated Alias of listPrice for older pricing UI. */
  seatPrice: { monthly: number; annual: number };
}

function formatMonthlyQuota(limit: number, unit: string): string {
  if (isUnlimited(limit)) return `Unlimited ${unit}`;
  return `${limit.toLocaleString()} ${unit}/mo`;
}

function formatDailyQuota(limit: number, unit: string): string {
  if (isUnlimited(limit)) return `Unlimited ${unit}/day`;
  return `${limit.toLocaleString()} ${unit}/day`;
}

function lookupFeatures(plan: IdePlan): PublicPlanFeature[] {
  const limits = IDE_PLAN_LIMITS[plan];
  const features: PublicPlanFeature[] = [
    { label: formatMonthlyQuota(limits.lookupsMonthly, "lookups") },
  ];
  if (!isUnlimited(limits.lookupsDailyMax)) {
    features.push({ label: `${limits.lookupsDailyMax}/day max` });
  }
  features.push({
    label:
      limits.manualRefreshes > 0
        ? formatDailyQuota(limits.manualRefreshes, "source refreshes")
        : "No manual source refreshes",
  });
  if (limits.bulkLookup) {
    features.push({ label: "Bulk lookup (100) + list upload" });
  }
  features.push({
    label:
      limits.exportFormats.length > 1
        ? "Export: Markdown, CSV, STIX"
        : "Export: Markdown",
  });
  if (limits.apiAccess) {
    features.push({ label: "API & remote MCP access" });
  }
  if (limits.overageUsdPerUnit != null) {
    features.push({
      label: `Overage $${limits.overageUsdPerUnit.toFixed(2)}/lookup (opt-in)`,
    });
  }
  return features;
}

export const PUBLIC_LOOKUP_PLANS: readonly PublicLookupPlan[] = IDE_PLANS_FOR_SALE.map(
  (id) => ({
    id,
    name: IDE_PLAN_LABEL[id],
    summary: IDE_PLAN_SUMMARY[id],
    featured: id === "pro",
    ctaLabel: id === "free" ? "Start free" : `Start ${IDE_PLAN_LABEL[id]}`,
    ctaHref: "/signup",
    features: lookupFeatures(id),
    price: PLAN_PRICING_USD[id],
  })
);

export const PUBLIC_ENTERPRISE_PLANS: readonly PublicEnterprisePlan[] = [
  {
    id: "pro",
    name: "Platform",
    summary: "Defensible verdicts for regulated SOCs — volume pooled, users unlimited.",
    featured: true,
    features: [
      { label: "Unlimited users" },
      { label: "25,000 lookups / mo pooled" },
      { label: "Overage $0.20 / lookup (soft — never hard-blocked)" },
      { label: "3 connector instances" },
      { label: "Audit log, SSO, tenant isolation" },
    ],
    listPrice: PLATFORM_LIST_PRICING_USD.pro,
    seatPrice: PLATFORM_LIST_PRICING_USD.pro,
  },
  {
    id: "max",
    name: "Platform Scale",
    summary: "Higher volume, unlimited connectors, data residency, named CSM.",
    features: [
      { label: "Unlimited users" },
      { label: "100,000 lookups / mo pooled" },
      { label: "Overage $0.15 / lookup (soft — never hard-blocked)" },
      { label: "Unlimited connector instances" },
      { label: "Data residency · priority support" },
    ],
    listPrice: PLATFORM_LIST_PRICING_USD.max,
    seatPrice: PLATFORM_LIST_PRICING_USD.max,
  },
];

export interface PublicOemPlan {
  id: OemPlan;
  name: string;
  summary: string;
  featured?: boolean;
  features: PublicPlanFeature[];
  priceLabel: string;
}

function oemFeatureLabels(plan: OemPlan): PublicPlanFeature[] {
  const limit = OEM_UNIQUE_OBSERVABLES_MONTHLY[plan];
  const features: PublicPlanFeature[] = [
    {
      label: Number.isFinite(limit)
        ? `${limit.toLocaleString()} unique observables / mo`
        : "Negotiated unique observables",
    },
  ];
  const overage = OEM_OVERAGE_USD[plan];
  if (overage != null) {
    features.push({ label: `Overage $${overage.toFixed(2)} / unique (soft)` });
  }
  if (OEM_FEATURES[plan].webhooks) features.push({ label: "Verdict-change webhooks" });
  if (OEM_FEATURES[plan].sla) features.push({ label: `SLA ${OEM_FEATURES[plan].sla}` });
  if (OEM_FEATURES[plan].attributionRequired) {
    features.push({ label: "Attribution required" });
  }
  if (OEM_FEATURES[plan].redistributionRights) {
    features.push({ label: "Redistribution + white-label rights" });
  } else {
    features.push({ label: "No redistribution rights" });
  }
  return features;
}

export const PUBLIC_OEM_PLANS: readonly PublicOemPlan[] = (
  ["developer", "build", "volume", "oem"] as const
).map((id) => {
  const list = OEM_LIST_PRICING_USD[id];
  let priceLabel = "Contact sales";
  if (list.monthly === 0) priceLabel = "Free";
  else if (list.monthly != null) priceLabel = `$${list.monthly.toLocaleString("en-US")} / mo`;
  else if (list.annualMin != null && list.annualMax != null) {
    priceLabel = `$${Math.round(list.annualMin / 1000)}–${Math.round(list.annualMax / 1000)}K / yr`;
  }
  return {
    id,
    name: OEM_PLAN_LABEL[id],
    summary: OEM_PLAN_SUMMARY[id],
    featured: id === "build",
    features: oemFeatureLabels(id),
    priceLabel,
  };
});

export function formatPublicPrice(
  amount: number,
  interval: BillingInterval,
  unit?: "seat"
): string {
  const { amountLabel, unitLabel } = publicPriceParts(amount, interval, unit);
  return `${amountLabel} ${unitLabel}`;
}

/** Parts for hierarchical price display — amount is primary; unit/period are secondary. */
export function publicPriceParts(
  amount: number,
  interval: BillingInterval,
  unit?: "seat"
): { amountLabel: string; unitLabel: string } {
  const period = interval === "monthly" ? "mo" : "yr";
  return {
    amountLabel: `$${amount.toLocaleString("en-US")}`,
    unitLabel: unit === "seat" ? `per seat / ${period}` : `/ ${period}`,
  };
}

export function annualSavingsPercent(
  monthly: number,
  annual: number
): number | null {
  if (monthly <= 0 || annual <= 0) return null;
  const yearlyAtMonthly = monthly * 12;
  if (yearlyAtMonthly <= annual) return null;
  return Math.round(((yearlyAtMonthly - annual) / yearlyAtMonthly) * 100);
}
