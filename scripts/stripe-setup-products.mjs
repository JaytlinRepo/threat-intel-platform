#!/usr/bin/env node
/**
 * Create Intellescope Lookup Pro/Max products and recurring prices in Stripe.
 *
 * Usage:
 *   node scripts/stripe-setup-products.mjs              # .env.dev.local, STRIPE_MODE or test
 *   node scripts/stripe-setup-products.mjs --live       # force live credential set
 *   node scripts/stripe-setup-products.mjs --test       # force test credential set
 *   node scripts/stripe-setup-products.mjs --production # reads .env.production.local
 *
 * Resolves STRIPE_SECRET_KEY_{TEST|LIVE} then unsuffixed STRIPE_SECRET_KEY.
 * Prints price env keys with the matching mode suffix.
 */
import { readFileSync } from "node:fs";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";

const envFile = process.argv.includes("--production")
  ? ".env.production.local"
  : ".env.dev.local";

const env = parseEnvFile(readFileSync(envFile, "utf8"));

function resolveMode() {
  if (process.argv.includes("--live")) return "live";
  if (process.argv.includes("--test")) return "test";
  const explicit = env.STRIPE_MODE?.trim().toLowerCase();
  if (explicit === "live" || explicit === "test") return explicit;
  if (env.INTELLESCOPE_ENV?.trim().toLowerCase() === "production") return "live";
  if (process.argv.includes("--production")) return "live";
  return "test";
}

function resolveStripeEnv(baseName, mode) {
  const suffix = mode === "live" ? "LIVE" : "TEST";
  const modeSpecific = env[`${baseName}_${suffix}`]?.trim();
  if (modeSpecific) return modeSpecific;
  return env[baseName]?.trim() || "";
}

const mode = resolveMode();
const modeSuffix = mode === "live" ? "LIVE" : "TEST";
const secretKey = resolveStripeEnv("STRIPE_SECRET_KEY", mode);
if (!secretKey) {
  console.error(
    `Missing STRIPE_SECRET_KEY_${modeSuffix} (or STRIPE_SECRET_KEY) in ${envFile}`
  );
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

const SAAS_TAX_CODE = "txcd_10103001"; // Software as a Service (SaaS) - Business Use

async function ensureProduct(name, description) {
  const existing = await findProductByName(name);
  if (existing) {
    if (existing.tax_code !== SAAS_TAX_CODE) {
      return stripeRequest(`/products/${existing.id}`, "POST", {
        tax_code: SAAS_TAX_CODE,
      });
    }
    return existing;
  }
  return stripeRequest("/products", "POST", {
    name,
    description,
    tax_code: SAAS_TAX_CODE,
    "metadata[product]": "lookup",
  });
}

async function ensurePrice(productId, interval, amountCents) {
  const existing = await findPriceForProduct(productId, interval, amountCents);
  if (existing) {
    if (existing.tax_behavior === "unspecified") {
      return stripeRequest(`/prices/${existing.id}`, "POST", {
        tax_behavior: "exclusive",
      });
    }
    return existing;
  }
  return stripeRequest("/prices", "POST", {
    product: productId,
    currency: "usd",
    unit_amount: String(amountCents),
    tax_behavior: "exclusive",
    "recurring[interval]": interval,
    "recurring[interval_count]": "1",
  });
}

console.log(`Using Stripe ${mode} key from ${envFile}\n`);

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
    envLines.push(`${priceSpec.envKey}_${modeSuffix}=${price.id}`);
  }
  console.log("");
}

console.log(`Add these to your env file (mode=${mode}):\n`);
for (const line of envLines) {
  console.log(line);
}
console.log("");
