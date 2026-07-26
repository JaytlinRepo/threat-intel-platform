import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { parseApiPagination } from "@/lib/api/pagination";
import { listIndicatorsForApi } from "@/lib/persistence/repositories/indicators";
import { listSourcesForApi } from "@/lib/persistence/repositories/sources";
import { toEvidence, toIndicator } from "@/lib/persistence/mappers";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { indicatorsToStixBundle } from "@/lib/stix/bundle";
import { TAXII_COLLECTION_ID } from "@/lib/taxii/server";
import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import { NextResponse } from "next/server";
import type { Evidence, Source } from "@/lib/types";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  if (params.id !== TAXII_COLLECTION_ID) {
    return NextResponse.json({ error: "Collection not found" }, { status: 404 });
  }

  const auth = await resolveApiAuth(request, "indicator.read");
  if (auth instanceof NextResponse) return auth;

  if (!isPersistenceEnabled()) {
    return NextResponse.json(
      { error: "TAXII read requires persistence mode." },
      { status: 503 }
    );
  }

  const pagination = parseApiPagination(request);
  const page = await listIndicatorsForApi(auth.tenantId, pagination);
  const indicators = page.rows.map((row) => toIndicator(row.indicator));
  const indicatorIds = indicators.map((i) => i.id);

  const { evidence, sources } = await withTenantContext(auth.tenantId, async () => {
    const evidenceRows =
      indicatorIds.length === 0
        ? []
        : await getDb().evidence.findMany({
            where: { tenantId: auth.tenantId, subjectId: { in: indicatorIds } },
          });
    const sourcePage = await listSourcesForApi(auth.tenantId, { limit: 200 });
    const sourceById: Record<string, Source> = Object.fromEntries(
      sourcePage.rows.map((s) => [s.id, s])
    );
    return {
      evidence: evidenceRows.map(toEvidence) as Evidence[],
      sources: sourceById,
    };
  });

  const bundle = indicatorsToStixBundle({
    indicators,
    evidence,
    sources,
  });

  return NextResponse.json(
    {
      more: page.hasMore,
      objects: bundle.objects,
    },
    {
      headers: {
        "content-type": "application/taxii+json;version=2.1",
      },
    }
  );
}
