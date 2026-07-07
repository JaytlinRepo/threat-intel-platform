/**
 * Diagnose why hash enrichment vendors are skipped.
 * Usage: set -a && . ./.env.production.local && set +a && node --import tsx scripts/diagnose-hash-vendors.ts
 */
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.production.local") });
config({ path: resolve(process.cwd(), ".env.local") });

import { applicableEnrichmentKinds } from "../lib/enrichment/applicable-kinds";
import { getCatalogEntry } from "../lib/integration-catalog";
import { getAdapter } from "../lib/connectors/registry";
import { hasAdapterCredentials } from "../lib/enrichment/credentials";
import {
  isServerConfiguredForKind,
  resolveServerCredentialsForKind,
} from "../lib/server/tenant-credentials";
import { bootstrapTenantId } from "../lib/persistence/config";

async function main() {
  const tenantId = bootstrapTenantId();
  const type = "hash_sha256" as const;
  const kinds = applicableEnrichmentKinds(type);

  console.log(`Vendor credential diagnostic (tenant: ${tenantId}, type: ${type})\n`);

  for (const kind of kinds) {
    const entry = getCatalogEntry(kind);
    const adapter = getAdapter(kind);
    const creds = await resolveServerCredentialsForKind(tenantId, kind, []);
    const configured = await isServerConfiguredForKind(tenantId, kind, []);
    const hasCreds = hasAdapterCredentials(kind, creds);

    console.log(kind);
    for (const env of entry?.envVars ?? []) {
      const v = process.env[env]?.trim();
      console.log(`  env ${env}: ${v ? "set" : "MISSING"}`);
    }
    for (const field of adapter?.descriptor.authFields ?? []) {
      const v = creds[field.key];
      const ok = typeof v === "string" && v.trim().length > 0;
      console.log(`  auth ${field.key}: ${ok ? "resolved" : "MISSING"}${field.optional ? " (optional)" : ""}`);
    }
    console.log(`  hasAdapterCredentials: ${hasCreds}`);
    console.log(`  isServerConfiguredForKind: ${configured}`);
    if (!hasCreds) {
      console.log(`  → skipped at orchestrator (no credentials)`);
    } else if (!adapter) {
      console.log(`  → skipped (adapter not wired)`);
    }
    console.log("");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
