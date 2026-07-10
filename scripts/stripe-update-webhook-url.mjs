#!/usr/bin/env node
/**
 * Point a Stripe webhook at the given URL (idempotent).
 *
 * Usage:
 *   node scripts/stripe-update-webhook-url.mjs https://dev.intellescope.io/api/webhooks/stripe
 *   node scripts/stripe-update-webhook-url.mjs --live https://intellescope.io/api/webhooks/stripe
 *   node scripts/stripe-update-webhook-url.mjs --test https://dev.intellescope.io/api/webhooks/stripe
 *
 * Resolves STRIPE_SECRET_KEY_{TEST|LIVE} then unsuffixed STRIPE_SECRET_KEY from .env.dev.local.
 */
import { readFileSync } from "node:fs";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";

const args = process.argv.slice(2);
const modeFlag = args.find((a) => a === "--live" || a === "--test");
const targetUrl = args.find((a) => !a.startsWith("--"))?.trim();
if (!targetUrl) {
  console.error(
    "Usage: node scripts/stripe-update-webhook-url.mjs [--test|--live] <webhook-url>"
  );
  process.exit(1);
}

const env = parseEnvFile(readFileSync(".env.dev.local", "utf8"));

function resolveMode() {
  if (modeFlag === "--live") return "live";
  if (modeFlag === "--test") return "test";
  const explicit = env.STRIPE_MODE?.trim().toLowerCase();
  if (explicit === "live" || explicit === "test") return explicit;
  if (env.INTELLESCOPE_ENV?.trim().toLowerCase() === "production") return "live";
  return "test";
}

function resolveSecret(mode) {
  const suffix = mode === "live" ? "LIVE" : "TEST";
  return (
    env[`STRIPE_SECRET_KEY_${suffix}`]?.trim() ||
    env.STRIPE_SECRET_KEY?.trim() ||
    ""
  );
}

const mode = resolveMode();
const key = resolveSecret(mode);
if (!key) {
  const suffix = mode === "live" ? "LIVE" : "TEST";
  console.error(
    `Missing STRIPE_SECRET_KEY_${suffix} (or STRIPE_SECRET_KEY) in .env.dev.local`
  );
  process.exit(1);
}

async function stripe(path, method = "GET", body) {
  const init = { method, headers: { Authorization: `Bearer ${key}` } };
  if (body) {
    init.headers["Content-Type"] = "application/x-www-form-urlencoded";
    init.body = new URLSearchParams(body).toString();
  }
  const res = await fetch(`https://api.stripe.com/v1${path}`, init);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error?.message || `HTTP ${res.status}`);
  return json;
}

const list = await stripe("/webhook_endpoints?limit=20");
const existing = list.data.find((ep) => ep.url === targetUrl);
if (existing) {
  console.log(
    `Stripe ${mode} webhook already set: ${existing.url} (${existing.id})`
  );
  process.exit(0);
}

const events = [
  "checkout.session.completed",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.payment_failed",
];

const intellescopeEndpoint = list.data.find(
  (ep) =>
    ep.url.includes("intellescope") || ep.url.includes("azurecontainerapps")
);

if (intellescopeEndpoint) {
  const updated = await stripe(`/webhook_endpoints/${intellescopeEndpoint.id}`, "POST", {
    url: targetUrl,
  });
  console.log(
    `Updated Stripe ${mode} webhook ${updated.id} → ${updated.url}`
  );
  process.exit(0);
}

const body = new URLSearchParams();
body.set("url", targetUrl);
body.set(
  "description",
  mode === "live"
    ? "Intellescope Lookup billing (production)"
    : "Intellescope Lookup billing (dev)"
);
for (const event of events) {
  body.append("enabled_events[]", event);
}

const created = await stripe("/webhook_endpoints", "POST", Object.fromEntries(body));
console.log(`Created Stripe ${mode} webhook ${created.id} → ${created.url}`);
if (created.secret) {
  const envKey =
    mode === "live" ? "STRIPE_WEBHOOK_SECRET_LIVE" : "STRIPE_WEBHOOK_SECRET_TEST";
  console.log(`Add to .env.dev.local: ${envKey}=${created.secret}`);
}
