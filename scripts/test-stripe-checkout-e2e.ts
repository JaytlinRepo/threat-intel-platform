#!/usr/bin/env node
/**
 * End-to-end Stripe Checkout test against dev DB + deployed dev webhook.
 *
 * Usage: npx tsx scripts/test-stripe-checkout-e2e.ts
 */
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { prisma } from "@/lib/db/client";
import { signUpIdeAccount } from "@/lib/ide/signup";
import { completePendingSignupByPhoneCode } from "@/lib/ide/pending-signup";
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

async function payWithPlaywright(checkoutUrl: string, sessionId: string) {
  const stripe = getStripeClient();
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(60000);
    await page.goto(checkoutUrl, { waitUntil: "networkidle" });
    await page.locator("#payment-method-accordion-item-title-card").click({ force: true });
    await page.locator("#cardNumber").fill("4242424242424242");
    await page.locator("#cardExpiry").fill("1234");
    await page.locator("#cardCvc").fill("123");
    await page.locator("#billingName").fill("Checkout E2E Test");
    await page.locator("#billingPostalCode").fill("10001");
    const phone = page.locator("#phoneNumber");
    if (await phone.isVisible().catch(() => false)) await phone.fill("2015550123");
    await page.locator('button[type="submit"]').click();

    const started = Date.now();
    while (Date.now() - started < 90000) {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session.status === "complete" && session.payment_status === "paid") {
        return session;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    throw new Error("Checkout session did not complete within 90s");
  } finally {
    await browser.close();
  }
}

async function main() {
  console.log("Stripe checkout E2E test");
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
  if (!activated.checkoutUrl) {
    throw new Error("Activation did not return a checkout URL — is Stripe configured?");
  }

  console.log("Tenant:", activated.tenantId);
  console.log("Checkout session created");

  const sessionId = new URL(activated.checkoutUrl).pathname.split("/").pop()!;
  const stripe = getStripeClient();
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.status !== "open") {
    throw new Error(`Expected open checkout session, got ${session.status}`);
  }
  console.log("Stripe session verified (open,", session.amount_total, "cents)");

  console.log("Completing payment in browser…");
  const paidSession = await payWithPlaywright(activated.checkoutUrl, sessionId);
  console.log("Payment completed:", paidSession.status, paidSession.payment_status);

  console.log("Waiting for webhook to upgrade tenant…");
  const tenant = await waitForPlan(activated.tenantId, "pro");
  console.log("SUCCESS — tenant upgraded:", {
    idePlan: tenant.idePlan,
    billingStatus: tenant.billingStatus,
    stripeSubscriptionId: tenant.stripeSubscriptionId,
  });
}

main().catch((err) => {
  console.error("FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
