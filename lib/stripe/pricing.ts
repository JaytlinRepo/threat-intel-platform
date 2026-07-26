import type { IdePlan } from "@/lib/ide/plans";
import { stripeEnv } from "./env";

export type BillingInterval = "monthly" | "annual";

export const BILLING_INTERVAL_LABEL: Record<BillingInterval, string> = {
  monthly: "Monthly",
  annual: "Annual",
};

/** Display prices in USD — must match Stripe product setup. */
export const PLAN_PRICING_USD: Record<IdePlan, { monthly: number; annual: number } | null> = {
  free: null,
  // Analyst (internal id `pro`). Annual = 15% off.
  pro: { monthly: 49, annual: 499 },
  // Retired from sale — kept for grandfathered Max subscriptions.
  max: { monthly: 100, annual: 1000 },
};

const PRICE_ENV_KEYS: Record<Exclude<IdePlan, "free">, Record<BillingInterval, string>> = {
  pro: {
    monthly: "STRIPE_PRICE_ID_PRO_MONTHLY",
    annual: "STRIPE_PRICE_ID_PRO_ANNUAL",
  },
  max: {
    monthly: "STRIPE_PRICE_ID_MAX_MONTHLY",
    annual: "STRIPE_PRICE_ID_MAX_ANNUAL",
  },
};

/** Legacy single-price env vars (monthly fallback). */
const LEGACY_PRICE_ENV_KEYS: Record<Exclude<IdePlan, "free">, string> = {
  pro: "STRIPE_PRICE_ID_PRO",
  max: "STRIPE_PRICE_ID_MAX",
};

export function normalizeBillingInterval(raw: string | null | undefined): BillingInterval {
  return raw === "annual" ? "annual" : "monthly";
}

export function priceEnvVarName(plan: Exclude<IdePlan, "free">, interval: BillingInterval): string {
  return PRICE_ENV_KEYS[plan][interval];
}

export function priceIdForPlanInterval(
  plan: IdePlan,
  interval: BillingInterval = "monthly"
): string | null {
  if (plan === "free") return null;

  const key = PRICE_ENV_KEYS[plan][interval];
  const value = stripeEnv(key);
  if (value) return value;

  if (interval === "monthly") {
    return stripeEnv(LEGACY_PRICE_ENV_KEYS[plan]);
  }

  return null;
}

export function allConfiguredPriceIds(): string[] {
  const ids: string[] = [];
  for (const plan of ["pro", "max"] as const) {
    for (const interval of ["monthly", "annual"] as const) {
      const id = priceIdForPlanInterval(plan, interval);
      if (id) ids.push(id);
    }
  }
  return ids;
}

export function planForPriceId(priceId: string | null | undefined): IdePlan | null {
  if (!priceId) return null;
  for (const plan of ["pro", "max"] as const) {
    for (const interval of ["monthly", "annual"] as const) {
      if (priceIdForPlanInterval(plan, interval) === priceId) return plan;
    }
  }
  return null;
}

export function billingIntervalForPriceId(
  priceId: string | null | undefined
): BillingInterval | null {
  if (!priceId) return null;
  for (const plan of ["pro", "max"] as const) {
    if (priceIdForPlanInterval(plan, "monthly") === priceId) return "monthly";
    if (priceIdForPlanInterval(plan, "annual") === priceId) return "annual";
  }
  return null;
}

export function formatPlanPrice(plan: IdePlan, interval: BillingInterval): string | null {
  const pricing = PLAN_PRICING_USD[plan];
  if (!pricing) return null;
  const amount = pricing[interval];
  return interval === "monthly" ? `$${amount} / mo` : `$${amount} / yr`;
}

export function formatPlanPriceOptions(plan: IdePlan): string | null {
  if (plan === "free") return "Free";
  const monthly = formatPlanPrice(plan, "monthly");
  const annual = formatPlanPrice(plan, "annual");
  if (!monthly || !annual) return null;
  return `${monthly} · ${annual}`;
}
