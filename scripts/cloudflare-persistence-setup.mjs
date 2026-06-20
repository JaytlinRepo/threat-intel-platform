#!/usr/bin/env node
/**
 * Validates local persistence env and prints Cloudflare Worker secret checklist.
 * Usage: npm run cf:persistence:check
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");

function readDevVars() {
  const path = resolve(root, ".dev.vars");
  if (!existsSync(path)) return {};
  const out = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (key) out[key] = value;
  }
  return out;
}

function envValue(key) {
  return process.env[key]?.trim() || readDevVars()[key]?.trim() || "";
}

const checks = [
  {
    key: "DATABASE_URL",
    required: true,
    hint: "Postgres connection string — enables tenant persistence and scheduled jobs",
  },
  {
    key: "SECRETS_ENCRYPTION_KEY",
    required: false,
    hint: "64-char hex (or passphrase) — enables encrypted_postgres connector secrets",
  },
  {
    key: "AUTH_SECRET",
    required: false,
    hint: "NextAuth session signing — required with Entra SSO",
  },
  {
    key: "CRON_SECRET",
    required: false,
    hint: "Bearer token for manual POST /api/cron/* triggers",
  },
  {
    key: "DEMO_LOGIN_ENABLED",
    required: false,
    hint: "Set to 0 on production to hide demo personas when Entra is configured",
  },
];

console.log("ThreatGrid — Cloudflare persistence checklist\n");

let missingRequired = 0;
for (const { key, required, hint } of checks) {
  const value = envValue(key);
  const ok = value.length > 0;
  const status = ok ? "ok" : required ? "MISSING" : "optional";
  if (required && !ok) missingRequired += 1;
  console.log(`  [${status.padEnd(8)}] ${key}`);
  console.log(`             ${hint}`);
  if (ok && key === "DATABASE_URL") {
    console.log(`             (${value.replace(/:[^:@/]+@/, ":***@")})`);
  }
  console.log("");
}

console.log("Apply migrations against production Postgres:");
console.log("  DATABASE_URL=... npm run db:migrate:deploy\n");

console.log("Set Worker secrets (repeat for each value):");
for (const { key } of checks) {
  console.log(`  npx wrangler secret put ${key}`);
}

console.log("\nOptional — seed tenant after migrations:");
console.log("  DATABASE_URL=... npm run db:seed:empty    # production-shaped");
console.log("  DATABASE_URL=... npm run db:seed:demo     # full walkthrough data");

if (missingRequired > 0) {
  console.error(`\n${missingRequired} required value(s) missing. Copy .dev.vars.example → .dev.vars and fill in.`);
  process.exit(1);
}

console.log("\nPersistence env looks ready for local deploy.");
