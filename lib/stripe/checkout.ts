import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import type { IdePlan } from "@/lib/ide/plans";
import { getStripeClient } from "./client";
import {
  normalizeBillingInterval,
  priceIdForPlanInterval,
  stripeCheckoutCancelUrl,
  stripeCheckoutSuccessUrl,
  type BillingInterval,
} from "./config";

export async function ensureStripeCustomer(input: {
  tenantId: string;
  email: string;
  name: string;
}): Promise<string> {
  const existing = await withTenantContext(input.tenantId, async () => {
    const tenant = await getDb().tenant.findUnique({
      where: { id: input.tenantId },
      select: { stripeCustomerId: true },
    });
    return tenant?.stripeCustomerId ?? null;
  });

  if (existing) return existing;

  const stripe = getStripeClient();
  const customer = await stripe.customers.create({
    email: input.email,
    name: input.name,
    metadata: { tenantId: input.tenantId },
  });

  await withTenantContext(input.tenantId, async () => {
    await getDb().tenant.update({
      where: { id: input.tenantId },
      data: { stripeCustomerId: customer.id },
    });
  });

  return customer.id;
}

export async function createPlanCheckoutSession(input: {
  tenantId: string;
  userId: string;
  email: string;
  name: string;
  targetPlan: IdePlan;
  billingInterval?: BillingInterval;
}): Promise<{ url: string }> {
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

  const stripe = getStripeClient();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: stripeCheckoutSuccessUrl(),
    cancel_url: stripeCheckoutCancelUrl(),
    client_reference_id: input.tenantId,
    metadata: {
      tenantId: input.tenantId,
      userId: input.userId,
      targetPlan: input.targetPlan,
      billingInterval,
    },
    subscription_data: {
      metadata: {
        tenantId: input.tenantId,
        userId: input.userId,
        targetPlan: input.targetPlan,
        billingInterval,
      },
    },
    allow_promotion_codes: true,
  });

  if (!session.url) {
    throw new Error("Stripe did not return a checkout URL");
  }

  return { url: session.url };
}
