import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.local") });

import { PrismaClient } from "@prisma/client";
import { enrichIndicator } from "../lib/enrichment/orchestrator";
import { lookupEnrichmentNeedsRecovery } from "../lib/ide/lookup-enrichment";
import { isServerConfiguredForKind, resolveServerCredentialsForKind } from "../lib/server/tenant-credentials";
import { hasAdapterCredentials } from "../lib/enrichment/credentials";

const ip = process.argv[2] ?? "61.110.31.24";

async function main() {
  const prisma = new PrismaClient();
  const row = await prisma.lookupSession.findFirst({
    where: { normalizedValue: ip },
    orderBy: { lastViewedAt: "desc" },
  });
  if (!row) {
    console.log("no session for", ip);
    return;
  }
  const enrichment = row.enrichmentJson as { sources?: Array<{ kind: string; status: string; message?: string }> } | null;
  console.log("session", row.id);
  console.log("tenant", row.tenantId);
  console.log("lastViewedAt", row.lastViewedAt.toISOString());
  console.log("env VT", Boolean(process.env.VIRUSTOTAL_API_KEY?.trim()));
  console.log("env Abuse", Boolean(process.env.ABUSEIPDB_API_KEY?.trim()));
  for (const source of enrichment?.sources ?? []) {
    console.log(`  stored ${source.kind}: ${source.status}`);
  }
  console.log(
    "needsRecovery",
    await lookupEnrichmentNeedsRecovery(enrichment as never, "ip", row.tenantId)
  );
  for (const kind of ["virustotal", "abuseipdb", "greynoise"] as const) {
    const creds = await resolveServerCredentialsForKind(row.tenantId, kind, []);
    console.log(
      `${kind} configured=${await isServerConfiguredForKind(row.tenantId, kind)} hasAdapter=${hasAdapterCredentials(kind, creds)} keys=${Object.keys(creds).join(",") || "(none)"}`
    );
  }

  console.log("\nLive re-enrich for tenant", row.tenantId);
  const kinds = ["virustotal", "abuseipdb", "greynoise", "alienvault_otx", "abuse_ch"] as const;
  const credMap = new Map(
    await Promise.all(
      kinds.map(async (kind) => [kind, await resolveServerCredentialsForKind(row.tenantId, kind, [])] as const)
    )
  );
  const live = await enrichIndicator({
    tenantId: row.tenantId,
    indicatorType: "ip",
    indicatorValue: ip,
    bypassCache: true,
    toolPlanMode: "standard",
    resolveCredentials: (kind) => credMap.get(kind) ?? {},
  });
  for (const source of live.sources) {
    console.log(`  live ${source.kind}: ${source.status} claims=${source.claims.length}`);
  }
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
