/**
 * Refresh a lookup session's enrichment from live vendors (ops / dev recovery).
 * Usage: set -a && source .env.local && set +a && node --import tsx scripts/refresh-lookup-enrichment.ts 61.110.31.24
 */
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.local") });

import { PrismaClient } from "@prisma/client";
import { enrichIndicator } from "../lib/enrichment/orchestrator";
import { applicableEnrichmentKinds } from "../lib/enrichment/orchestrator";
import { inferMitreTechniquesFromEnrichment } from "../lib/ide/mitre-infer";
import { resolveServerCredentialsForKind } from "../lib/server/tenant-credentials";

const ip = process.argv[2];
if (!ip) {
  console.error("Usage: refresh-lookup-enrichment.ts <ip>");
  process.exit(1);
}

async function main() {
  const prisma = new PrismaClient();
  const row = await prisma.lookupSession.findFirst({
    where: { normalizedValue: ip },
    orderBy: { lastViewedAt: "desc" },
  });
  if (!row) {
    console.error("No lookup session for", ip);
    process.exit(1);
  }

  const kinds = applicableEnrichmentKinds("ip");
  const credMap = new Map(
    await Promise.all(
      kinds.map(async (kind) => [kind, await resolveServerCredentialsForKind(row.tenantId, kind, [])] as const)
    )
  );

  const enrichment = await enrichIndicator({
    tenantId: row.tenantId,
    indicatorType: "ip",
    indicatorValue: ip,
    bypassCache: true,
    toolPlanMode: "standard",
    resolveCredentials: (kind) => credMap.get(kind) ?? {},
  });

  const { activityClass, techniqueIds } = inferMitreTechniquesFromEnrichment(enrichment);

  await prisma.lookupSession.update({
    where: { id: row.id },
    data: {
      enrichmentJson: enrichment as object,
      briefJson: null,
      mitreTechniqueIds: techniqueIds,
      inferredActivityClass: activityClass,
      lastViewedAt: new Date(),
    },
  });

  console.log("Refreshed session", row.id);
  for (const source of enrichment.sources) {
    console.log(`  ${source.kind}: ${source.status} (${source.claims.length} claims)`);
  }
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
