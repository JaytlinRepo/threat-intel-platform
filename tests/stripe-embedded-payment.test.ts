import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { lookupBillingPayPath } from "@/lib/lookup-product";
import { handleStripeWebhookEvent } from "@/lib/stripe/webhook-handler";
import type Stripe from "stripe";

vi.mock("@/lib/stripe/client", () => ({
  getStripeClient: () => ({
    subscriptions: {
      retrieve: vi.fn(async (id: string) => ({
        id,
        status: "active",
        customer: "cus_test",
        metadata: { tenantId: "tenant_1", userId: "user_1", targetPlan: "pro" },
        current_period_start: 1_700_000_000,
        current_period_end: 1_702_592_000,
        items: { data: [{ price: { id: "price_pro" } }] },
      })),
    },
  }),
}));

vi.mock("@/lib/stripe/sync-subscription", () => ({
  applyStripeSubscriptionToTenant: vi.fn(async () => ({
    plan: "pro",
    billingStatus: "active",
  })),
  clearStripeSubscriptionForTenant: vi.fn(async () => undefined),
}));

vi.mock("@/lib/email/ops-alerts", () => ({
  sendOpsAlert: vi.fn(async () => undefined),
}));

vi.mock("@/lib/ide/lookup-billing-notifications", () => ({
  notifyLookupPaymentFailed: vi.fn(async () => undefined),
}));

describe("lookupBillingPayPath", () => {
  it("builds the on-site payment path with plan and interval", () => {
    expect(lookupBillingPayPath("pro", "monthly")).toBe(
      "/lookup/billing/pay?plan=pro&interval=monthly"
    );
    expect(lookupBillingPayPath("max", "annual")).toBe(
      "/lookup/billing/pay?plan=max&interval=annual"
    );
  });
});

describe("handleStripeWebhookEvent invoice.paid", () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
    process.env.STRIPE_PRICE_ID_PRO_MONTHLY = "price_pro";
  });

  afterEach(() => {
    process.env = env;
    vi.clearAllMocks();
  });

  it("applies the subscription when an invoice is paid", async () => {
    const { applyStripeSubscriptionToTenant } = await import(
      "@/lib/stripe/sync-subscription"
    );

    await handleStripeWebhookEvent({
      id: "evt_1",
      type: "invoice.paid",
      data: {
        object: {
          id: "in_1",
          subscription: "sub_1",
          customer: "cus_test",
        },
      },
    } as Stripe.Event);

    expect(applyStripeSubscriptionToTenant).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: "tenant_1",
        customerId: "cus_test",
        source: "stripe_invoice_paid",
      })
    );
  });
});
