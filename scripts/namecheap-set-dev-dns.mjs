#!/usr/bin/env node
/**
 * Add dev.intellescope.io CNAME + asuid TXT via Namecheap API.
 * Requires: NAMECHEAP_API_USER, NAMECHEAP_API_KEY, NAMECHEAP_CLIENT_IP
 *
 * Usage:
 *   node scripts/namecheap-set-dev-dns.mjs --cname-target <fqdn> --txt-value <id>
 */
import { readFileSync } from "node:fs";
import { parseEnvFile } from "./resolve-local-dev-env.mjs";

function loadEnv() {
  for (const file of [".env.local", ".env.dev.local"]) {
    try {
      const values = parseEnvFile(readFileSync(file, "utf8"));
      for (const [key, value] of Object.entries(values)) {
        if (!process.env[key]) process.env[key] = value;
      }
    } catch {
      // optional
    }
  }
}

loadEnv();

const args = process.argv.slice(2);
function arg(name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

const cnameTarget = arg("--cname-target");
const txtValue = arg("--txt-value");
const apiUser = process.env.NAMECHEAP_API_USER?.trim();
const apiKey = process.env.NAMECHEAP_API_KEY?.trim();
const clientIp = process.env.NAMECHEAP_CLIENT_IP?.trim();

if (!cnameTarget || !txtValue) {
  console.error("Usage: --cname-target <fqdn> --txt-value <verification-id>");
  process.exit(1);
}
if (!apiUser || !apiKey || !clientIp) {
  console.error("Missing NAMECHEAP_API_USER / NAMECHEAP_API_KEY / NAMECHEAP_CLIENT_IP");
  process.exit(1);
}

const base = "https://api.namecheap.com/xml.response";

async function namecheap(command, extra = {}) {
  const params = new URLSearchParams({
    ApiUser: apiUser,
    ApiKey: apiKey,
    UserName: apiUser,
    ClientIp: clientIp,
    Command: command,
    ...extra,
  });
  const res = await fetch(`${base}?${params}`);
  const text = await res.text();
  if (!text.includes('Status="OK"') && !text.includes("is already set")) {
    throw new Error(`Namecheap ${command} failed: ${text.slice(0, 400)}`);
  }
  return text;
}

// Fetch existing hosts, merge dev + asuid.dev, preserve others
const getXml = await namecheap("namecheap.domains.dns.getHosts", { SLD: "intellescope", TLD: "io" });
const hostBlocks = [...getXml.matchAll(/<host[^>]*HostId="(\d+)"[^>]*Name="([^"]*)"[^>]*Type="([^"]*)"[^>]*Address="([^"]*)"[^>]*TTL="(\d+)"/g)];
const hosts = hostBlocks.map((m) => ({
  hostId: m[1],
  name: m[2],
  type: m[3],
  address: m[4],
  ttl: m[5],
}));

const merged = hosts.filter((h) => h.name !== "dev" && h.name !== "asuid.dev");
let nextId = hosts.reduce((max, h) => Math.max(max, Number(h.hostId)), 0) + 1;

merged.push(
  { hostId: String(nextId++), name: "dev", type: "CNAME", address: cnameTarget, ttl: "300" },
  { hostId: String(nextId++), name: "asuid.dev", type: "TXT", address: txtValue, ttl: "300" }
);

const setParams = { SLD: "intellescope", TLD: "io" };
merged.forEach((h, i) => {
  const n = i + 1;
  setParams[`HostName${n}`] = h.name;
  setParams[`RecordType${n}`] = h.type;
  setParams[`Address${n}`] = h.address;
  setParams[`TTL${n}`] = h.ttl;
});

await namecheap("namecheap.domains.dns.setHosts", setParams);
console.log(`Namecheap DNS updated: dev CNAME → ${cnameTarget}`);
