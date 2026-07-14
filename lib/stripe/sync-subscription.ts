import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import type { IdePlan } from "@/lib/ide/plans";
import { normalizeIdePlan } from "@/lib/ide/plans";
import { idePlanChangeDirection } from "@/lib/ide/plan-upgrade";
import { recordUsageEvent } from "@/lib/ide/usage";
import { notifyLookupPaidPlanSelected } from "@/lib/ide/lookup-ops-alerts";
import type { BillingStatus } from "./types";
import { PAID_BILLING_STATUSES } from "./types";
import { planForPriceId } from "./config";
import type Stripe from "stripe";

function normalizeBillingStatus(raw: string | null | undefined): BillingStatus | null {
  if (!raw) return null;
  const allowed: BillingStatus[] = [
    "active",
    "trialing",
    "past_due",
    "canceled",
    "incomplete",
    "unpaid",
    "paused",
  ];
  return allowed.includes(raw as BillingStatus) ? (raw as BillingStatus) : null;
}

function periodStartFromSubscription(subscription: Stripe.Subscription): Date {
  const anchor = subscription.current_period_start;
  return new Date(anchor * 1000);
}

function periodEndFromSubscription(subscription: Stripe.Subscription): Date | null {
  if (!subscription.current_period_end) return null;
  return new Date(subscription.current_period_end * 1000);
}

function priceIdFromSubscription(subscription: Stripe.Subscription): string | null {
  const item = subscription.items.data[0];
  return item?.price?.id ?? null;
}

export function effectiveIdePlanFromBilling(input: {
  billingStatus: BillingStatus | null;
  stripePriceId: string | null;
  storedIdePlan: string | null | undefined;
}): IdePlan {
  if (input.billingStatus && PAID_BILLING_STATUSES.has(input.billingStatus)) {
    const fromPrice = planForPriceId(input.stripePriceId);
    if (fromPrice) return fromPrice;
  }
  return normalizeIdePlan(input.storedIdePlan);
}

export async function applyStripeSubscriptionToTenant(input: {
  tenantId: string;
  userId?: string;
  subscription: Stripe.Subscription;
  customerId: string;
  source: string;
}): Promise<{ plan: IdePlan; billingStatus: BillingStatus | null }> {
  const billingStatus = normalizeBillingStatus(input.subscription.status);
  const stripePriceId = priceIdFromSubscription(input.subscription);
  const paidActive = billingStatus ? PAID_BILLING_STATUSES.has(billingStatus) : false;
  const planFromPrice = planForPriceId(stripePriceId);
  const nextPlan: IdePlan = paidActive && planFromPrice ? planFromPrice : "free";

  let previousPlan: IdePlan = "free";

  await withTenantContext(input.tenantId, async () => {
    const tenant = await getDb().tenant.findUnique({
      where: { id: input.tenantId },
      select: { idePlan: true },
    });
    previousPlan = normalizeIdePlan(tenant?.idePlan);

    await getDb().tenant.update({
      where: { id: input.tenantId },
      data: {
        stripeCustomerId: input.customerId,
        stripeSubscriptionId: input.subscription.id,
        stripePriceId,
        billingStatus,
        billingPeriodEnd: periodEndFromSubscription(input.subscription),
        idePlan: nextPlan,
        usagePeriodStart: paidActive ? periodStartFromSubscription(input.subscription) : undefined,
      },
    });
  });

  if (input.userId && previousPlan !== nextPlan) {
    await recordUsageEvent({
      tenantId: input.tenantId,
      userId: input.userId,
      kind: "plan_change",
      quantity: 0,
      metadata: {
        from: previousPlan,
        to: nextPlan,
        direction: idePlanChangeDirection(previousPlan, nextPlan),
        source: input.source,
      },
    });
  }

  let contactEmail: string | null = null;
  if (previousPlan !== nextPlan) {
    contactEmail = await withTenantContext(input.tenantId, async () => {
      if (input.userId) {
        const user = await getDb().user.findUnique({
          where: { id: input.userId },
          select: { email: true },
        });
        if (user?.email) return user.email;
      }
      const admin = await getDb().user.findFirst({
        where: { tenantId: input.tenantId, role: "admin" },
        select: { email: true },
        orderBy: { createdAt: "asc" },
      });
      return admin?.email ?? null;
    });
  }

  await notifyLookupPaidPlanSelected({
    tenantId: input.tenantId,
    userId: input.userId,
    email: contactEmail,
    previousPlan,
    nextPlan,
    billingStatus,
    source: input.source,
  }).catch((err) => {
    console.error("[stripe] lookup paid-plan ops alert failed", err);
  });

  if (previousPlan !== nextPlan) {
    const { notifyLookupPlanChangedCustomer } = await import(
      "@/lib/ide/lookup-customer-notifications"
    );
    await notifyLookupPlanChangedCustomer({
      tenantId: input.tenantId,
      userId: input.userId,
      previousPlan,
      nextPlan,
    }).catch((err) => {
      console.error("[stripe] lookup plan-changed customer email failed", err);
    });
  }

  return { plan: nextPlan, billingStatus };
}

export async function clearStripeSubscriptionForTenant(tenantId: string): Promise<void> {
  await withTenantContext(tenantId, async () => {
    await getDb().tenant.update({
      where: { id: tenantId },
      data: {
        stripeSubscriptionId: null,
        stripePriceId: null,
        billingStatus: "canceled",
        billingPeriodEnd: null,
        idePlan: "free",
      },
    });
  });
}

export async function getTenantBillingState(tenantId: string) {
  return withTenantContext(tenantId, async () => {
    return getDb().tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        idePlan: true,
        stripeCustomerId: true,
        stripeSubscriptionId: true,
        billingStatus: true,
        billingPeriodEnd: true,
      },
    });
  });
}
