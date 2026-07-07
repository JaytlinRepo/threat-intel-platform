/**
 * End-to-end lookup brief smoke test for a single IOC.
 * Usage: node --import tsx scripts/test-lookup-ip-brief.ts 144.91.66.169
 */
import { config } from "dotenv";
import { resolve } from "node:path";

const envFile = process.env.DEPLOY_ENV === "production"
  ? ".env.production.local"
  : ".env.local";
config({ path: resolve(process.cwd(), envFile) });

import { enrichIndicator } from "../lib/enrichment/orchestrator";
import { resolveServerCredentialsForKind } from "../lib/server/tenant-credentials";
import { inferMitreTechniquesFromEnrichment } from "../lib/ide/mitre-infer";
import { buildLookupIntel } from "../lib/ide/intel";
import { buildIdeBriefToolContext } from "../lib/ide/brief-context";
import { generateIndicatorBriefResponse } from "../lib/indicator-brief-generate";
import { isAzureOpenAiConfigured } from "../lib/server/azure-openai";
import { bootstrapTenantId } from "../lib/persistence/config";
import { getIdeBriefCache } from "../lib/persistence/repositories/ide-brief-cache";
import type { LookupSessionRecord } from "../lib/ide/lookup-repository";
import type { IndicatorType } from "../lib/types";

const value = process.argv[2]?.trim() ?? "144.91.66.169";
const indicatorType: IndicatorType = "ip";

function elapsed(start: number): string {
  return `${((Date.now() - start) / 1000).toFixed(1)}s`;
}

async function main() {
  const tenantId = bootstrapTenantId();
  console.log("Target:", value);
  console.log("Env file:", envFile);
  console.log("Tenant:", tenantId);
  console.log("Azure configured:", isAzureOpenAiConfigured());

  const kinds = ["virustotal", "abuseipdb"] as const;
  const credsByKind = new Map(
    await Promise.all(
      kinds.map(async (kind) => [kind, await resolveServerCredentialsForKind(tenantId, kind, [])] as const)
    )
  );

  console.log("\n1/3 Vendor enrichment…");
  const enrichStart = Date.now();
  const enrichment = await enrichIndicator({
    tenantId,
    indicatorType,
    indicatorValue: value,
    resolveCredentials: (kind) => credsByKind.get(kind) ?? {},
  });
  console.log(`   done in ${elapsed(enrichStart)}`);
  for (const source of enrichment.sources) {
    console.log(`   ${source.kind}: ${source.status} (${source.claims.length} claims)`);
  }

  const { activityClass, techniqueIds } = inferMitreTechniquesFromEnrichment(enrichment);
  const record: LookupSessionRecord = {
    id: `test_${value.replace(/\./g, "_")}`,
    tenantId,
    userId: "test_user",
    indicatorType,
    value,
    normalizedValue: value,
    enrichment,
    brief: null,
    mitreTechniqueIds: techniqueIds,
    inferredActivityClass: activityClass,
    notes: null,
    createdAt: new Date().toISOString(),
    lastViewedAt: new Date().toISOString(),
  };

  const { intelProfile } = buildLookupIntel(record);
  if (!intelProfile) {
    console.error("FAIL: could not build intel profile");
    process.exit(1);
  }
  console.log("\n2/3 Intel profile");
  console.log("   headline:", intelProfile.assessment.headline);
  console.log("   bullets:", intelProfile.unifiedBullets.length);
  console.log("   activity:", activityClass);

  const cached = await getIdeBriefCache(indicatorType, value).catch(() => null);
  if (cached) {
    console.log("\n   IDE brief cache hit:", cached.source);
    console.log("   cached headline:", cached.brief.headline);
  } else {
    console.log("\n   IDE brief cache: miss");
  }

  console.log("\n3/3 Brief synthesis…");
  const toolContext = buildIdeBriefToolContext({
    sessionId: record.id,
    indicatorType,
    indicatorValue: value,
    activityClass,
    intelProfile,
  });

  const briefStart = Date.now();
  const result = await generateIndicatorBriefResponse(toolContext, []);
  console.log(`   done in ${elapsed(briefStart)}`);
  console.log("   source:", result.source);
  console.log("   stepsSource:", result.stepsSource);
  console.log("   configured:", result.configured);
  console.log("   headline:", result.brief.headline);
  console.log("   summary:", result.brief.summary.slice(0, 200));
  console.log("   bullets:", result.brief.bullets.length);

  if (!result.brief.headline?.trim()) {
    console.error("FAIL: empty brief headline");
    process.exit(1);
  }

  console.log("\nPASS: lookup brief pipeline works for", value);
}

main().catch((error) => {
  console.error("FAIL:", error instanceof Error ? error.message : error);
  process.exit(1);
});
