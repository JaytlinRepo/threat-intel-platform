import type { IdePlan } from "@/lib/ide/plans";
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
};

/** @deprecated Use priceIdForPlanInterval(plan, interval) */
export function priceIdForPlan(plan: IdePlan, interval: BillingInterval = "monthly"): string | null {
  return priceIdForPlanInterval(plan, interval);
}

export function isStripeConfigured(): boolean {
  return Boolean(
    process.env.STRIPE_SECRET_KEY?.trim() &&
      priceIdForPlanInterval("pro", "monthly") &&
      priceIdForPlanInterval("max", "monthly")
  );
}

export function isStripeWebhooksConfigured(): boolean {
  return Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());
}

export function stripePublishableKey(): string | null {
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim();
  return key || null;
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
  return `${lookupAppBaseUrl()}/lookup/account/usage?billing=success`;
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
