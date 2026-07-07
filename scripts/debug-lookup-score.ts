import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.local") });

import { PrismaClient } from "@prisma/client";
import { buildLookupVerdict } from "../lib/ide/verdict";
import { mergeEnrichmentForScoring } from "../lib/indicator-verdict";
import { vendorClaimsFromEnrichment } from "../lib/enrichment/apply";
import { canonicalizeIndicator } from "../lib/indicator-normalize";
import type { LookupSessionRecord } from "../lib/ide/lookup-repository";
import type { EnrichmentResult } from "../lib/enrichment/types";
import type { IndicatorType } from "../lib/types";

const query = process.argv[2] ?? "solcool";

async function main() {
  const prisma = new PrismaClient();
  const rows = await prisma.lookupSession.findMany({
    where: { normalizedValue: { contains: query } },
    orderBy: { lastViewedAt: "desc" },
    take: 5,
  });

  console.log("sessions found", rows.length, "for", query);
  for (const row of rows) {
    const enrichment = row.enrichmentJson as EnrichmentResult | null;
    console.log("---", row.id, row.normalizedValue);
    console.log(
      "claims top-level",
      enrichment?.claims?.length ?? 0,
      "sources",
      enrichment?.sources?.map((source) => ({
        kind: source.kind,
        status: source.status,
        claims: source.claims.length,
      }))
    );

    if (enrichment) {
      const vendorClaims = vendorClaimsFromEnrichment(enrichment);
      console.log(
        "vendorClaims",
        vendorClaims.length,
        vendorClaims.map((claim) => ({
          type: claim.claimType,
          signal: claim.signal,
          confidence: claim.sourceConfidence,
          summary: claim.claimSummary?.slice(0, 100),
          ext: claim.externalId?.slice(0, 50),
        }))
      );
    }

    const record: LookupSessionRecord = {
      id: row.id,
      indicatorType: row.indicatorType as IndicatorType,
      value: row.value,
      normalizedValue: row.normalizedValue,
      enrichment,
      brief: null,
      mitreTechniqueIds: row.mitreTechniqueIds,
      inferredActivityClass: row.inferredActivityClass as LookupSessionRecord["inferredActivityClass"],
      notes: row.notes,
      createdAt: row.createdAt.toISOString(),
      lastViewedAt: row.lastViewedAt.toISOString(),
    };

    const bundle = buildLookupVerdict(record);
    console.log("score", bundle?.verdict.score, "decomp", bundle?.verdict.decomposition.length);
    if (bundle?.verdict.decomposition.length) {
      console.log("decomposition", bundle.verdict.decomposition);
    }

    if (enrichment) {
      const indicator = canonicalizeIndicator({
        id: row.id,
        type: row.indicatorType as IndicatorType,
        value: row.normalizedValue,
        state: "provisional",
        createdAt: row.createdAt.toISOString(),
        submittedBy: "ide",
        sensitivity: "TLP:CLEAR",
        activityClass: "unknown",
        tags: [],
        threatGroupIds: [],
        campaignIds: [],
        internalObservation: false,
        isMassScanner: false,
      });
      const merged = mergeEnrichmentForScoring(indicator, [], enrichment);
      console.log(
        "merged evidence",
        merged.evidence.length,
        merged.evidence.map((evidence) => ({
          signal: evidence.signal,
          claim: evidence.claimValue?.slice(0, 100),
          sourceId: evidence.sourceId,
        }))
      );
    }
  }

  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
