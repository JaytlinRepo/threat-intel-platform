import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.production.local") });

import { prisma } from "../lib/db/client";

async function main() {
  const indicatorRows = await prisma.indicatorBriefCache.findMany({
    take: 100,
    select: { indicatorId: true, payload: true },
  });
  const indicatorBySource = { azure: 0, deterministic: 0, other: 0 };
  for (const row of indicatorRows) {
    const payload = row.payload as { source?: string };
    if (payload.source === "azure") indicatorBySource.azure++;
    else if (payload.source === "deterministic") indicatorBySource.deterministic++;
    else indicatorBySource.other++;
  }

  const ideRows = await prisma.ideBriefCache.findMany({
    take: 100,
    select: { indicatorValue: true, payload: true },
  });
  const ideBySource = { azure: 0, deterministic: 0, other: 0 };
  for (const row of ideRows) {
    const payload = row.payload as { source?: string };
    if (payload.source === "azure") ideBySource.azure++;
    else if (payload.source === "deterministic") ideBySource.deterministic++;
    else ideBySource.other++;
  }

  const lookupRows = await prisma.lookupSession.findMany({
    where: { briefJson: { not: null } },
    take: 100,
    select: { id: true, briefJson: true },
  });
  const lookupBySource = { azure: 0, deterministic: 0, other: 0 };
  for (const row of lookupRows) {
    const payload = row.briefJson as { source?: string } | null;
    if (payload?.source === "azure") lookupBySource.azure++;
    else if (payload?.source === "deterministic") lookupBySource.deterministic++;
    else lookupBySource.other++;
  }

  console.log(JSON.stringify({ indicatorBriefCache: indicatorBySource, ideBriefCache: ideBySource, lookupSessions: lookupBySource }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
