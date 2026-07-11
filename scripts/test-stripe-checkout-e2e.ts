#!/usr/bin/env node
/**
 * End-to-end Stripe embedded subscription payment against DB + webhook.
 *
 * Usage: npx tsx scripts/test-stripe-checkout-e2e.ts
 */
import { readFileSync } from "node:fs";
import { prisma } from "@/lib/db/client";
import { signUpIdeAccount } from "@/lib/ide/signup";
import { completePendingSignupByPhoneCode } from "@/lib/ide/pending-signup";
import { createPlanSubscriptionPayment } from "@/lib/stripe/embedded-subscription";
import { getStripeClient } from "@/lib/stripe/client";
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
  // Never hit Resend with fixture @*.test addresses (causes bounce alerts).
  process.env.EMAIL_DEV_LOG_MODE = "1";
  delete process.env.RESEND_API_KEY;
}

loadEnv();

const email = `checkout-e2e-${Date.now()}@intellescope.test`;
const password = "CheckoutTest1234";

async function waitForPlan(tenantId: string, expected: string, timeoutMs = 90000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { idePlan: true, billingStatus: true, stripeSubscriptionId: true },
    });
    if (tenant?.idePlan === expected && tenant.stripeSubscriptionId) {
      return tenant;
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`Timed out waiting for plan ${expected} on tenant ${tenantId}`);
}

async function main() {
  console.log("Stripe embedded payment E2E test");
  console.log("Email:", email);

  const signup = await signUpIdeAccount({
    fullName: "Checkout E2E Test",
    email,
    phone: "+12015550199",
    password,
    acceptedTerms: true,
    plan: "pro",
    billingInterval: "monthly",
  });

  const code = signup.devPhoneCode;
  if (!code) {
    throw new Error("Expected dev phone verification code (set PHONE_VERIFICATION_DEV_MODE=1)");
  }

  const activated = await completePendingSignupByPhoneCode(signup.publicToken, code);
  if (!activated.checkoutPath) {
    throw new Error("Activation did not return a checkout path — is Stripe configured?");
  }

  console.log("Tenant:", activated.tenantId);
  console.log("Checkout path:", activated.checkoutPath);

  const payment = await createPlanSubscriptionPayment({
    tenantId: activated.tenantId,
    userId: activated.userId,
    email: activated.email,
    name: "Checkout E2E Test",
    targetPlan: "pro",
    billingInterval: "monthly",
  });

  const paymentIntentId = payment.clientSecret.split("_secret")[0];
  console.log("Confirming PaymentIntent", paymentIntentId);

  const stripe = getStripeClient();
  const confirmed = await stripe.paymentIntents.confirm(paymentIntentId, {
    payment_method: "pm_card_visa",
    return_url: "https://example.com/lookup?billing=success",
  });
  if (confirmed.status !== "succeeded") {
    throw new Error(`Expected succeeded PaymentIntent, got ${confirmed.status}`);
  }
  console.log("PaymentIntent succeeded");

  console.log("Waiting for webhook / sync to upgrade tenant…");
  const tenant = await waitForPlan(activated.tenantId, "pro");
  console.log("SUCCESS — tenant upgraded:", {
    idePlan: tenant.idePlan,
    billingStatus: tenant.billingStatus,
    stripeSubscriptionId: tenant.stripeSubscriptionId,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
