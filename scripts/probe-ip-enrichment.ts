import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.local") });
config({ path: resolve(process.cwd(), ".env.integrations.local") });

import { enrichIndicator, applicableEnrichmentKinds } from "../lib/enrichment/orchestrator";
import { hasAdapterCredentials } from "../lib/enrichment/credentials";
import { filterEnrichmentSourcesForResourceList } from "../lib/enrichment/vendor-display";
import { bootstrapTenantId } from "../lib/persistence/config";
import { resolveServerCredentialsForKind } from "../lib/server/tenant-credentials";

const ip = process.argv[2] ?? "61.110.31.24";

async function main() {
  const tenantId = bootstrapTenantId();
  const kinds = applicableEnrichmentKinds("ip");
  const creds = new Map(
    await Promise.all(
      kinds.map(async (kind) => [kind, await resolveServerCredentialsForKind(tenantId, kind, [])] as const)
    )
  );

  console.log(`IP: ${ip}  tenant: ${tenantId}\n`);
  for (const kind of kinds) {
    const config = creds.get(kind) ?? {};
    console.log(`  ${kind}: ${hasAdapterCredentials(kind, config) ? "configured" : "no key"}`);
  }

  const enrichment = await enrichIndicator({
    tenantId,
    indicatorType: "ip",
    indicatorValue: ip,
    bypassCache: true,
    toolPlanMode: "standard",
    resolveCredentials: (kind) => creds.get(kind) ?? {},
  });

  console.log(`\nclaims: ${enrichment.claims.length}  duration: ${enrichment.durationMs}ms`);
  console.log(`tool plan: ${enrichment.toolPlan?.selectedKinds.join(", ")}\n`);

  for (const source of enrichment.sources) {
    console.log(`── ${source.kind} [${source.status}] claims=${source.claims.length}`);
    if (source.message) console.log(`   message: ${source.message}`);
    for (const claim of source.claims.slice(0, 3)) {
      console.log(`   · ${claim.claimType} ${claim.signal}: ${claim.claimSummary.slice(0, 90)}`);
    }
  }

  const visible = filterEnrichmentSourcesForResourceList(enrichment.sources, { hideUnavailable: true });
  console.log(`\nvisible in UI (hideUnavailable): ${visible.map((s) => s.kind).join(", ") || "(none)"}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
