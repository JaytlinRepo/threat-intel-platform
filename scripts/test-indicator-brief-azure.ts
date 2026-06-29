/**
 * Smoke-test server-side indicator brief generation (Azure OpenAI).
 * Usage: npm run test:indicator-brief
 */
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.local") });

import { buildIndicatorBriefToolContext } from "../lib/indicator-brief-context";
import { buildIndicatorIntelProfile } from "../lib/indicator-intel-profile";
import { buildIndicatorOpenContext } from "../lib/indicator-open-context";
import {
  deterministicBriefFromToolContext,
  generateIndicatorBriefResponse,
} from "../lib/indicator-brief-generate";
import { orchestrateIndicatorBriefGeneration } from "../lib/indicator-brief-orchestrator";
import { generateIndicatorBriefWithAzure } from "../lib/indicator-brief-llm";
import { correlateIndicatorToAssets } from "../lib/org-context";
import { computeIndicatorRecommendation } from "../lib/indicator-recommendation";
import { computeSourceAgreement } from "../lib/source-agreement";
import { computeVerdict } from "../lib/scoring";
import { seedEvidence, seedIndicators, seedSources, seedThreatGroups } from "../lib/seed";
import { isPersistenceEnabled } from "../lib/persistence/config";
import { isAzureOpenAiConfigured } from "../lib/server/azure-openai";
import { withTenantContext } from "../lib/db/tenant-context";
import { bootstrapTenantId } from "../lib/persistence/config";
import { getPersistedIndicatorBrief } from "../lib/persistence/repositories/indicator-brief-cache";

function buildDemoToolContext() {
  const indicator = seedIndicators.find((i) => i.value === "185.220.101.42");
  if (!indicator) throw new Error("Demo indicator 185.220.101.42 not found in seed");

  const evidence = seedEvidence.filter((e) => e.subjectId === indicator.id);
  const sources = Object.fromEntries(seedSources.map((s) => [s.id, s]));
  const threatGroups = seedThreatGroups;
  const sourceAgreement = computeSourceAgreement(indicator.id, evidence, sources);
  const verdict = computeVerdict(indicator, evidence, sources);
  const openContext = buildIndicatorOpenContext({
    indicator,
    verdict,
    evidence,
    sources,
    threatGroups,
    campaigns: [],
    cases: [],
    memberClusters: [],
    discoveredAssociations: [],
    intelligenceRequirements: [],
    related: null,
    sourceAgreement,
  });
  const intelProfile = buildIndicatorIntelProfile({
    openContext,
    indicatorType: indicator.type,
    indicatorValue: indicator.value,
    enrichment: null,
  });
  const orgContext = correlateIndicatorToAssets(indicator, []);
  const recommendation = computeIndicatorRecommendation(
    indicator,
    verdict,
    evidence,
    sources,
    orgContext
  );

  return buildIndicatorBriefToolContext({
    indicator,
    intelProfile,
    recommendation,
    orgContext,
    sourceAgreement,
    evidence,
    sources,
    threatGroups,
    workflow: {
      openCaseCount: 1,
      matchedIrCount: 0,
      memberClusterCount: 0,
      discoveredAssociationCount: 0,
      relatedIndicatorCount: 0,
    },
  });
}

async function main() {
  console.log("Azure configured:", isAzureOpenAiConfigured());
  console.log("Persistence enabled:", isPersistenceEnabled());

  if (!isAzureOpenAiConfigured()) {
    console.error("FAIL: Azure OpenAI env vars missing in .env.local");
    process.exit(1);
  }

  const toolContext = buildDemoToolContext();
  const deterministicSteps: never[] = [];
  const fallback = deterministicBriefFromToolContext(toolContext);

  console.log("\n1/4 Direct Azure brief LLM…");
  const azureBrief = await generateIndicatorBriefWithAzure(toolContext);
  if (!azureBrief) {
    console.error("FAIL: generateIndicatorBriefWithAzure returned null");
    process.exit(1);
  }
  console.log("   headline:", azureBrief.headline);
  console.log("   bullets:", azureBrief.bullets.length);

  console.log("\n2/4 Orchestrator…");
  const orchestrated = await orchestrateIndicatorBriefGeneration({
    toolContext,
    deterministicBrief: fallback,
    deterministicSteps,
  });
  if (!orchestrated.briefFromAzure) {
    console.error("FAIL: orchestrator did not produce an Azure brief");
    process.exit(1);
  }
  console.log("   briefFromAzure:", orchestrated.briefFromAzure);
  console.log("   headline:", orchestrated.brief?.headline);

  console.log("\n3/4 generateIndicatorBriefResponse…");
  const response = await generateIndicatorBriefResponse(toolContext, deterministicSteps);
  if (response.source !== "azure") {
    console.error("FAIL: expected source=azure, got", response.source);
    process.exit(1);
  }
  console.log("   source:", response.source);
  console.log("   configured:", response.configured);
  console.log("   headline:", response.brief.headline);

  if (isPersistenceEnabled()) {
    console.log("\n4/4 Persistence cache read (optional)…");
    const tenantId = bootstrapTenantId();
    try {
      const cached = await withTenantContext(tenantId, () =>
        getPersistedIndicatorBrief(tenantId, toolContext.indicator.id)
      );
      console.log("   cache hit:", cached ? "yes" : "no");
      if (cached) {
        console.log("   cached source fields in payload — check source/stepsSource in stored JSON");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("IndicatorBriefCache") && message.includes("does not exist")) {
        console.warn("   WARN: IndicatorBriefCache table missing — run `npm run db:migrate`");
        console.warn("   App generation should still work (cache ops are non-fatal).");
      } else {
        console.error("FAIL: unexpected persistence error:", message);
        process.exit(1);
      }
    }
  } else {
    console.log("\n4/4 Persistence cache skipped (not enabled)");
  }

  console.log("\nPASS: server-side indicator brief generation works");
}

main().catch((error) => {
  console.error("FAIL:", error instanceof Error ? error.message : error);
  process.exit(1);
});
