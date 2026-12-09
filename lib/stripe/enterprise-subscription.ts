/**
 * Sales-led Platform subscription bootstrap: one licensed SKU + metered overage items.
 * Seats no longer multiply price (unlimited users); quantity is always 1.
 */

import type Stripe from "stripe";
import { Prisma } from "@prisma/client";
import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import {
  mergeEnterpriseBillingFeatures,
  parseEnterpriseBillingFeatures,
} from "@/lib/ops/enterprise-billing-features";
import { getStripeClient } from "./client";
import { ensureStripeCustomer } from "./checkout";
import {
  enterpriseOveragePriceId,
  enterpriseSeatPriceId,
  isEnterpriseStripeCatalogConfigured,
  normalizeEnterpriseTier,
  type EnterpriseOverageKind,
  type EnterpriseTier,
} from "./enterprise-pricing";
import { normalizeBillingInterval, type BillingInterval } from "./pricing";
import type { BillingStatus } from "./types";

const OVERAGE_KINDS: EnterpriseOverageKind[] = [
  "shared_usage",
  "brief",
  "report",
  "manual_refresh",
];

export interface EnterpriseSubscriptionItemsInput {
  tier: EnterpriseTier;
  seats: number;
  billingInterval?: BillingInterval;
}

/** Pure builder — one Platform SKU + metered overage add-ons (no qty on meters). */
export function buildEnterpriseSubscriptionItems(
  input: EnterpriseSubscriptionItemsInput
): Stripe.SubscriptionCreateParams.Item[] {
  const interval = normalizeBillingInterval(input.billingInterval);
  const seatPriceId = enterpriseSeatPriceId(input.tier, interval);
  if (!seatPriceId) {
    throw new Error(
      `No Platform ${input.tier} list price configured for ${interval}`
    );
  }

  // `seats` is ignored for billing qty (unlimited users); kept on the input for schema continuity.
  void input.seats;
  const items: Stripe.SubscriptionCreateParams.Item[] = [
    { price: seatPriceId, quantity: 1 },
  ];

  for (const kind of OVERAGE_KINDS) {
    const overagePriceId = enterpriseOveragePriceId(kind);
    if (!overagePriceId) {
      throw new Error(`No Enterprise overage price configured for ${kind}`);
    }
    items.push({ price: overagePriceId });
  }

  return items;
}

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

function licensedSeatPriceIdFromSubscription(
  subscription: Stripe.Subscription
): string | null {
  for (const item of subscription.items.data) {
    if (item.price?.recurring?.usage_type === "metered") continue;
    if (item.price?.id) return item.price.id;
  }
  return subscription.items.data[0]?.price?.id ?? null;
}

function seatsFromSubscription(subscription: Stripe.Subscription): number | null {
  for (const item of subscription.items.data) {
    if (item.price?.recurring?.usage_type === "metered") continue;
    if (typeof item.quantity === "number" && item.quantity >= 1) {
      return item.quantity;
    }
  }
  return null;
}

export async function applyEnterpriseSubscriptionToTenant(input: {
  tenantId: string;
  subscription: Stripe.Subscription;
  customerId: string;
  tier?: EnterpriseTier;
  seats?: number;
}): Promise<void> {
  const billingStatus = normalizeBillingStatus(input.subscription.status);
  const stripePriceId = licensedSeatPriceIdFromSubscription(input.subscription);
  const seatsFromSub = seatsFromSubscription(input.subscription);
  const tierFromMeta = normalizeEnterpriseTier(
    input.subscription.metadata?.enterpriseTier ?? input.tier
  );
  const seats =
    input.seats ??
    seatsFromSub ??
    Number.parseInt(input.subscription.metadata?.enterpriseSeats ?? "", 10) ??
    1;

  await withTenantContext(input.tenantId, async () => {
    const tenant = await getDb().tenant.findUnique({
      where: { id: input.tenantId },
      select: { features: true, idePlan: true },
    });
    const existingBilling = parseEnterpriseBillingFeatures(tenant?.features);
    const tier = existingBilling?.tier ?? tierFromMeta;
    const seatCount = Math.max(1, Math.floor(seats) || existingBilling?.seats || 1);
    const features = mergeEnterpriseBillingFeatures(tenant?.features, {
      tier,
      seats: seatCount,
      stripeCustomerId: input.customerId,
    });

    await getDb().tenant.update({
      where: { id: input.tenantId },
      data: {
        stripeCustomerId: input.customerId,
        stripeSubscriptionId: input.subscription.id,
        stripePriceId,
        billingStatus,
        billingPeriodEnd: input.subscription.current_period_end
          ? new Date(input.subscription.current_period_end * 1000)
          : null,
        idePlan: tier,
        usagePeriodStart: input.subscription.current_period_start
          ? new Date(input.subscription.current_period_start * 1000)
          : undefined,
        features: features as unknown as Prisma.InputJsonValue,
      },
    });
  });
}

/**
 * Detach billing from an enterprise tenant on cancellation. Runs inside
 * `withTenantContext` + `getDb()` because the Tenant UPDATE RLS policy is gated
 * on `app.tenant_id`; a bare `prisma.tenant.update` matches zero rows under RLS.
 * Keeps `idePlan` / seats — sales may re-attach billing without re-enrolling.
 */
