#!/usr/bin/env node
/**
 * Print Stripe webhook setup instructions.
 *
 * 1. Create products/prices: node scripts/stripe-setup-products.mjs
 * 2. Set STRIPE_*_TEST / STRIPE_*_LIVE (or unsuffixed) env vars
 * 3. Add webhook endpoint in Stripe Dashboard or:
 *    stripe listen --forward-to localhost:3001/api/webhooks/stripe
 */
import { readFileSync } from "node:fs";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";

const envFile = process.argv.includes("--production")
  ? ".env.production.local"
  : ".env.dev.local";

let baseUrl = "https://dev.intellescope.io";
try {
  const env = parseEnvFile(readFileSync(envFile, "utf8"));
  baseUrl = env.NEXTAUTH_URL?.replace(/\/$/, "") || baseUrl;
} catch {
  // ignore
}

const endpoint = `${baseUrl}/api/webhooks/stripe`;

console.log(`
Stripe integration checklist
============================

Pricing (Lookup freemium — per account):
  Pro  — $40 / mo  or $200 / yr
  Max  — $100 / mo or $1000 / yr

Pricing (Enterprise — per seat, sales-led; soft overages):
  Enterprise Pro  — $30 per seat / mo  or $150 per seat / yr  (+ metered overage)
  Enterprise Max  — $100 per seat / mo or $1000 per seat / yr (+ metered overage)

1. Create products and prices in Stripe:
   node scripts/stripe-setup-products.mjs              # Lookup sandbox
   node scripts/stripe-setup-products.mjs --live       # Lookup live
   node scripts/stripe-setup-enterprise-products.mjs --test
   CONFIRM_STRIPE_LIVE=I_UNDERSTAND node scripts/stripe-setup-enterprise-products.mjs --live
   node scripts/stripe-configure-enterprise-portal.mjs --test
   CONFIRM_STRIPE_LIVE=I_UNDERSTAND node scripts/stripe-configure-enterprise-portal.mjs --live

2. Add both sets to ${envFile} (keep sandbox + live side-by-side):
   STRIPE_MODE=test

   STRIPE_SECRET_KEY_TEST=sk_test_...
   STRIPE_WEBHOOK_SECRET_TEST=whsec_...
   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY_TEST=pk_test_...
   STRIPE_PRICE_ID_PRO_MONTHLY_TEST=price_...
   STRIPE_PRICE_ID_PRO_ANNUAL_TEST=price_...
   STRIPE_PRICE_ID_MAX_MONTHLY_TEST=price_...
   STRIPE_PRICE_ID_MAX_ANNUAL_TEST=price_...

   STRIPE_SECRET_KEY_LIVE=sk_live_...
   STRIPE_WEBHOOK_SECRET_LIVE=whsec_...
   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY_LIVE=pk_live_...
   STRIPE_PRICE_ID_PRO_MONTHLY_LIVE=price_...
   STRIPE_PRICE_ID_PRO_ANNUAL_LIVE=price_...
   STRIPE_PRICE_ID_MAX_MONTHLY_LIVE=price_...
   STRIPE_PRICE_ID_MAX_ANNUAL_LIVE=price_...

   Flip with STRIPE_MODE=live when ready. Unsuffixed STRIPE_* still works as fallback.

3. Register webhook endpoint:
   ${endpoint}

   Events:
   - checkout.session.completed
   - customer.subscription.updated
   - customer.subscription.deleted
   - invoice.payment_failed

4. Customer Portal is configured via API (or Dashboard → Settings → Billing → Portal).

5. Local testing:
   stripe listen --forward-to localhost:3001/api/webhooks/stripe
   # then set STRIPE_WEBHOOK_SECRET_TEST to the whsec_ printed by stripe listen
   # OR rely on the deployed webhook at ${endpoint} with shared dev DB
`);
