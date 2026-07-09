#!/usr/bin/env node
/**
 * Point the Stripe test webhook at the given URL (idempotent).
 * Usage: node scripts/stripe-update-webhook-url.mjs https://dev.intellescope.io/api/webhooks/stripe
 */
import { readFileSync } from "node:fs";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";

const targetUrl = process.argv[2]?.trim();
if (!targetUrl) {
  console.error("Usage: node scripts/stripe-update-webhook-url.mjs <webhook-url>");
  process.exit(1);
}

const env = parseEnvFile(readFileSync(".env.dev.local", "utf8"));
const key = env.STRIPE_SECRET_KEY?.trim();
if (!key) {
  console.error("Missing STRIPE_SECRET_KEY in .env.dev.local");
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
  console.log(`Stripe webhook already set: ${existing.url} (${existing.id})`);
  process.exit(0);
}

const devEndpoint = list.data.find((ep) =>
  ep.url.includes("intellescope") || ep.url.includes("azurecontainerapps")
);
if (!devEndpoint) {
  console.error("No Intellescope webhook endpoint found in Stripe. Create one first.");
  process.exit(1);
}

const updated = await stripe(`/webhook_endpoints/${devEndpoint.id}`, "POST", {
  url: targetUrl,
});
console.log(`Updated Stripe webhook ${updated.id} → ${updated.url}`);
