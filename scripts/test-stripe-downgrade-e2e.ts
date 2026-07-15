#!/usr/bin/env node
/**
 * End-to-end Lookup plan downgrade against Stripe test + DB (+ webhook).
 *
 * Flow: signup → Max payment → switch subscription price to Pro → cancel → Free.
 *
 * Usage: npx tsx scripts/test-stripe-downgrade-e2e.ts
 */
import { readFileSync } from "node:fs";
import { prisma } from "@/lib/db/client";
import { signUpIdeAccount } from "@/lib/ide/signup";
import { completePendingSignupByPhoneCode } from "@/lib/ide/pending-signup";
import { changeIdeTenantPlan } from "@/lib/ide/plan-upgrade-service";
import { createPlanSubscriptionPayment } from "@/lib/stripe/embedded-subscription";
import { getStripeClient } from "@/lib/stripe/client";
import { priceIdForPlanInterval } from "@/lib/stripe/pricing";
import { applyStripeSubscriptionToTenant } from "@/lib/stripe/sync-subscription";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";

function loadEnv() {
  for (const file of [".env.dev.local", ".env.local"]) {
    try {
      const values = parseEnvFile(readFileSync(file, "utf8"));
      for (const [key, value] of Object.entries(values)) {
        if (!process.env[key]) process.env[key] = value;
      }
    } catch {
      // optional
    }
  }
  process.env.IDE_SIGNUP_ENABLED = "1";
  process.env.PHONE_VERIFICATION_DEV_MODE = "1";
  process.env.USE_PERSISTENCE = "1";
  process.env.EMAIL_DEV_LOG_MODE = "1";
  delete process.env.RESEND_API_KEY;
  // Prefer returned OTP over live Twilio so the script can complete the signup.
  delete process.env.TWILIO_ACCOUNT_SID;
  delete process.env.TWILIO_AUTH_TOKEN;
  delete process.env.TWILIO_MESSAGING_SERVICE_SID;
  delete process.env.TWILIO_PHONE_NUMBER;
}

loadEnv();

const runId = Date.now();
const email = `downgrade.e2e.${runId}@gmail.com`;
/** Unique NANP test line — reusing a prior e2e phone trips anti-enumeration (no OTP). */
const phone = `+1202555${String(runId).slice(-4)}`;
const password = "DowngradeTest1234";

async function waitForPlan(
  tenantId: string,
  expected: string,
  timeoutMs = 90000
) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        idePlan: true,
        billingStatus: true,
        stripeSubscriptionId: true,
        stripePriceId: true,
      },
    });
    if (tenant?.idePlan === expected) {
      return tenant;
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`Timed out waiting for plan ${expected} on tenant ${tenantId}`);
}

async function payForPlan(input: {
  tenantId: string;
  userId: string;
  email: string;
  targetPlan: "pro" | "max";
}) {
  const payment = await createPlanSubscriptionPayment({
    tenantId: input.tenantId,
    userId: input.userId,
    email: input.email,
    name: "Downgrade E2E Test",
    targetPlan: input.targetPlan,
    billingInterval: "monthly",
  });

  const paymentIntentId = payment.clientSecret.split("_secret")[0];
  const stripe = getStripeClient();
  const confirmed = await stripe.paymentIntents.confirm(paymentIntentId, {
    payment_method: "pm_card_visa",
    return_url: "https://example.com/lookup?billing=success",
  });
  if (confirmed.status !== "succeeded") {
    throw new Error(`Expected succeeded PaymentIntent, got ${confirmed.status}`);
  }

  // Same path as ideConfirmSubscriptionPaymentAction (webhook may lag / not hit local).
  const subscription = await stripe.subscriptions.retrieve(payment.subscriptionId);
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer?.id;
  if (!customerId) throw new Error("Subscription missing customer");
  await applyStripeSubscriptionToTenant({
    tenantId: input.tenantId,
    userId: input.userId,
    subscription,
    customerId,
    source: "stripe_embedded_confirm",
  });

  return payment.subscriptionId;
}

