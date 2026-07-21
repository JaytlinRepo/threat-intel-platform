#!/usr/bin/env node
/**
 * Create Intellescope Enterprise catalog in Stripe (sales-led quotes/invoices).
 *
 * - Enterprise Pro seats at $30 per seat / mo · $150 per seat / yr; Max at Lookup Max list rates
 * - Metered overage prices for usage above soft included allotments
 * - Does NOT wire freemium Lookup self-serve checkout
 *
 * Usage:
 *   node scripts/stripe-setup-enterprise-products.mjs --test
 *   CONFIRM_STRIPE_LIVE=I_UNDERSTAND node scripts/stripe-setup-enterprise-products.mjs --live
 *   node scripts/stripe-setup-enterprise-products.mjs --live --env .env.company.production.local
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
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
const modeSuffix = mode === "live" ? "LIVE" : "TEST";

function resolve(baseName) {
  return env[`${baseName}_${modeSuffix}`]?.trim() || env[baseName]?.trim() || "";
}

const secretKey = resolve("STRIPE_SECRET_KEY");
if (!secretKey) {
  console.error(`Missing STRIPE_SECRET_KEY_${modeSuffix} (or STRIPE_SECRET_KEY) in ${envFile}`);
  process.exit(1);
}

if (mode === "live") {
  const { assertProductionConfirmed } = await import("./production-guards.mjs");
  assertProductionConfirmed({
    action: "stripe-setup-enterprise-products (live)",
    requireLiveStripe: true,
    stripeLive: true,
    env: { ...process.env, ...env, STRIPE_MODE: "live" },
  });
}

/** Keep in sync with lib/stripe/enterprise-pricing.ts + lib/stripe/pricing.ts */
const SAAS_TAX_CODE = "txcd_10103001";
const SEAT_CATALOG = [
  {
    tier: "pro",
    productName: "Intellescope Enterprise Pro",
    productDescription:
      "Enterprise platform seats at Pro rates ($30 per seat / mo). Soft usage allotments; overage billed separately. Sales-led — not Lookup self-serve.",
    productEnv: "STRIPE_PRODUCT_ID_ENTERPRISE_PRO",
    prices: [
      {
        interval: "month",
        amountCents: 3000,
        envKey: "STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_MONTHLY",
        nickname: "Enterprise Pro seat (monthly)",
      },
      {
        interval: "year",
        amountCents: 15000,
        envKey: "STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_ANNUAL",
        nickname: "Enterprise Pro seat (annual)",
      },
    ],
  },
  {
    tier: "max",
    productName: "Intellescope Enterprise Max",
    productDescription:
      "Enterprise platform seats at Max rates. Soft usage allotments; overage billed separately. Sales-led — not Lookup self-serve.",
    productEnv: "STRIPE_PRODUCT_ID_ENTERPRISE_MAX",
    prices: [
      {
        interval: "month",
        amountCents: 10000,
        envKey: "STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_MONTHLY",
        nickname: "Enterprise Max seat (monthly)",
      },
      {
        interval: "year",
        amountCents: 100000,
        envKey: "STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_ANNUAL",
        nickname: "Enterprise Max seat (annual)",
      },
    ],
  },
];

