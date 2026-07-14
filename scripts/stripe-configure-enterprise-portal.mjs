#!/usr/bin/env node
/**
 * Ensure a Stripe Customer Portal config for Enterprise seat products
 * (Pro + Max licensed seats, quantity-adjustable). Does not attach Lookup
 * freemium Pro/Max or metered overage SKUs as switchable plans.
 *
 * Usage:
 *   node scripts/stripe-configure-enterprise-portal.mjs --test
 *   CONFIRM_STRIPE_LIVE=I_UNDERSTAND node scripts/stripe-configure-enterprise-portal.mjs --live
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import Stripe from "stripe";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";

const args = process.argv.slice(2);
const envFlagIdx = args.indexOf("--env");
const envFile =
  envFlagIdx >= 0 && args[envFlagIdx + 1]
    ? args[envFlagIdx + 1]
    : args.includes("--live")
      ? ".env.company.production.local"
      : ".env.dev.local";

const env = parseEnvFile(readFileSync(envFile, "utf8"));
const mode = args.includes("--live") ? "live" : "test";
const suffix = mode === "live" ? "LIVE" : "TEST";

function resolve(baseName) {
  return env[`${baseName}_${suffix}`]?.trim() || env[baseName]?.trim() || "";
}

const secretKey = resolve("STRIPE_SECRET_KEY");
if (!secretKey) {
  console.error(`Missing STRIPE_SECRET_KEY_${suffix} in ${envFile}`);
  process.exit(1);
}

if (mode === "live") {
  const { assertProductionConfirmed } = await import("./production-guards.mjs");
  assertProductionConfirmed({
    action: "stripe-configure-enterprise-portal (live)",
    requireLiveStripe: true,
    stripeLive: true,
    env: { ...process.env, ...env, STRIPE_MODE: "live" },
  });
}

const PRICE_IDS = {
  proMonthly: resolve("STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_MONTHLY"),
  proAnnual: resolve("STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_ANNUAL"),
  maxMonthly: resolve("STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_MONTHLY"),
  maxAnnual: resolve("STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_ANNUAL"),
};

for (const [label, id] of Object.entries(PRICE_IDS)) {
  if (!id) {
    console.error(`Missing ${label} — run stripe-setup-enterprise-products.mjs first`);
    process.exit(1);
  }
}

const stripe = new Stripe(secretKey, { apiVersion: "2025-02-24.acacia" });

function productIdFromPrice(price) {
  return typeof price.product === "string" ? price.product : price.product.id;
}

function upsertEnvKeys(filePath, entries) {
  if (!existsSync(filePath)) return;
  let text = readFileSync(filePath, "utf8");
  if (!text.endsWith("\n")) text += "\n";
  for (const [key, value] of Object.entries(entries)) {
    const line = `${key}=${value}`;
    const re = new RegExp(`^${key}=.*$`, "m");
    if (re.test(text)) text = text.replace(re, line);
    else text += `${line}\n`;
  }
  writeFileSync(filePath, text);
  console.log(`Updated ${filePath}`);
}

async function main() {
  console.log(`mode=${mode} env=${envFile}`);
  const [proMo, proYr, maxMo, maxYr] = await Promise.all([
    stripe.prices.retrieve(PRICE_IDS.proMonthly),
    stripe.prices.retrieve(PRICE_IDS.proAnnual),
    stripe.prices.retrieve(PRICE_IDS.maxMonthly),
    stripe.prices.retrieve(PRICE_IDS.maxAnnual),
  ]);

  const features = {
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
      default_allowed_updates: ["price", "quantity"],
      proration_behavior: "create_prorations",
      products: [
        {
          product: productIdFromPrice(proMo),
          prices: [proMo.id, proYr.id],
          adjustable_quantity: { enabled: true, minimum: 1 },
        },
        {
          product: productIdFromPrice(maxMo),
          prices: [maxMo.id, maxYr.id],
          adjustable_quantity: { enabled: true, minimum: 1 },
        },
      ],
    },
  };

  const existingId = resolve("STRIPE_PORTAL_CONFIGURATION_ID_ENTERPRISE");
  let config;
  if (existingId) {
    try {
      config = await stripe.billingPortal.configurations.update(existingId, {
        features,
        business_profile: {
          headline: "Manage your Intellescope Enterprise subscription",
          privacy_policy_url: "https://intellescope.io/legal/privacy",
          terms_of_service_url: "https://intellescope.io/legal/terms",
        },
      });
      console.log(`updated enterprise portal ${config.id}`);
    } catch {
      config = null;
    }
  }

  if (!config) {
    config = await stripe.billingPortal.configurations.create({
      business_profile: {
        headline: "Manage your Intellescope Enterprise subscription",
        privacy_policy_url: "https://intellescope.io/legal/privacy",
        terms_of_service_url: "https://intellescope.io/legal/terms",
      },
      features,
    });
    console.log(`created enterprise portal ${config.id}`);
  }

  const verified = await stripe.billingPortal.configurations.retrieve(config.id, {
    expand: ["features.subscription_update.products"],
  });
  console.log(
    "products:",
    JSON.stringify(
      (verified.features.subscription_update.products ?? []).map((p) => ({
        product: p.product,
        prices: p.prices,
      })),
      null,
      2
    )
  );

  const entries = {
    [`STRIPE_PORTAL_CONFIGURATION_ID_ENTERPRISE_${suffix}`]: config.id,
  };
  if (mode === "live" && envFile.includes("production")) {
    entries.STRIPE_PORTAL_CONFIGURATION_ID_ENTERPRISE = config.id;
  }
  upsertEnvKeys(envFile, entries);
  if (existsSync(".env.dev.local") && mode === "live") {
    upsertEnvKeys(".env.dev.local", {
      STRIPE_PORTAL_CONFIGURATION_ID_ENTERPRISE_LIVE: config.id,
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
