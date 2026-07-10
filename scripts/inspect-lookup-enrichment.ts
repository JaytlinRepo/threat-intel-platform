import { prisma } from "../lib/db/client";
import { vendorClaimsFromEnrichment } from "../lib/enrichment/apply";
import type { EnrichmentResult } from "../lib/enrichment/types";

async function main() {
  const session = await prisma.lookupSession.findFirst({
    where: { value: "193.176.31.155" },
    orderBy: { lastViewedAt: "desc" },
  });
  if (!session?.enrichmentJson) {
    console.log("no session");
    return;
  }
  const enrichment = session.enrichmentJson as EnrichmentResult;
  console.log("keys", Object.keys(enrichment));
  if (Array.isArray(enrichment.sources)) {
    for (const source of enrichment.sources) {
      console.log("---", source.kind, source.displayName);
      for (const claim of source.claims ?? []) {
        console.log({
          tags: claim.hints?.tags,
          summary: claim.claimSummary?.slice(0, 120),
        });
      }
    }
  } else {
    for (const claim of vendorClaimsFromEnrichment(enrichment)) {
      console.log(claim.externalId, claim.hints?.tags, claim.claimSummary?.slice(0, 80));
    }
  }
  // dump raw greynoise-ish blobs if present
  const raw = session.enrichmentJson as Record<string, unknown>;
  console.log(JSON.stringify(raw, null, 2).slice(0, 4000));
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
