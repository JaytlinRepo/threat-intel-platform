#!/usr/bin/env node
/**
 * Register Resend webhook for email delivery events.
 *
 * Usage:
 *   node scripts/resend-setup-webhook.mjs [endpoint-url]
 *
 * Default endpoint: https://dev.intellescope.io/api/webhooks/resend
 *
 * Prints signing_secret — add to RESEND_WEBHOOK_SECRET in env (shown once).
 */
import { readFileSync } from "node:fs";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";

const key = parseEnvFile(readFileSync(".env.dev.local", "utf8")).RESEND_API_KEY;
if (!key) {
  console.error("RESEND_API_KEY missing in .env.dev.local");
  process.exit(1);
}

const endpoint =
  process.argv[2]?.trim() || "https://dev.intellescope.io/api/webhooks/resend";

const events = ["email.bounced", "email.complained", "email.failed", "email.delivered"];
const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

const list = await fetch("https://api.resend.com/webhooks", { headers }).then((r) => r.json());
const existing = (list.data ?? []).find((hook) => hook.endpoint === endpoint);

if (existing) {
  console.log(`Webhook already registered for ${endpoint}`);
  console.log(`  id: ${existing.id}`);
  console.log("  signing_secret is only shown at creation — copy from Resend dashboard if needed.");
  process.exit(0);
}

const response = await fetch("https://api.resend.com/webhooks", {
  method: "POST",
  headers,
  body: JSON.stringify({ endpoint, events }),
});

const body = await response.json();
if (!response.ok) {
  console.error("Failed to create webhook:", JSON.stringify(body, null, 2));
  process.exit(1);
}

console.log("\n✓ Webhook created");
console.log(`  endpoint: ${endpoint}`);
console.log(`  events:   ${events.join(", ")}`);
console.log(`  id:       ${body.id}`);
console.log("\nAdd to .env.dev.local and Azure secrets NOW (shown once):");
console.log(`  RESEND_WEBHOOK_SECRET=${body.signing_secret}`);
