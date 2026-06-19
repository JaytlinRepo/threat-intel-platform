/**
 * Smoke-test VirusTotal: env credentials → connector sync → indicator enrichment.
 * Usage: npm run test:virustotal
 */
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.local") });

import { runAdapterPull } from "../lib/connectors/runner";
import { virustotalAdapter } from "../lib/connectors/virustotal";
import { enrichIndicator } from "../lib/enrichment/orchestrator";
import { INTEGRATION_BOOTSTRAP_IOCS, syncInventoryForPull } from "../lib/integration-bootstrap-iocs";
import { REF } from "../lib/reference-iocs";
import {
  isServerConfiguredForKind,
  resolveServerCredentialsForKind,
} from "../lib/server/tenant-credentials";

const TENANT = "tenant_acme_prod";
const TEST_IP = "8.8.8.8";

async function main() {
  const key = process.env.VIRUSTOTAL_API_KEY?.trim();
  if (!key) {
    console.error("FAIL: VIRUSTOTAL_API_KEY missing in .env.local");
    process.exit(1);
  }

  console.log(`VIRUSTOTAL_API_KEY: set (${key.length} chars)`);

  const creds = await resolveServerCredentialsForKind(TENANT, "virustotal", []);
  if (!creds.apiKey) {
    console.error("FAIL: tenant-credentials did not resolve apiKey from env");
    process.exit(1);
  }
  console.log("1/4 Env → tenant credentials … OK");

  if (!(await isServerConfiguredForKind(TENANT, "virustotal"))) {
    console.error("FAIL: isServerConfiguredForKind(virustotal) returned false");
    process.exit(1);
  }
  console.log("2/4 Configured check … OK");

  console.log("3/4 Connector sync (inventory-only, like Run sync) …");
  const inventory = syncInventoryForPull([], "virustotal");
  console.log(`  targets: ${inventory.map((i) => i.value).join(", ")}`);

  const sync = await runAdapterPull({
    integrationId: "int_test_vt",
    tenantId: TENANT,
    kind: "virustotal",
    config: creds,
    inventoryIndicators: inventory,
  });

  if (sync.outcome === "failure") {
    console.error("FAIL: sync", sync.errorMessage);
    process.exit(1);
  }
  if (sync.claims.length === 0) {
    console.error("FAIL: sync returned zero claims");
    process.exit(1);
  }
  for (const claim of sync.claims) {
    console.log(
      `  · ${claim.indicatorValue} → ${claim.claimSummary.slice(0, 60)}…`
    );
  }

  console.log(`4/4 Indicator enrichment (${TEST_IP}) …`);
  const enrich = await enrichIndicator({
    tenantId: TENANT,
    indicatorType: "ip",
    indicatorValue: TEST_IP,
    resolveCredentials: (kind) => (kind === "virustotal" ? creds : {}),
  });

  const vt = enrich.sources.find((s) => s.kind === "virustotal");
  if (!vt || vt.status !== "success") {
    console.error(
      "FAIL: enrichIndicator virustotal status =",
      vt?.status ?? "missing",
      vt?.message ?? ""
    );
    process.exit(1);
  }
  console.log(`  · ${vt.claims[0]?.claimSummary ?? "claim received"}`);

  console.log("");
  console.log("PASS: VirusTotal integration + enrichment ready");
  console.log("");
  console.log("Try in the UI:");
  console.log("  • Profile → Integrations → Setup wizard (or VT connector → Run sync)");
  console.log("  • Profile → Submit indicator → validate (live VT enrichment on your IOC)");
  console.log(`  • Workbench → any IP → Refresh from sources (e.g. ${TEST_IP})`);
  console.log(`  • Bootstrap sync IOCs when inventory empty: ${INTEGRATION_BOOTSTRAP_IOCS.map((i) => i.value).join(", ")}`);
}

main().catch((err) => {
  console.error("FAIL:", err instanceof Error ? err.message : err);
  process.exit(1);
});
