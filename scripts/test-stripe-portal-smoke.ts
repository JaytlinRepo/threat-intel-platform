/**
 * Live Stripe portal + tax smoke (no charge).
 * Usage: npx tsx scripts/test-stripe-portal-smoke.ts
 */
import { readFileSync } from "node:fs";
import Stripe from "stripe";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";

const env = parseEnvFile(readFileSync(".env.company.production.local", "utf8"));
for (const [key, value] of Object.entries(env)) {
  if (!process.env[key]) process.env[key] = value;
}

const secret =
  process.env.STRIPE_SECRET_KEY_LIVE?.trim() ||
  process.env.STRIPE_SECRET_KEY?.trim() ||
  "";
if (!secret.startsWith("sk_live_")) {
  console.error("Need STRIPE_SECRET_KEY_LIVE");
  process.exit(1);
}

const { assertProductionConfirmed } = await import("./production-guards.mjs");
try {
  assertProductionConfirmed({
    action: "test-stripe-portal-smoke (live)",
    requireLiveStripe: true,
    stripeLive: true,
    env: { ...process.env, STRIPE_MODE: "live" },
  });
} catch (error) {
  if (error && typeof error === "object" && "code" in error && error.code === "PRODUCTION_CONFIRM_REQUIRED") {
    process.exit(2);
  }
  throw error;
}

const stripe = new Stripe(secret, { apiVersion: "2025-02-24.acacia" });

async function main() {
  const configs = await stripe.billingPortal.configurations.list({ limit: 10 });
  console.log(`portal configs: ${configs.data.length}`);
  let defaultConfig = configs.data.find((c) => c.is_default && c.active);

  if (!defaultConfig) {
    console.log("No default portal config — creating one…");
    defaultConfig = await stripe.billingPortal.configurations.create({
      business_profile: {
        headline: "Manage your Intellescope Lookup subscription",
        privacy_policy_url: "https://intellescope.io/legal/privacy",
        terms_of_service_url: "https://intellescope.io/legal/terms",
      },
      features: {
        customer_update: {
          enabled: true,
          allowed_updates: ["email", "address", "tax_id"],
        },
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        subscription_cancel: {
          enabled: true,
          mode: "at_period_end",
          proration_behavior: "none",
        },
        subscription_update: {
          enabled: true,
          default_allowed_updates: ["price"],
          proration_behavior: "create_prorations",
        },
      },
    });
    console.log(`created portal config ${defaultConfig.id}`);
  } else {
    console.log(
      `default portal: ${defaultConfig.id} active=${defaultConfig.active}`
    );
    console.log(
      "  features:",
      JSON.stringify({
        customer_update: defaultConfig.features?.customer_update?.enabled,
        invoice_history: defaultConfig.features?.invoice_history?.enabled,
        payment_method_update: defaultConfig.features?.payment_method_update?.enabled,
        subscription_cancel: defaultConfig.features?.subscription_cancel?.enabled,
        subscription_update: defaultConfig.features?.subscription_update?.enabled,
      })
    );
  }

  try {
    const tax = await stripe.tax.settings.retrieve();
    console.log(
      "tax.settings:",
      JSON.stringify({
        status: tax.status,
        head_office: tax.head_office ?? null,
        defaults: tax.defaults ?? null,
      })
    );
  } catch (error) {
    console.log(
      "tax.settings:",
      error instanceof Error ? error.message : String(error)
    );
  }

  const customer = await stripe.customers.create({
    email: `portal-smoke-${Date.now()}@intellescope.test`,
    metadata: { purpose: "portal_smoke" },
  });
  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: customer.id,
      return_url: "https://intellescope.io/lookup/account/usage",
      configuration: defaultConfig.id,
    });
    console.log(`portal session OK: ${Boolean(session.url)}`);
  } finally {
    await stripe.customers.del(customer.id);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
