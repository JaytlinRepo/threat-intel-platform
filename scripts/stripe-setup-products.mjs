#!/usr/bin/env node
/**
 * Create Intellescope Lookup Pro/Max products and recurring prices in Stripe.
 * Keep amounts in sync with lib/stripe/pricing.ts.
 *
 * Usage:
 *   node scripts/stripe-setup-products.mjs              # .env.dev.local, STRIPE_MODE or test
 *   node scripts/stripe-setup-products.mjs --live       # force live credential set
 *   node scripts/stripe-setup-products.mjs --test       # force test credential set
 *   node scripts/stripe-setup-products.mjs --production # reads .env.production.local
 *   node scripts/stripe-setup-products.mjs --live --env .env.company.production.local
 *
 * Resolves STRIPE_SECRET_KEY_{TEST|LIVE} then unsuffixed STRIPE_SECRET_KEY.
 * Upserts price env keys with the matching mode suffix into the env file.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";

const args = process.argv.slice(2);
const envFlagIdx = args.indexOf("--env");
const envFile =
  envFlagIdx >= 0 && args[envFlagIdx + 1]
    ? args[envFlagIdx + 1]
    : args.includes("--production")
      ? ".env.production.local"
      : args.includes("--live") && existsSync(".env.company.production.local")
        ? ".env.company.production.local"
        : ".env.dev.local";

const env = parseEnvFile(readFileSync(envFile, "utf8"));

function resolveMode() {
  if (args.includes("--live")) return "live";
  if (args.includes("--test")) return "test";
  const explicit = env.STRIPE_MODE?.trim().toLowerCase();
  if (explicit === "live" || explicit === "test") return explicit;
  if (env.INTELLESCOPE_ENV?.trim().toLowerCase() === "production") return "live";
  if (args.includes("--production")) return "live";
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

if (mode === "live") {
  const { assertProductionConfirmed } = await import("./production-guards.mjs");
  assertProductionConfirmed({
    action: "stripe-setup-products (live)",
    requireLiveStripe: true,
    stripeLive: true,
    env: { ...process.env, ...env, STRIPE_MODE: "live" },
  });
}

/** Keep in sync with lib/stripe/pricing.ts */
const CATALOG = [
  {
    plan: "pro",
    productName: "Intellescope Lookup Pro",
    productDescription: "Pro tier — bulk paste, 90-day history, higher lookup quota, API & MCP.",
    prices: [
      { interval: "monthly", envKey: "STRIPE_PRICE_ID_PRO_MONTHLY", amountCents: 4000 },
      { interval: "annual", envKey: "STRIPE_PRICE_ID_PRO_ANNUAL", amountCents: 20000 },
    ],
  },
  {
    plan: "max",
    productName: "Intellescope Lookup Max",
    productDescription: "Max tier — highest lookup quota, unlimited briefs and reports, API & MCP.",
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

/** Archive active prices on the product that don't match the catalog amounts. */
async function archiveStalePrices(productId, keepAmountByInterval) {
  const list = await stripeRequest(
    `/prices?product=${productId}&limit=100&active=true`,
    "GET"
  );
  for (const price of list.data) {
    const interval = price.recurring?.interval;
    if (!interval || price.currency !== "usd") continue;
    const keepAmount = keepAmountByInterval[interval];
    if (keepAmount == null) continue;
    if (price.unit_amount === keepAmount) continue;
    await stripeRequest(`/prices/${price.id}`, "POST", { active: "false" });
    console.log(
      `  archived stale ${interval} price ${price.id} ($${(price.unit_amount ?? 0) / 100})`
    );
  }
}

function upsertEnvKeys(filePath, entries) {
  if (!existsSync(filePath)) {
    console.warn(`Skip writing ${filePath} (missing)`);
    return;
  }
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

console.log(`Using Stripe ${mode} key from ${envFile}\n`);

const entries = {};
for (const item of CATALOG) {
  const product = await ensureProduct(item.productName, item.productDescription);
  console.log(`${item.plan.toUpperCase()} product: ${product.id} (${product.name})`);

  const keepAmountByInterval = {};
  for (const priceSpec of item.prices) {
    const stripeInterval = priceSpec.interval === "annual" ? "year" : "month";
    keepAmountByInterval[stripeInterval] = priceSpec.amountCents;
    const price = await ensurePrice(product.id, stripeInterval, priceSpec.amountCents);
    const display =
      priceSpec.interval === "monthly"
        ? `$${priceSpec.amountCents / 100} / mo`
        : `$${priceSpec.amountCents / 100} / yr`;
    console.log(`  ${priceSpec.interval}: ${price.id} (${display})`);
    entries[`${priceSpec.envKey}_${modeSuffix}`] = price.id;
  }
  await archiveStalePrices(product.id, keepAmountByInterval);
  console.log("");
}

if (mode === "live" && envFile.includes("production")) {
  for (const [key, value] of Object.entries({ ...entries })) {
    const unsuffixed = key.replace(/_LIVE$/, "");
    if (unsuffixed !== key) entries[unsuffixed] = value;
  }
}

console.log(`Env keys (mode=${mode}):`);
for (const [key, value] of Object.entries(entries)) {
  console.log(`${key}=${value}`);
}
console.log("");

upsertEnvKeys(envFile, entries);
if (existsSync(".env.dev.local") && mode === "live") {
  const liveOnly = Object.fromEntries(
    Object.entries(entries).filter(([key]) => key.endsWith("_LIVE") || !key.includes("_TEST"))
  );
  upsertEnvKeys(".env.dev.local", liveOnly);
}
if (existsSync(".env.company.dev.local") && envFile !== ".env.company.dev.local") {
  upsertEnvKeys(".env.company.dev.local", entries);
}
if (
  mode === "live" &&
  existsSync(".env.company.production.local") &&
  envFile !== ".env.company.production.local"
) {
  upsertEnvKeys(".env.company.production.local", entries);
}