const OVERAGE_PRODUCT_NAME = "Intellescope Enterprise usage";
const OVERAGE_PRODUCT_ENV = "STRIPE_PRODUCT_ID_ENTERPRISE_USAGE";
const OVERAGE_PRICES = [
  {
    envKey: "STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_SHARED",
    meterEnvKey: "STRIPE_METER_ID_ENTERPRISE_OVERAGE_SHARED",
    amountCents: 20,
    nickname: "Enterprise overage — shared usage",
    metadataKind: "shared_usage",
    eventName: "enterprise_overage_shared_usage",
    displayName: "Enterprise shared usage overage",
  },
  {
    envKey: "STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_BRIEF",
    meterEnvKey: "STRIPE_METER_ID_ENTERPRISE_OVERAGE_BRIEF",
    amountCents: 10,
    nickname: "Enterprise overage — brief",
    metadataKind: "brief",
    eventName: "enterprise_overage_brief",
    displayName: "Enterprise brief overage",
  },
  {
    envKey: "STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_REPORT",
    meterEnvKey: "STRIPE_METER_ID_ENTERPRISE_OVERAGE_REPORT",
    amountCents: 50,
    nickname: "Enterprise overage — report",
    metadataKind: "report",
    eventName: "enterprise_overage_report",
    displayName: "Enterprise report overage",
  },
  {
    envKey: "STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_MANUAL_REFRESH",
    meterEnvKey: "STRIPE_METER_ID_ENTERPRISE_OVERAGE_MANUAL_REFRESH",
    amountCents: 25,
    nickname: "Enterprise overage — manual refresh",
    metadataKind: "manual_refresh",
    eventName: "enterprise_overage_manual_refresh",
    displayName: "Enterprise manual refresh overage",
  },
];

