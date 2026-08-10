import type Stripe from "stripe";
import { getStripeClient } from "./client";
import { sendOpsAlert } from "@/lib/email/ops-alerts";
import { notifyLookupPaymentFailed } from "@/lib/ide/lookup-billing-notifications";
import {
  applyStripeSubscriptionToTenant,
  clearStripeSubscriptionForTenant,
} from "./sync-subscription";
import { applyEnterpriseSubscriptionToTenant } from "./enterprise-subscription";
import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";

async function loadSubscription(subscriptionId: string): Promise<Stripe.Subscription> {
  const stripe = getStripeClient();
  return stripe.subscriptions.retrieve(subscriptionId);
}

function tenantIdFromMetadata(metadata: Stripe.Metadata | null | undefined): string | null {
  const tenantId = metadata?.tenantId?.trim();
  return tenantId || null;
}

function userIdFromMetadata(metadata: Stripe.Metadata | null | undefined): string | undefined {
  const userId = metadata?.userId?.trim();
  return userId || undefined;
}

function isEnterpriseSubscriptionMetadata(
  metadata: Stripe.Metadata | null | undefined
): boolean {
  return (
    metadata?.productKind === "enterprise" || metadata?.product === "enterprise"
  );
}

async function applySubscriptionForTenant(input: {
  tenantId: string;
  userId?: string;
  subscription: Stripe.Subscription;
  customerId: string;
  source: string;
}): Promise<void> {
  if (isEnterpriseSubscriptionMetadata(input.subscription.metadata)) {
    await applyEnterpriseSubscriptionToTenant({
      tenantId: input.tenantId,
      subscription: input.subscription,
      customerId: input.customerId,
    });
    return;
  }

  await applyStripeSubscriptionToTenant({
    tenantId: input.tenantId,
    userId: input.userId,
    subscription: input.subscription,
    customerId: input.customerId,
    source: input.source,
  });
}

async function clearSubscriptionForTenant(tenantId: string): Promise<void> {
  const isEnterprise = await withTenantContext(tenantId, async () => {
    const tenant = await getDb().tenant.findUnique({
      where: { id: tenantId },
      select: { productKind: true },
    });
    return tenant?.productKind === "enterprise";
  });
  if (isEnterprise) {
    await withTenantContext(tenantId, async () => {
      await getDb().tenant.update({
        where: { id: tenantId },
        data: {
          stripeSubscriptionId: null,
          stripePriceId: null,
          billingStatus: "canceled",
          billingPeriodEnd: null,
          // Keep idePlan / seats — sales may re-attach billing without re-enroll.
        },
      });
    });
    return;
  }
  await clearStripeSubscriptionForTenant(tenantId);
}

export async function handleStripeWebhookEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode !== "subscription") return;
      const tenantId =
        session.client_reference_id?.trim() ||
        tenantIdFromMetadata(session.metadata) ||
        null;
      const subscriptionId =
        typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
      const customerId =
        typeof session.customer === "string" ? session.customer : session.customer?.id;
      if (!tenantId || !subscriptionId || !customerId) return;

      const subscription = await loadSubscription(subscriptionId);
      await applySubscriptionForTenant({
        tenantId,
        userId: userIdFromMetadata(session.metadata) ?? userIdFromMetadata(subscription.metadata),
        subscription,
        customerId,
        source: "stripe_checkout",
      });
      return;
    }

    case "customer.subscription.updated": {
      const subscription = event.data.object as Stripe.Subscription;
      const tenantId = tenantIdFromMetadata(subscription.metadata);
      const customerId =
        typeof subscription.customer === "string"
          ? subscription.customer
          : subscription.customer?.id;
      if (!tenantId || !customerId) return;

      await applySubscriptionForTenant({
        tenantId,
        userId: userIdFromMetadata(subscription.metadata),
        subscription,
        customerId,
        source: "stripe_subscription_updated",
      });
      return;
    }

    case "customer.subscription.deleted": {
      const subscription = event.data.object as Stripe.Subscription;
      const tenantId = tenantIdFromMetadata(subscription.metadata);
      if (!tenantId) return;
      await clearSubscriptionForTenant(tenantId);
      return;
    }

    case "invoice.paid": {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId =
        typeof invoice.subscription === "string"
          ? invoice.subscription
          : invoice.subscription?.id;
      if (!subscriptionId) return;

      const subscription = await loadSubscription(subscriptionId);
      const tenantId = tenantIdFromMetadata(subscription.metadata);
      const customerId =
        typeof subscription.customer === "string"
          ? subscription.customer
          : subscription.customer?.id;
      if (!tenantId || !customerId) return;

      await applySubscriptionForTenant({
        tenantId,
        userId: userIdFromMetadata(subscription.metadata),
        subscription,
        customerId,
        source: "stripe_invoice_paid",
      });
      return;
    }

    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId =
        typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
      const subscriptionId =
        typeof invoice.subscription === "string"
          ? invoice.subscription
          : invoice.subscription?.id;

      let tenantIdHint: string | null = null;
      if (subscriptionId) {
        try {
          const subscription = await loadSubscription(subscriptionId);
          tenantIdHint = tenantIdFromMetadata(subscription.metadata);
        } catch {
          tenantIdHint = null;
        }
      }

      await notifyLookupPaymentFailed({
        invoiceId: invoice.id,
        customerId,
        hostedInvoiceUrl: invoice.hosted_invoice_url,
        subscriptionId,
        tenantIdHint,
      }).catch((err) => {
        console.error("[stripe] lookup payment-failed notification error", err);
      });

      await sendOpsAlert({
        title: "Stripe invoice payment failed",
        body: invoice.hosted_invoice_url
          ? `Invoice ${invoice.id} failed. View: ${invoice.hosted_invoice_url}`
          : `Invoice ${invoice.id} payment failed.`,
        eventType: "stripe_payment_failed",
        details: {
          invoiceId: invoice.id,
          customerId,
          subscriptionId,
        },
      }).catch(() => undefined);
      return;
    }

    default:
      return;
  }
}
