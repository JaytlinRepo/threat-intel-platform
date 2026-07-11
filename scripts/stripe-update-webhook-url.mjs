#!/usr/bin/env node
/**
 * Point a Stripe webhook at the given URL (idempotent).
 *
 * Usage:
 *   node scripts/stripe-update-webhook-url.mjs https://dev.intellescope.io/api/webhooks/stripe
 *   node scripts/stripe-update-webhook-url.mjs --live https://intellescope.io/api/webhooks/stripe
 *   node scripts/stripe-update-webhook-url.mjs --test https://dev.intellescope.io/api/webhooks/stripe
 *   node scripts/stripe-update-webhook-url.mjs --env-file .env.company.production.local --live https://intellescope.io/api/webhooks/stripe
 *
 * Resolves STRIPE_SECRET_KEY_{TEST|LIVE} then unsuffixed STRIPE_SECRET_KEY.
 */
import { existsSync, readFileSync } from "node:fs";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";

const args = process.argv.slice(2);
const modeFlag = args.find((a) => a === "--live" || a === "--test");
const envFileFlagIdx = args.findIndex((a) => a === "--env-file");
const envFileFromFlag =
  envFileFlagIdx >= 0 ? args[envFileFlagIdx + 1]?.trim() : "";
const targetUrl = args.find(
  (a, i) =>
    !a.startsWith("--") &&
    !(envFileFlagIdx >= 0 && i === envFileFlagIdx + 1)
)?.trim();
if (!targetUrl) {
  console.error(
    "Usage: node scripts/stripe-update-webhook-url.mjs [--env-file path] [--test|--live] <webhook-url>"
  );
  process.exit(1);
}

const envFileCandidates = [
  envFileFromFlag,
  ".env.company.production.local",
  ".env.production.local",
  ".env.dev.local",
  ".env.local",
].filter(Boolean);
const envFile = envFileCandidates.find((p) => existsSync(p));
if (!envFile) {
  console.error(`No env file found (tried: ${envFileCandidates.join(", ")})`);
  process.exit(1);
}
const env = parseEnvFile(readFileSync(envFile, "utf8"));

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
if (mode === "live") {
  const { assertProductionConfirmed } = await import("./production-guards.mjs");
  try {
    assertProductionConfirmed({
      action: "stripe-update-webhook-url --live",
      requireLiveStripe: true,
      stripeLive: true,
      env: { ...env, STRIPE_MODE: "live" },
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "PRODUCTION_CONFIRM_REQUIRED") {
      process.exit(2);
    }
    throw error;
  }
}

const key = resolveSecret(mode);
if (!key) {
  const suffix = mode === "live" ? "LIVE" : "TEST";
  console.error(
    `Missing STRIPE_SECRET_KEY_${suffix} (or STRIPE_SECRET_KEY) in ${envFile}`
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
