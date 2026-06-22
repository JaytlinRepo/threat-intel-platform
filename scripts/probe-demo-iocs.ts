/**
 * Probe candidate demo IOCs against live vendor APIs.
 * Usage: node --env-file=.env.local --import tsx scripts/probe-demo-iocs.ts
 */
import { enrichIndicator } from "../lib/enrichment/orchestrator";
import { resolveServerCredentialsForKind } from "../lib/server/tenant-credentials";
import type { IndicatorType, IntegrationKind } from "../lib/types";

const TENANT = "tenant_acme_prod";

const candidates: Array<{ type: IndicatorType; value: string; label: string }> = [
  { type: "ip", value: "185.220.101.42", label: "tor exit" },
  { type: "ip", value: "104.131.10.5", label: "digitalocean" },
  { type: "ip", value: "178.128.228.93", label: "fin7 current" },
  { type: "ip", value: "45.155.205.18", label: "volt current" },
  { type: "ip", value: "91.121.65.147", label: "abuse candidate" },
  { type: "domain", value: "login.microsoftonline.com", label: "ms login" },
  { type: "domain", value: "example.com", label: "example.com" },
  { type: "domain", value: "secure.eicar.org", label: "eicar domain" },
  {
    type: "hash_sha256",
    value: "84c82835a5d21bbcf75a61709d5ab7f0a8da5c0d84eaa966c8855368d624a1cc",
    label: "wannacry",
  },
  {
    type: "hash_sha256",
    value: "453e8b1adf2529aaccb0c591b1bf91a6ee3b37462993278aebecd86d27aedb4b",
    label: "icedid sample",
  },
  {
    type: "hash_sha256",
    value: "edb6991d68ba5c7ed43f198c3d2593c770f2634beeb8c83afe3138279e5e81f3",
    label: "eicar sha256",
  },
  { type: "ip", value: "64.62.197.1", label: "shodan-ish" },
  { type: "ip", value: "66.240.236.1", label: "scanner2" },
];

async function main() {
  for (const c of candidates) {
    const kinds =
      c.type === "ip"
        ? (["virustotal", "greynoise", "abuseipdb"] as const)
        : c.type === "domain" || c.type === "url"
          ? (["virustotal"] as const)
          : (["virustotal"] as const);

    const credsByKind = new Map<IntegrationKind, Record<string, string>>(
      await Promise.all(
        kinds.map(async (kind) => [kind, await resolveServerCredentialsForKind(TENANT, kind, [])] as const)
      )
    );

    const result = await enrichIndicator({
      tenantId: TENANT,
      indicatorType: c.type,
      indicatorValue: c.value,
      resolveCredentials: (kind) => credsByKind.get(kind) ?? {},
    });

    const parts = result.sources.map((s) => {
      const n = s.claims.length;
      return `${s.kind}:${s.status}${n ? `(${n})` : ""}`;
    });
    console.log(`${c.label.padEnd(16)} ${c.value.slice(0, 48).padEnd(50)} → ${parts.join(" ")}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
