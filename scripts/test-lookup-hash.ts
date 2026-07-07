/**
 * Smoke-test IDE lookup enrichment for file hashes (SHA-256 / MD5).
 * Usage: set -a && . ./.env.production.local && set +a && node --import tsx scripts/test-lookup-hash.ts [hash]
 */
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.production.local") });
config({ path: resolve(process.cwd(), ".env.local") });

import { parseLookupInput } from "../lib/ide/lookup-quota";
import { applicableEnrichmentKinds, enrichIndicator } from "../lib/enrichment/orchestrator";
import { buildLookupIntel } from "../lib/ide/intel";
import { buildLookupVerdict } from "../lib/ide/verdict";
import { bootstrapTenantId } from "../lib/persistence/config";
import { resolveServerCredentialsForKind } from "../lib/server/tenant-credentials";

const DEFAULT_HASH =
  "8cbd47119356081e70fc023d3ac78af560651e7932636adeca7bec96b09e0e95";

async function main() {
  const raw = process.argv[2]?.trim() || DEFAULT_HASH;
  const { type, value } = parseLookupInput(raw);
  const tenantId = bootstrapTenantId();

  console.log(`Hash lookup smoke test`);
  console.log(`  tenant: ${tenantId}`);
  console.log(`  parsed: ${type} → ${value}`);

  const kinds = applicableEnrichmentKinds(type);
  const credentialMap = new Map(
    await Promise.all(
      kinds.map(async (kind) => [kind, await resolveServerCredentialsForKind(tenantId, kind, [])] as const)
    )
  );

  const enrichment = await enrichIndicator({
    tenantId,
    indicatorType: type,
    indicatorValue: value,
    bypassCache: true,
    resolveCredentials: (kind) => credentialMap.get(kind) ?? {},
  });

  let successCount = 0;
  for (const source of enrichment.sources) {
    const flag =
      source.status === "success"
        ? "OK"
        : source.status === "skipped"
          ? "SKIP"
          : source.status === "empty"
            ? "EMPTY"
            : "ERR";
    if (source.status === "success") successCount += 1;
    console.log(
      `  [${flag}] ${source.kind}: ${source.claims.length} claims` +
        (source.message ? ` — ${source.message.slice(0, 80)}` : "")
    );
    if (source.claims[0]) {
      console.log(`       ${source.claims[0].claimSummary.slice(0, 100)}`);
    }
  }

  console.log(`  total claims: ${enrichment.claims.length} (${successCount} sources with data)`);

  const record = {
    id: "test",
    indicatorType: type,
    value: raw,
    normalizedValue: value,
    enrichment,
    brief: null,
    mitreTechniqueIds: [],
    inferredActivityClass: "unknown" as const,
    notes: null,
    createdAt: "",
    lastViewedAt: "",
  };
  const { traits, intelProfile } = buildLookupIntel(record);
  console.log(`  traits: ${traits.length}`);
  console.log(`  intel headline: ${intelProfile?.assessment.headline ?? "(none)"}`);
  console.log(`  external bullets: ${intelProfile?.external.bullets.length ?? 0}`);

  const verdictBundle = buildLookupVerdict(record);
  if (verdictBundle) {
    const v = verdictBundle.verdict;
    console.log(`  threat score: ${v.score} (${verdictBundle.chip.severity})`);
    console.log(`  completeness: ${(v.completeness * 100).toFixed(0)}% · low-confidence flag: ${v.flaggedLowConfidence}`);
    console.log(`  scoring factors: ${v.decomposition.length}`);
  }

  if (successCount === 0) {
    console.error("\nFAIL: no vendor returned claims for this hash");
    process.exit(1);
  }
  console.log("\nPASS: hash enrichment pipeline returned vendor data");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