export async function clearEnterpriseSubscriptionForTenant(
  tenantId: string
): Promise<void> {
  await withTenantContext(tenantId, async () => {
    await getDb().tenant.update({
      where: { id: tenantId },
      data: {
        stripeSubscriptionId: null,
        stripePriceId: null,
        billingStatus: "canceled",
        billingPeriodEnd: null,
      },
    });
  });
}

export interface EnsureEnterpriseSubscriptionInput {
  tenantId: string;
  companyName: string;
  adminEmail: string;
  tier: EnterpriseTier;
  seats: number;
  billingInterval?: BillingInterval;
  /** Existing cus_…; created when omitted. */
  stripeCustomerId?: string;
  /**
   * Sales-led default: send invoices.
   * Use charge_automatically only when a default payment method exists.
   */
  collectionMethod?: "send_invoice" | "charge_automatically";
  daysUntilDue?: number;
}

export interface EnsureEnterpriseSubscriptionResult {
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  created: boolean;
  billingStatus: BillingStatus | null;
}

async function findEnterpriseSubscriptionForCustomer(
  customerId: string,
  tenantId: string
): Promise<Stripe.Subscription | null> {
  const stripe = getStripeClient();
  for (const status of ["active", "trialing", "past_due", "unpaid"] as const) {
    const list = await stripe.subscriptions.list({
      customer: customerId,
      status,
      limit: 10,
    });
    const match = list.data.find(
      (subscription) =>
        subscription.metadata?.productKind === "enterprise" &&
        subscription.metadata?.tenantId === tenantId
    );
    if (match) return match;
  }
  return null;
}

async function syncEnterpriseSubscriptionItems(
  subscriptionId: string,
  desired: Stripe.SubscriptionCreateParams.Item[]
): Promise<Stripe.Subscription> {
  const stripe = getStripeClient();
  const current = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ["items.data.price"],
  });

  const desiredByPrice = new Map(
    desired.map((item) => [item.price as string, item])
  );
  const existingByPrice = new Map(
    current.items.data.map((item) => [item.price.id, item])
  );

  for (const [priceId, item] of existingByPrice) {
    if (!desiredByPrice.has(priceId)) {
      await stripe.subscriptionItems.del(item.id, { proration_behavior: "none" });
    }
  }

  for (const [priceId, desiredItem] of desiredByPrice) {
    const existing = existingByPrice.get(priceId);
    if (!existing) {
      await stripe.subscriptionItems.create({
        subscription: subscriptionId,
        price: priceId,
        ...(desiredItem.quantity != null ? { quantity: desiredItem.quantity } : {}),
        proration_behavior: "none",
      });
      continue;
    }
    if (
      desiredItem.quantity != null &&
      existing.quantity !== desiredItem.quantity
    ) {
      await stripe.subscriptionItems.update(existing.id, {
        quantity: desiredItem.quantity,
        proration_behavior: "create_prorations",
      });
    }
  }

  return stripe.subscriptions.retrieve(subscriptionId);
}

/**
 * Create or update a Platform subscription with list SKU + overage meters.
 * Idempotent per tenantId metadata on the Stripe customer.
 */
export async function ensureEnterpriseSubscription(
  input: EnsureEnterpriseSubscriptionInput
): Promise<EnsureEnterpriseSubscriptionResult> {
  if (!isEnterpriseStripeCatalogConfigured()) {
    throw new Error("Enterprise Stripe catalog is not fully configured");
  }

  const tier = normalizeEnterpriseTier(input.tier);
  const seats = Math.max(1, Math.floor(input.seats));
  const billingInterval = normalizeBillingInterval(input.billingInterval);
  const items = buildEnterpriseSubscriptionItems({
    tier,
    seats,
    billingInterval,
  });

  const customerId =
    input.stripeCustomerId?.trim() ||
    (await ensureStripeCustomer({
      tenantId: input.tenantId,
      email: input.adminEmail,
      name: input.companyName,
    }));

  const stripe = getStripeClient();
  const existing = await findEnterpriseSubscriptionForCustomer(
    customerId,
    input.tenantId
  );

  const metadata = {
    tenantId: input.tenantId,
    productKind: "enterprise",
    product: "enterprise",
    enterpriseTier: tier,
    enterpriseSeats: String(seats),
    billingInterval,
  };

  let subscription: Stripe.Subscription;
  let created = false;

  if (existing) {
    subscription = await syncEnterpriseSubscriptionItems(existing.id, items);
    await stripe.subscriptions.update(existing.id, { metadata });
    subscription = await stripe.subscriptions.retrieve(existing.id);
  } else {
    const collectionMethod = input.collectionMethod ?? "send_invoice";
    subscription = await stripe.subscriptions.create({
      customer: customerId,
      items,
      metadata,
      collection_method: collectionMethod,
      ...(collectionMethod === "send_invoice"
        ? { days_until_due: input.daysUntilDue ?? 30 }
        : {}),
      proration_behavior: "none",
    });
    created = true;
  }

  await applyEnterpriseSubscriptionToTenant({
    tenantId: input.tenantId,
    subscription,
    customerId,
    tier,
    seats,
  });

  return {
    stripeCustomerId: customerId,
    stripeSubscriptionId: subscription.id,
    created,
    billingStatus: normalizeBillingStatus(subscription.status),
  };
}