async function stripeRequest(path, method, body) {
  const init = {
    method,
    headers: { Authorization: `Bearer ${secretKey}` },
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

async function ensureProduct(name, description, metadata) {
  const existing = await findProductByName(name);
  const patch = {
    description,
    tax_code: SAAS_TAX_CODE,
    ...Object.fromEntries(
      Object.entries(metadata).map(([key, value]) => [`metadata[${key}]`, value])
    ),
  };
  if (existing) {
    return stripeRequest(`/products/${existing.id}`, "POST", patch);
  }
  return stripeRequest("/products", "POST", { name, ...patch });
}

async function findLicensedPrice(productId, interval, amountCents) {
  const list = await stripeRequest(
    `/prices?product=${productId}&limit=100&active=true`,
    "GET"
  );
  return (
    list.data.find(
      (price) =>
        price.recurring?.interval === interval &&
        price.recurring?.usage_type !== "metered" &&
        price.unit_amount === amountCents &&
        price.currency === "usd"
    ) ?? null
  );
}

async function ensureLicensedPrice(productId, interval, amountCents, nickname) {
  const existing = await findLicensedPrice(productId, interval, amountCents);
  if (existing) {
    if (existing.tax_behavior === "unspecified") {
      return stripeRequest(`/prices/${existing.id}`, "POST", {
        tax_behavior: "exclusive",
        nickname,
      });
    }
    return existing;
  }
  return stripeRequest("/prices", "POST", {
    product: productId,
    currency: "usd",
    unit_amount: String(amountCents),
    tax_behavior: "exclusive",
    nickname,
    "recurring[interval]": interval,
    "recurring[interval_count]": "1",
    "metadata[product]": "enterprise",
    "metadata[pricing]": "per_seat",
  });
}

async function findMeteredPrice(productId, amountCents, metadataKind) {
  const list = await stripeRequest(
    `/prices?product=${productId}&limit=100&active=true`,
    "GET"
  );
  return (
    list.data.find(
      (price) =>
        price.recurring?.usage_type === "metered" &&
        price.unit_amount === amountCents &&
        price.currency === "usd" &&
        price.metadata?.overage_kind === metadataKind
    ) ?? null
  );
}

async function findMeterByEventName(eventName) {
  const list = await stripeRequest("/billing/meters?limit=100", "GET");
  return list.data.find((meter) => meter.event_name === eventName && meter.status === "active") ?? null;
}

async function ensureMeter(displayName, eventName) {
  const existing = await findMeterByEventName(eventName);
  if (existing) return existing;
  return stripeRequest("/billing/meters", "POST", {
    display_name: displayName,
    event_name: eventName,
    "default_aggregation[formula]": "sum",
    "value_settings[event_payload_key]": "value",
    "customer_mapping[type]": "by_id",
    "customer_mapping[event_payload_key]": "stripe_customer_id",
  });
}

async function ensureMeteredPrice(productId, amountCents, nickname, metadataKind, meterId) {
  const existing = await findMeteredPrice(productId, amountCents, metadataKind);
  if (existing) {
    if (existing.tax_behavior === "unspecified") {
      return stripeRequest(`/prices/${existing.id}`, "POST", {
        tax_behavior: "exclusive",
        nickname,
      });
    }
    return existing;
  }
  return stripeRequest("/prices", "POST", {
    product: productId,
    currency: "usd",
    unit_amount: String(amountCents),
    tax_behavior: "exclusive",
    nickname,
    "recurring[interval]": "month",
    "recurring[interval_count]": "1",
    "recurring[usage_type]": "metered",
    "recurring[meter]": meterId,
    "metadata[product]": "enterprise",
    "metadata[pricing]": "overage",
    "metadata[overage_kind]": metadataKind,
  });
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

async function main() {
  console.log(`Using Stripe ${mode} key from ${envFile}\n`);
  const entries = {};

  for (const item of SEAT_CATALOG) {
    const product = await ensureProduct(item.productName, item.productDescription, {
      product: "enterprise",
      tier: item.tier,
      pricing: "per_seat",
    });
    console.log(`${item.tier.toUpperCase()} product: ${product.id}`);
    entries[`${item.productEnv}_${modeSuffix}`] = product.id;

    for (const priceSpec of item.prices) {
      const price = await ensureLicensedPrice(
        product.id,
        priceSpec.interval,
        priceSpec.amountCents,
        priceSpec.nickname
      );
      const label =
        priceSpec.interval === "month"
          ? `$${priceSpec.amountCents / 100} per seat / mo`
          : `$${priceSpec.amountCents / 100} per seat / yr`;
      console.log(`  ${priceSpec.interval}: ${price.id} (${label})`);
      entries[`${priceSpec.envKey}_${modeSuffix}`] = price.id;
    }
    console.log("");
  }

  const overageProduct = await ensureProduct(
    OVERAGE_PRODUCT_NAME,
    "Metered overage for Enterprise soft allotments (lookups, briefs, reports, refreshes).",
    { product: "enterprise", pricing: "overage" }
  );
  console.log(`Usage product: ${overageProduct.id}`);
  entries[`${OVERAGE_PRODUCT_ENV}_${modeSuffix}`] = overageProduct.id;

  for (const overage of OVERAGE_PRICES) {
    const meter = await ensureMeter(overage.displayName, overage.eventName);
    if (!meter?.id) {
      throw new Error(`Failed to ensure meter for ${overage.eventName}`);
    }
    const price = await ensureMeteredPrice(
      overageProduct.id,
      overage.amountCents,
      overage.nickname,
      overage.metadataKind,
      meter.id
    );
    console.log(
      `  ${overage.metadataKind}: ${price.id} ($${(overage.amountCents / 100).toFixed(2)}/unit · meter ${meter.id})`
    );
    entries[`${overage.envKey}_${modeSuffix}`] = price.id;
    entries[`${overage.meterEnvKey}_${modeSuffix}`] = meter.id;
  }

  if (mode === "live" && envFile.includes("production")) {
    for (const [key, value] of Object.entries({ ...entries })) {
      const unsuffixed = key.replace(/_LIVE$/, "");
      if (unsuffixed !== key) entries[unsuffixed] = value;
    }
  }

  console.log(`\nEnv keys (mode=${mode}):`);
  for (const [key, value] of Object.entries(entries)) {
    console.log(`${key}=${value}`);
  }

  upsertEnvKeys(envFile, entries);
  if (existsSync(".env.dev.local") && mode === "live") {
    const liveOnly = Object.fromEntries(
      Object.entries(entries).filter(([key]) => key.endsWith("_LIVE"))
    );
    upsertEnvKeys(".env.dev.local", liveOnly);
  }
  if (existsSync(".env.company.dev.local")) {
    upsertEnvKeys(".env.company.dev.local", entries);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
