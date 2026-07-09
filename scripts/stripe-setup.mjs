#!/usr/bin/env node
/**
 * Print Stripe webhook setup instructions.
 *
 * 1. Create products/prices: node scripts/stripe-setup-products.mjs
 * 2. Set STRIPE_PRICE_ID_* env vars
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

Pricing (Lookup paid tiers):
  Pro  — $20/month  or $100/year
  Max  — $100/month or $1000/year

1. Create products and prices in Stripe:
   node scripts/stripe-setup-products.mjs

2. Add to ${envFile}:
   STRIPE_SECRET_KEY=sk_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   STRIPE_PRICE_ID_PRO_MONTHLY=price_...
   STRIPE_PRICE_ID_PRO_ANNUAL=price_...
   STRIPE_PRICE_ID_MAX_MONTHLY=price_...
   STRIPE_PRICE_ID_MAX_ANNUAL=price_...
   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_...

3. Register webhook endpoint:
   ${endpoint}

   Events:
   - checkout.session.completed
   - customer.subscription.updated
   - customer.subscription.deleted
   - invoice.payment_failed

4. Enable Stripe Customer Portal in Dashboard (Settings → Billing → Portal).

5. Local testing:
   stripe listen --forward-to localhost:3001/api/webhooks/stripe
`);
