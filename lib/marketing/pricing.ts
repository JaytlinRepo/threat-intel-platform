/**
 * Public pricing catalog for /pricing. Sourced from the live plan limits and
 * Stripe list prices so the marketing page cannot drift from billing.
 */

import { IDE_PLAN_LABEL, IDE_PLAN_LIMITS, IDE_PLAN_SUMMARY, type IdePlan } from "@/lib/ide/plans";
import {
  ENTERPRISE_SEAT_PRICING_USD,
  type EnterpriseTier,
} from "@/lib/stripe/enterprise-pricing";
import { PLAN_PRICING_USD, type BillingInterval } from "@/lib/stripe/pricing";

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
  seatPrice: { monthly: number; annual: number };
}

function formatQuota(limit: number, unit: string): string {
  if (!Number.isFinite(limit)) return `Unlimited ${unit}`;
  return `${limit.toLocaleString()} ${unit}/day`;
}

function lookupFeatures(plan: IdePlan): PublicPlanFeature[] {
  const limits = IDE_PLAN_LIMITS[plan];
  // Briefs, CVE/malware search, and bulk/compare are part of Lookup itself —
  // not separate product lines on the public pricing page.
  const features: PublicPlanFeature[] = [
    { label: formatQuota(limits.lookups, "lookups") },
    { label: formatQuota(limits.reports, "reports") },
    {
      label:
        limits.manualRefreshes > 0
          ? formatQuota(limits.manualRefreshes, "source refreshes")
          : "No manual source refreshes",
    },
  ];
  if (limits.apiAccess) {
    features.push({ label: "API & remote MCP access" });
  }
  return features;
}

export const PUBLIC_LOOKUP_PLANS: readonly PublicLookupPlan[] = [
  {
    id: "free",
    name: IDE_PLAN_LABEL.free,
    summary: "Try Lookup on real indicators — no card required.",
    ctaLabel: "Start free",
    ctaHref: "/signup",
    features: lookupFeatures("free"),
    price: PLAN_PRICING_USD.free,
  },
  {
    id: "pro",
    name: IDE_PLAN_LABEL.pro,
    summary: IDE_PLAN_SUMMARY.pro,
    featured: true,
    ctaLabel: "Start Pro",
    ctaHref: "/signup",
    features: lookupFeatures("pro"),
    price: PLAN_PRICING_USD.pro,
  },
  {
    id: "max",
    name: IDE_PLAN_LABEL.max,
    summary: IDE_PLAN_SUMMARY.max,
    ctaLabel: "Start Max",
    ctaHref: "/signup",
    features: lookupFeatures("max"),
    price: PLAN_PRICING_USD.max,
  },
];

export const PUBLIC_ENTERPRISE_PLANS: readonly PublicEnterprisePlan[] = [
  {
    id: "pro",
    name: "Enterprise Pro",
    summary: "Per-seat platform access for the SOC — soft quotas, overage billed.",
    featured: true,
    features: [
      { label: "Full enterprise workbench & cases" },
      { label: "Connectors, webhooks & API" },
      { label: "Soft usage allotment × seats" },
      { label: "Audit log & tenant isolation" },
    ],
    seatPrice: ENTERPRISE_SEAT_PRICING_USD.pro,
  },
  {
    id: "max",
    name: "Enterprise Max",
    summary: "Higher soft allotments for teams that live in the platform.",
    features: [
      { label: "Everything in Enterprise Pro" },
      { label: "Max-tier soft usage per seat" },
      { label: "Investigation agent & research browser" },
      { label: "Sales-led onboarding" },
    ],
    seatPrice: ENTERPRISE_SEAT_PRICING_USD.max,
  },
];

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
    amountLabel: `$${amount}`,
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
