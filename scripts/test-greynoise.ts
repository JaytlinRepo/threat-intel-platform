/**
 * Smoke-test GreyNoise Community API: env credentials → enrichment on a RIOT IP.
 * Usage: npm run test:greynoise
 *
 * Get a free key: https://viz.greynoise.io/account (Community tier ~50 lookups/week).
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
/** Cloudflare DNS — often RIOT benign when authenticated; unauthenticated may be empty. */
const TEST_IP = "185.220.101.42";

async function main() {
  const key = process.env.GREYNOISE_API_KEY?.trim();
  if (!key) {
    console.error("FAIL: GREYNOISE_API_KEY missing in .env.local");
    console.error("  Sign up free at https://viz.greynoise.io/account and paste your API key.");
    process.exit(1);
  }

  console.log(`GREYNOISE_API_KEY: set (${key.length} chars)`);

  const creds = await resolveServerCredentialsForKind(TENANT, "greynoise", []);
  if (!creds.apiKey) {
    console.error("FAIL: tenant-credentials did not resolve apiKey from env");
    process.exit(1);
  }
  console.log("1/3 Env → tenant credentials … OK");

  if (!(await isServerConfiguredForKind(TENANT, "greynoise"))) {
    console.error("FAIL: isServerConfiguredForKind(greynoise) returned false");
    process.exit(1);
  }
  console.log("2/3 Configured check … OK");

  console.log(`3/3 Community API enrichment (${TEST_IP}) …`);
  const enrich = await enrichIndicator({
    tenantId: TENANT,
    indicatorType: "ip",
    indicatorValue: TEST_IP,
    resolveCredentials: (kind) => (kind === "greynoise" ? creds : {}),
  });

  const gn = enrich.sources.find((s) => s.kind === "greynoise");
  if (!gn) {
    console.error("FAIL: greynoise source missing from enrichment result");
    process.exit(1);
  }
  if (gn.status === "error") {
    console.error("FAIL: GreyNoise error —", gn.message);
    process.exit(1);
  }
  if (gn.status === "skipped") {
    console.error("FAIL: GreyNoise skipped —", gn.message);
    process.exit(1);
  }
  if (gn.status === "empty") {
    console.warn("WARN: GreyNoise returned no record for", TEST_IP, "—", gn.message);
    console.log("  (IP may not be in noise or RIOT datasets; try another IP.)");
  } else {
    console.log(`  · ${gn.claims[0]?.claimSummary ?? "claim received"}`);
    if (gn.claims[0]?.hints?.tags?.length) {
      console.log(`  · tags: ${gn.claims[0].hints.tags.join(", ")}`);
    }
  }

  console.log("");
  console.log("PASS: GreyNoise Community API integration ready");
  console.log("");
  console.log("Try in the UI:");
  console.log("  • Workbench → any IP → Sources → Refresh from sources");
  console.log("  • Profile → Submit indicator (IP) → validate");
  console.log(`  • Community endpoint: GET api.greynoise.io/v3/community/{ip}`);
  console.log("  • Free tier: ~50 lookups/week (shared with Visualizer)");
}

main().catch((err) => {
  console.error("FAIL:", err instanceof Error ? err.message : err);
  process.exit(1);
});
