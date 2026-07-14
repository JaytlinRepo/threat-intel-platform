#!/usr/bin/env node
/**
 * Ensure Stripe Customer Portal lists Pro/Max monthly + annual prices
 * so subscribers can switch plan or billing interval.
 *
 * Usage:
 *   node scripts/stripe-configure-portal.mjs --test
 *   node scripts/stripe-configure-portal.mjs --live
 *   node scripts/stripe-configure-portal.mjs --live --env .env.company.production.local
 */
import { readFileSync } from "node:fs";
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
  console.error(`Missing STRIPE_SECRET_KEY_${suffix} (or STRIPE_SECRET_KEY) in ${envFile}`);
  process.exit(1);
}

const PRICE_IDS = {
  proMonthly: resolve("STRIPE_PRICE_ID_PRO_MONTHLY"),
  proAnnual: resolve("STRIPE_PRICE_ID_PRO_ANNUAL"),
  maxMonthly: resolve("STRIPE_PRICE_ID_MAX_MONTHLY"),
  maxAnnual: resolve("STRIPE_PRICE_ID_MAX_ANNUAL"),
};

for (const [label, id] of Object.entries(PRICE_IDS)) {
  if (!id) {
    console.error(`Missing ${label} price id in ${envFile}`);
    process.exit(1);
  }
}

const stripe = new Stripe(secretKey, { apiVersion: "2025-02-24.acacia" });

function productIdFromPrice(price) {
  return typeof price.product === "string" ? price.product : price.product.id;
}

async function main() {
  console.log(`mode=${mode} env=${envFile}`);

  const [proMonthly, proAnnual, maxMonthly, maxAnnual] = await Promise.all([
    stripe.prices.retrieve(PRICE_IDS.proMonthly),
    stripe.prices.retrieve(PRICE_IDS.proAnnual),
    stripe.prices.retrieve(PRICE_IDS.maxMonthly),
    stripe.prices.retrieve(PRICE_IDS.maxAnnual),
  ]);

  const proProduct = productIdFromPrice(proMonthly);
  const maxProduct = productIdFromPrice(maxMonthly);
  if (productIdFromPrice(proAnnual) !== proProduct) {
    throw new Error("Pro annual price is not on the same product as Pro monthly");
  }
  if (productIdFromPrice(maxAnnual) !== maxProduct) {
    throw new Error("Max annual price is not on the same product as Max monthly");
  }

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
      default_allowed_updates: ["price"],
      proration_behavior: "create_prorations",
      products: [
        {
          product: proProduct,
          prices: [PRICE_IDS.proMonthly, PRICE_IDS.proAnnual],
        },
        {
          product: maxProduct,
          prices: [PRICE_IDS.maxMonthly, PRICE_IDS.maxAnnual],
        },
      ],
    },
  };

  const list = await stripe.billingPortal.configurations.list({
    limit: 20,
    expand: ["data.features.subscription_update.products"],
  });
  let config = list.data.find((c) => c.is_default && c.active) ?? null;

  if (!config) {
    config = await stripe.billingPortal.configurations.create({
      business_profile: {
        headline: "Manage your Intellescope Lookup subscription",
        privacy_policy_url: "https://intellescope.io/legal/privacy",
        terms_of_service_url: "https://intellescope.io/legal/terms",
      },
      features,
    });
    console.log(`created portal config ${config.id}`);
  } else {
    config = await stripe.billingPortal.configurations.update(config.id, { features });
    console.log(`updated portal config ${config.id}`);
  }

  for (const extra of list.data) {
    if (extra.id !== config.id && extra.active && !extra.is_default) {
      await stripe.billingPortal.configurations.update(extra.id, { active: false });
      console.log(`deactivated duplicate ${extra.id}`);
    }
  }

  const verified = await stripe.billingPortal.configurations.retrieve(config.id, {
    expand: ["features.subscription_update.products"],
  });
  const products = verified.features.subscription_update.products ?? [];
  console.log(
    "subscription_update.products:",
    JSON.stringify(
      products.map((p) => ({ product: p.product, prices: p.prices })),
      null,
      2
    )
  );
  if (products.length < 2) {
    throw new Error("Portal products were not persisted — expected Pro and Max");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
