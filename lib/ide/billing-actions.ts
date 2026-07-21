"use server";

import { getUsageSummaryForUser } from "./usage";
import type { IdePlan } from "./plans";
import { changeIdeTenantPlan } from "./plan-upgrade-service";
import { isIdePlanUpgrade } from "./plan-upgrade";
import { createPlanSubscriptionPayment } from "@/lib/stripe/embedded-subscription";
import { createBillingPortalSession } from "@/lib/stripe/portal";
import { isStripeConfigured, requiresStripeCheckout } from "@/lib/stripe/config";
import type { BillingInterval } from "@/lib/stripe/pricing";
import {
  applyStripeSubscriptionToTenant,
  getTenantBillingState,
} from "@/lib/stripe/sync-subscription";
import { getStripeClient } from "@/lib/stripe/client";
import { lookupBillingPayPath } from "@/lib/lookup-product";
import { requireIdeSession } from "./actions-session";

export async function ideUsageSummaryAction() {
  const { session } = await requireIdeSession();
  return getUsageSummaryForUser(session.userId);
}

export async function ideChangePlanAction(targetPlan: IdePlan) {
  const { session, ctx } = await requireIdeSession();
  if (!ctx.accountVerified) {
    throw new Error("Verify your email or phone before changing your plan");
  }
  return changeIdeTenantPlan({
    tenantId: ctx.tenantId,
    userId: session.userId,
    currentPlan: ctx.plan,
    targetPlan,
  });
}

export async function ideBillingContextAction() {
  const { ctx } = await requireIdeSession();
  const billing = await getTenantBillingState(ctx.tenantId);
  return {
    stripeEnabled: isStripeConfigured(),
    stripeCustomerId: billing?.stripeCustomerId ?? null,
    stripeSubscriptionId: billing?.stripeSubscriptionId ?? null,
    billingStatus: billing?.billingStatus ?? null,
    billingPeriodEnd: billing?.billingPeriodEnd?.toISOString() ?? null,
  };
}

export async function ideStartCheckoutAction(
  targetPlan: IdePlan,
  billingInterval?: BillingInterval
): Promise<{ path: string }> {
  const { session, ctx } = await requireIdeSession();
  if (!ctx.accountVerified) {
    throw new Error("Verify your email or phone before upgrading");
  }
  if (!requiresStripeCheckout(targetPlan)) {
    throw new Error("Checkout is only required for paid plans");
  }
  if (!isIdePlanUpgrade(ctx.plan, targetPlan)) {
    throw new Error("Checkout is only available for plan upgrades");
  }

  // Validate session exists; payment is collected on-site.
  void session.userId;
  return { path: lookupBillingPayPath(targetPlan, billingInterval) };
}

/** Create an incomplete Stripe subscription and return Payment Element secrets. */
export async function ideStartEmbeddedCheckoutAction(
  targetPlan: IdePlan,
  billingInterval?: BillingInterval
): Promise<{
  clientSecret: string;
  subscriptionId: string;
  publishableKey: string;
}> {
  const { session, ctx } = await requireIdeSession();
  if (!ctx.accountVerified) {
    throw new Error("Verify your email or phone before upgrading");
  }
  if (!requiresStripeCheckout(targetPlan)) {
    throw new Error("Checkout is only required for paid plans");
  }
  if (!isIdePlanUpgrade(ctx.plan, targetPlan)) {
    throw new Error("Checkout is only available for plan upgrades");
  }

  const { getDb } = await import("@/lib/db/transaction-context");
  const { withAuthLookupContext } = await import("@/lib/db/tenant-context");
  const user = await withAuthLookupContext(session.userId, async () =>
    getDb().user.findFirst({
      where: { id: session.userId },
      select: { email: true, fullName: true },
    })
  );
  if (!user) throw new Error("Account not found");

  return createPlanSubscriptionPayment({
    tenantId: ctx.tenantId,
    userId: session.userId,
    email: user.email,
    name: user.fullName,
    targetPlan,
    billingInterval,
  });
}

/** After Payment Element succeeds, sync the subscription into the tenant (webhook may lag). */
export async function ideConfirmSubscriptionPaymentAction(
  subscriptionId: string
): Promise<{ plan: IdePlan; billingStatus: string | null }> {
  const { session, ctx } = await requireIdeSession();
  const stripe = getStripeClient();
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const tenantId = subscription.metadata?.tenantId?.trim();
  if (!tenantId || tenantId !== ctx.tenantId) {
    throw new Error("Subscription does not belong to this workspace");
  }
  if (subscription.status !== "active" && subscription.status !== "trialing") {
    throw new Error(
      `Subscription is not active yet (${subscription.status}). Wait a moment and try again.`
    );
  }
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer?.id;
  if (!customerId) {
    throw new Error("Subscription is missing a Stripe customer");
  }

  const result = await applyStripeSubscriptionToTenant({
    tenantId,
    userId: session.userId,
    subscription,
    customerId,
    source: "stripe_embedded_confirm",
  });
  return { plan: result.plan, billingStatus: result.billingStatus };
}

export async function ideBillingPortalAction(): Promise<{ url: string }> {
  const { ctx } = await requireIdeSession();
  const billing = await getTenantBillingState(ctx.tenantId);
  if (!billing?.stripeCustomerId) {
    throw new Error("No billing account found for this workspace");
  }
  return createBillingPortalSession({ stripeCustomerId: billing.stripeCustomerId });
}
