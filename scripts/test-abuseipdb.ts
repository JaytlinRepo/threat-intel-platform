/**
 * Smoke-test AbuseIPDB API: env credentials → enrichment on a test IP.
 * Usage: npm run test:abuseipdb
 *
 * Get a key: https://www.abuseipdb.com/account/api
 */
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.local") });

import { enrichIndicator } from "../lib/enrichment/orchestrator";
import {
  isServerConfiguredForKind,
  resolveServerCredentialsForKind,
} from "../lib/server/tenant-credentials";

const TENANT = "tenant_acme_prod";
const TEST_IP = "185.220.101.42";

async function main() {
  const key = process.env.ABUSEIPDB_API_KEY?.trim();
  if (!key) {
    console.error("FAIL: ABUSEIPDB_API_KEY missing in .env.local");
    console.error("  Create a key at https://www.abuseipdb.com/account/api");
    process.exit(1);
  }

  console.log(`ABUSEIPDB_API_KEY: set (${key.length} chars)`);

  const creds = await resolveServerCredentialsForKind(TENANT, "abuseipdb", []);
  if (!creds.apiKey) {
    console.error("FAIL: tenant-credentials did not resolve apiKey from env");
    process.exit(1);
  }
  console.log("1/3 Env → tenant credentials … OK");

  if (!(await isServerConfiguredForKind(TENANT, "abuseipdb"))) {
    console.error("FAIL: isServerConfiguredForKind(abuseipdb) returned false");
    process.exit(1);
  }
  console.log("2/3 Configured check … OK");

  console.log(`3/3 AbuseIPDB check enrichment (${TEST_IP}) …`);
  const enrich = await enrichIndicator({
    tenantId: TENANT,
    indicatorType: "ip",
    indicatorValue: TEST_IP,
    resolveCredentials: (kind) => (kind === "abuseipdb" ? creds : {}),
  });

  const aipdb = enrich.sources.find((s) => s.kind === "abuseipdb");
  if (!aipdb) {
    console.error("FAIL: abuseipdb source missing from enrichment result");
    process.exit(1);
  }
  if (aipdb.status === "error") {
    console.error("FAIL: AbuseIPDB error —", aipdb.message);
    process.exit(1);
  }
  if (aipdb.status === "skipped") {
    console.error("FAIL: AbuseIPDB skipped —", aipdb.message);
    process.exit(1);
  }
  if (aipdb.status === "empty") {
    console.warn("WARN: AbuseIPDB returned no record for", TEST_IP, "—", aipdb.message);
  } else {
    const reputation = aipdb.claims.find((c) => c.claimType === "reputation_assertion");
    const reportClaims = aipdb.claims.filter((c) => c.claimType === "human_analyst_assertion");
    const verbose = reputation?.hints?.abuseipdb;
    console.log(`  · ${reputation?.claimSummary ?? aipdb.claims[0]?.claimSummary ?? "claim received"}`);
    if (verbose) {
      console.log(
        `  · verbose: ${verbose.categorySummary.length} categories, ${verbose.reports.length} report rows (${reportClaims.length} claims)`
      );
    }
  }

  console.log("");
  console.log("PASS: AbuseIPDB integration ready");
}

main().catch((err) => {
  console.error("FAIL:", err instanceof Error ? err.message : err);
  process.exit(1);
});
