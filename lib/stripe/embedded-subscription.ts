/**
 * On-site subscription payment via Stripe Payment Element.
 * Creates an incomplete subscription and returns the invoice PaymentIntent
 * client secret — no redirect to hosted Checkout.
 */

import type Stripe from "stripe";
import type { IdePlan } from "@/lib/ide/plans";
import { getStripeClient } from "./client";
import { ensureStripeCustomer } from "./checkout";
import {
  normalizeBillingInterval,
  priceIdForPlanInterval,
  stripePublishableKey,
  type BillingInterval,
} from "./config";

export interface PlanSubscriptionPaymentInput {
  tenantId: string;
  userId: string;
  email: string;
  name: string;
  targetPlan: IdePlan;
  billingInterval?: BillingInterval;
}

export interface PlanSubscriptionPaymentResult {
  clientSecret: string;
  subscriptionId: string;
  publishableKey: string;
}

async function cancelIncompleteSubscriptions(customerId: string): Promise<void> {
  const stripe = getStripeClient();
  const incomplete = await stripe.subscriptions.list({
    customer: customerId,
    status: "incomplete",
    limit: 10,
  });
  await Promise.all(
    incomplete.data.map((subscription) =>
      stripe.subscriptions.cancel(subscription.id).catch(() => undefined)
    )
  );
}

async function assertNoActiveSubscription(customerId: string): Promise<void> {
  const stripe = getStripeClient();
  for (const status of ["active", "trialing", "past_due"] as const) {
    const existing = await stripe.subscriptions.list({
      customer: customerId,
      status,
      limit: 1,
    });
    if (existing.data.length > 0) {
      throw new Error(
        "This workspace already has a Stripe subscription. Manage it from billing instead of starting a new checkout."
      );
    }
  }
}

function paymentIntentClientSecret(subscription: Stripe.Subscription): string {
  const invoice = subscription.latest_invoice;
  if (!invoice || typeof invoice === "string") {
    throw new Error("Stripe subscription did not expand latest_invoice");
  }
  const paymentIntent = invoice.payment_intent;
  if (!paymentIntent || typeof paymentIntent === "string") {
    throw new Error("Stripe invoice did not expand payment_intent");
  }
  if (!paymentIntent.client_secret) {
    throw new Error("Stripe PaymentIntent is missing client_secret");
  }
  return paymentIntent.client_secret;
}

export async function createPlanSubscriptionPayment(
  input: PlanSubscriptionPaymentInput
): Promise<PlanSubscriptionPaymentResult> {
  const publishableKey = stripePublishableKey();
  if (!publishableKey) {
    throw new Error("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is not configured");
  }

  const billingInterval = normalizeBillingInterval(input.billingInterval);
  const priceId = priceIdForPlanInterval(input.targetPlan, billingInterval);
  if (!priceId) {
    throw new Error(
      `No Stripe price configured for ${input.targetPlan} (${billingInterval})`
    );
  }

  const customerId = await ensureStripeCustomer({
    tenantId: input.tenantId,
    email: input.email,
    name: input.name,
  });

  await cancelIncompleteSubscriptions(customerId);
  await assertNoActiveSubscription(customerId);

  const stripe = getStripeClient();
  const metadata = {
    tenantId: input.tenantId,
    userId: input.userId,
    targetPlan: input.targetPlan,
    billingInterval,
  };

  const subscription = await stripe.subscriptions.create({
    customer: customerId,
    items: [{ price: priceId }],
    payment_behavior: "default_incomplete",
    payment_settings: {
      save_default_payment_method: "on_subscription",
    },
    expand: ["latest_invoice.payment_intent"],
    metadata,
  });

  return {
    clientSecret: paymentIntentClientSecret(subscription),
    subscriptionId: subscription.id,
    publishableKey,
  };
}