async function main() {
  console.log("Stripe downgrade E2E");
  console.log("Email:", email);

  const proPrice = priceIdForPlanInterval("pro", "monthly");
  const maxPrice = priceIdForPlanInterval("max", "monthly");
  if (!proPrice || !maxPrice) {
    throw new Error("Missing Stripe Pro/Max monthly price IDs in env");
  }

  const signup = await signUpIdeAccount({
    fullName: "Downgrade E2E Test",
    email,
    phone,
    password,
    acceptedTerms: true,
    plan: "max",
    billingInterval: "monthly",
  });
  const code = signup.devPhoneCode;
  if (!code) {
    throw new Error(
      "Expected dev phone verification code (PHONE_VERIFICATION_DEV_MODE=1). " +
        "If email/phone is already enrolled, anti-enumeration omits the OTP."
    );
  }

  const activated = await completePendingSignupByPhoneCode(signup.publicToken, code);
  console.log("Tenant:", activated.tenantId);

  // 1) Self-serve downgrade while Stripe is live must be blocked (portal path).
  await expectReject(
    () =>
      changeIdeTenantPlan({
        tenantId: activated.tenantId,
        userId: activated.userId,
        currentPlan: "max",
        targetPlan: "pro",
      }),
    /billing portal/i
  );
  console.log("OK — self-serve Max→Pro rejected (portal required)");

  // 2) Upgrade to Max via payment (start from free after signup activation).
  const subscriptionId = await payForPlan({
    tenantId: activated.tenantId,
    userId: activated.userId,
    email: activated.email,
    targetPlan: "max",
  });
  console.log("Paid Max subscription:", subscriptionId);

  let tenant = await waitForPlan(activated.tenantId, "max");
  console.log("OK — on Max:", {
    idePlan: tenant.idePlan,
    billingStatus: tenant.billingStatus,
    stripePriceId: tenant.stripePriceId,
  });

  // 3) Self-serve downgrade still blocked while subscribed.
  await expectReject(
    () =>
      changeIdeTenantPlan({
        tenantId: activated.tenantId,
        userId: activated.userId,
        currentPlan: "max",
        targetPlan: "pro",
      }),
    /billing portal/i
  );
  console.log("OK — self-serve Max→Pro still rejected while subscribed");

  // 4) Simulate billing-portal plan switch: Max monthly → Pro monthly.
  const stripe = getStripeClient();
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const itemId = subscription.items.data[0]?.id;
  if (!itemId) throw new Error("Subscription has no items");

  const updated = await stripe.subscriptions.update(subscriptionId, {
    items: [{ id: itemId, price: proPrice }],
    proration_behavior: "create_prorations",
  });
  console.log("Stripe subscription updated to Pro price");

  // Mirror webhook sync (portal fires customer.subscription.updated).
  const customerId =
    typeof updated.customer === "string" ? updated.customer : updated.customer?.id;
  if (!customerId) throw new Error("Missing customer on subscription");

  await applyStripeSubscriptionToTenant({
    tenantId: activated.tenantId,
    userId: activated.userId,
    subscription: updated,
    customerId,
    source: "stripe_subscription_updated",
  });

  tenant = await waitForPlan(activated.tenantId, "pro", 15000);
  console.log("OK — downgraded Max→Pro via subscription update:", {
    idePlan: tenant.idePlan,
    stripePriceId: tenant.stripePriceId,
  });

  // 5) Cancel → Free (portal cancel at period end often keeps access until end;
  //     deleted subscription clears to free immediately — exercise cancel+delete).
  await stripe.subscriptions.cancel(subscriptionId);
  const deleted = await stripe.subscriptions.retrieve(subscriptionId);
  // clearStripe path is what webhook customer.subscription.deleted runs.
  const { clearStripeSubscriptionForTenant } = await import(
    "@/lib/stripe/sync-subscription"
  );
  await clearStripeSubscriptionForTenant(activated.tenantId);
  void deleted;

  tenant = await waitForPlan(activated.tenantId, "free", 15000);
  console.log("OK — canceled to Free:", {
    idePlan: tenant.idePlan,
    billingStatus: tenant.billingStatus,
    stripeSubscriptionId: tenant.stripeSubscriptionId,
  });

  // 6) Portal configuration must allow subscription price updates (customer UX).
  const configs = await stripe.billingPortal.configurations.list({
    limit: 20,
    expand: ["data.features.subscription_update.products"],
  });
  const defaultConfig = configs.data.find((c) => c.is_default && c.active);
  if (!defaultConfig) {
    throw new Error("No default Stripe billing portal configuration");
  }
  const updateEnabled = Boolean(defaultConfig.features?.subscription_update?.enabled);
  const products = defaultConfig.features?.subscription_update?.products ?? [];
  console.log("Portal config:", {
    id: defaultConfig.id,
    subscription_update: updateEnabled,
    productCount: products.length,
  });
  if (!updateEnabled) {
    throw new Error(
      "Billing portal subscription_update is disabled — customers cannot downgrade in portal"
    );
  }
  if (products.length === 0) {
    throw new Error(
      "Portal subscription_update has no products — run: node scripts/stripe-configure-portal.mjs --test"
    );
  }
  const priceIds = new Set(
    products.flatMap((p) => (p.prices ?? []).map((id) => id))
  );
  const hasPro = priceIds.has(proPrice);
  const hasMax = priceIds.has(maxPrice);
  console.log("Portal prices include Pro/Max monthly:", { hasPro, hasMax });
  if (!hasPro || !hasMax) {
    throw new Error(
      "Portal products do not list both Pro and Max monthly prices — customers cannot switch plans"
    );
  }

  console.log("SUCCESS — downgrade path verified");
}

async function expectReject(fn: () => Promise<unknown>, pattern: RegExp) {
  try {
    await fn();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!pattern.test(message)) {
      throw new Error(`Expected error matching ${pattern}, got: ${message}`);
    }
    return;
  }
  throw new Error(`Expected rejection matching ${pattern}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
