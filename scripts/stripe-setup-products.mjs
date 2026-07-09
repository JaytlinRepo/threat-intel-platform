#!/usr/bin/env node
/**
 * Create Intellescope Lookup Pro/Max products and recurring prices in Stripe.
 *
 * Usage:
 *   node scripts/stripe-setup-products.mjs              # reads .env.dev.local
 *   node scripts/stripe-setup-products.mjs --production # reads .env.production.local
 *
 * Requires STRIPE_SECRET_KEY in the env file.
 */
import { readFileSync } from "node:fs";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";

const envFile = process.argv.includes("--production")
  ? ".env.production.local"
  : ".env.dev.local";

const env = parseEnvFile(readFileSync(envFile, "utf8"));
const secretKey = env.STRIPE_SECRET_KEY?.trim();
if (!secretKey) {
  console.error(`Missing STRIPE_SECRET_KEY in ${envFile}`);
  process.exit(1);
}

const CATALOG = [
  {
    plan: "pro",
    productName: "Intellescope Lookup Pro",
    productDescription: "Pro tier — bulk paste, 90-day history, higher lookup quota.",
    prices: [
      { interval: "monthly", envKey: "STRIPE_PRICE_ID_PRO_MONTHLY", amountCents: 2000 },
      { interval: "annual", envKey: "STRIPE_PRICE_ID_PRO_ANNUAL", amountCents: 10000 },
    ],
  },
  {
    plan: "max",
    productName: "Intellescope Lookup Max",
    productDescription: "Max tier — highest lookup quota, unlimited briefs and reports.",
    prices: [
      { interval: "monthly", envKey: "STRIPE_PRICE_ID_MAX_MONTHLY", amountCents: 10000 },
      { interval: "annual", envKey: "STRIPE_PRICE_ID_MAX_ANNUAL", amountCents: 100000 },
    ],
  },
];

async function stripeRequest(path, method, body) {
  const init = {
    method,
    headers: {
      Authorization: `Bearer ${secretKey}`,
    },
  };
  if (method !== "GET" && body) {
    init.headers["Content-Type"] = "application/x-www-form-urlencoded";
    init.body = new URLSearchParams(body).toString();
  }
  const response = await fetch(`https://api.stripe.com/v1${path}`, init);
  const json = await response.json();
  if (!response.ok) {
    throw new Error(json.error?.message || `Stripe API error ${response.status}`);
  }
  return json;
}

async function findProductByName(name) {
  const list = await stripeRequest("/products?limit=100&active=true", "GET");
  return list.data.find((product) => product.name === name) ?? null;
}

async function findPriceForProduct(productId, interval, amountCents) {
  const list = await stripeRequest(
    `/prices?product=${productId}&limit=100&active=true`,
    "GET"
  );
  return (
    list.data.find(
      (price) =>
        price.recurring?.interval === interval &&
        price.unit_amount === amountCents &&
        price.currency === "usd"
    ) ?? null
  );
}

async function ensureProduct(name, description) {
  const existing = await findProductByName(name);
  if (existing) return existing;
  return stripeRequest("/products", "POST", {
    name,
    description,
    "metadata[product]": "lookup",
  });
}

async function ensurePrice(productId, interval, amountCents) {
  const existing = await findPriceForProduct(productId, interval, amountCents);
  if (existing) return existing;
  return stripeRequest("/prices", "POST", {
    product: productId,
    currency: "usd",
    unit_amount: String(amountCents),
    "recurring[interval]": interval,
    "recurring[interval_count]": "1",
  });
}

console.log(`Using Stripe key from ${envFile}\n`);

const envLines = [];
for (const item of CATALOG) {
  const product = await ensureProduct(item.productName, item.productDescription);
  console.log(`${item.plan.toUpperCase()} product: ${product.id} (${product.name})`);

  for (const priceSpec of item.prices) {
    const stripeInterval = priceSpec.interval === "annual" ? "year" : "month";
    const price = await ensurePrice(product.id, stripeInterval, priceSpec.amountCents);
    const display =
      priceSpec.interval === "monthly"
        ? `$${priceSpec.amountCents / 100}/mo`
        : `$${priceSpec.amountCents / 100}/yr`;
    console.log(`  ${priceSpec.interval}: ${price.id} (${display})`);
    envLines.push(`${priceSpec.envKey}=${price.id}`);
  }
  console.log("");
}

console.log("Add these to your env file:\n");
for (const line of envLines) {
  console.log(line);
}
console.log("");
