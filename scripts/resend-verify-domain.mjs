#!/usr/bin/env node
/**
 * Print Resend DNS records for Namecheap and poll until verified.
 * Run: node scripts/resend-verify-domain.mjs
 */
import { readFileSync } from "node:fs";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";

const key = parseEnvFile(readFileSync(".env.dev.local", "utf8")).RESEND_API_KEY;
const headers = { Authorization: `Bearer ${key}` };

const list = await fetch("https://api.resend.com/domains", { headers }).then((r) => r.json());
const domain = (list.data ?? []).find((d) => d.name === "intellescope.io");
if (!domain) {
  console.error("intellescope.io not found in Resend — run: node scripts/resend-setup-domains.mjs");
  process.exit(1);
}

const detail = await fetch(`https://api.resend.com/domains/${domain.id}`, { headers }).then((r) =>
  r.json()
);

console.log("\nAdd these at Namecheap → intellescope.io → Advanced DNS:\n");
console.log("| Type | Host | Value |");
console.log("|------|------|-------|");
for (const record of detail.records ?? []) {
  const host = record.name === "resend._domainkey" ? "resend._domainkey" : record.name;
  console.log(`| ${record.type} | ${host} | ${record.value} |`);
}
if (detail.records?.some((r) => r.type === "MX")) {
  console.log("\nFor MX records set Priority to 10 in Namecheap.\n");
}

const maxAttempts = 24;
for (let attempt = 1; attempt <= maxAttempts; attempt++) {
  await fetch(`https://api.resend.com/domains/${domain.id}/verify`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
  });
  const status = await fetch(`https://api.resend.com/domains/${domain.id}`, { headers }).then((r) =>
    r.json()
  );
  console.log(`[${attempt}/${maxAttempts}] domain status: ${status.status}`);
  if (status.status === "verified") {
    console.log("✓ intellescope.io verified — ready to send.");
    process.exit(0);
  }
  await new Promise((r) => setTimeout(r, 10_000));
}

console.error("DNS not verified yet. Add the records above, wait for propagation, then re-run.");
process.exit(1);
