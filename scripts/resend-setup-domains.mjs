#!/usr/bin/env node
/** Register Intellescope domains in Resend and print DNS records. */
import { readFileSync } from "node:fs";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";

const key = parseEnvFile(readFileSync(".env.dev.local", "utf8")).RESEND_API_KEY;

async function addDomain(name) {
  const res = await fetch("https://api.resend.com/domains", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name, region: "us-east-1" }),
  });
  const body = await res.json();
  return { name, status: res.status, body };
}

async function getDomain(id) {
  const res = await fetch(`https://api.resend.com/domains/${id}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
  return res.json();
}

const domains = ["dev.intellescope.io", "intellescope.io"];
for (const name of domains) {
  const result = await addDomain(name);
  console.log(`\n=== ${name} (${result.status}) ===`);
  console.log(JSON.stringify(result.body, null, 2));
}

const list = await fetch("https://api.resend.com/domains", {
  headers: { Authorization: `Bearer ${key}` },
}).then((r) => r.json());

for (const row of list.data ?? []) {
  if (!row.name?.includes("intellescope")) continue;
  const detail = await getDomain(row.id);
  console.log(`\n--- DNS for ${row.name} (status: ${detail.status}) ---`);
  for (const record of detail.records ?? []) {
    console.log(`${record.type}\t${record.name}\t${record.value}\t(${record.status})`);
  }
}
