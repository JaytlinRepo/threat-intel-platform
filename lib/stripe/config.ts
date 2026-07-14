import type { IdePlan } from "@/lib/ide/plans";
import { stripeEnv, stripeMode } from "./env";
import {
  type BillingInterval,
  billingIntervalForPriceId,
  formatPlanPrice,
  formatPlanPriceOptions,
  normalizeBillingInterval,
  planForPriceId,
  priceIdForPlanInterval,
} from "./pricing";

export {
  type BillingInterval,
  billingIntervalForPriceId,
  formatPlanPrice,
  formatPlanPriceOptions,
  normalizeBillingInterval,
  planForPriceId,
  priceIdForPlanInterval,
  stripeMode,
};

/** @deprecated Use priceIdForPlanInterval(plan, interval) */
export function priceIdForPlan(plan: IdePlan, interval: BillingInterval = "monthly"): string | null {
  return priceIdForPlanInterval(plan, interval);
}

export function isStripeConfigured(): boolean {
  return Boolean(
    stripeEnv("STRIPE_SECRET_KEY") &&
      priceIdForPlanInterval("pro", "monthly") &&
      priceIdForPlanInterval("pro", "annual") &&
      priceIdForPlanInterval("max", "monthly") &&
      priceIdForPlanInterval("max", "annual")
  );
}

export function isStripeWebhooksConfigured(): boolean {
  return Boolean(stripeEnv("STRIPE_WEBHOOK_SECRET"));
}

export function stripePublishableKey(): string | null {
  return stripeEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY");
}

export function lookupAppBaseUrl(): string {
  const fromEnv =
    process.env.NEXTAUTH_URL?.trim() ||
    process.env.BRAND_APP_URL?.trim() ||
    (process.env.NEXT_PUBLIC_BRAND_DOMAIN
      ? `https://${process.env.NEXT_PUBLIC_BRAND_DOMAIN}`
      : "");
  return fromEnv.replace(/\/$/, "");
}

export function stripeCheckoutSuccessUrl(): string {
  return `${lookupAppBaseUrl()}/lookup?welcome=1&billing=success`;
}

export function stripeCheckoutCancelUrl(): string {
  return `${lookupAppBaseUrl()}/lookup/account/usage?billing=canceled`;
}

export function stripePortalReturnUrl(): string {
  return `${lookupAppBaseUrl()}/lookup/account/usage`;
}

/** Paid tier changes require Stripe when billing is configured. */
export function requiresStripeCheckout(plan: IdePlan): boolean {
  return isStripeConfigured() && plan !== "free";
}
