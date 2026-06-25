import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { parseApiPagination } from "@/lib/api/pagination";
import { listIndicatorsForApi } from "@/lib/persistence/repositories/indicators";
import { toIndicator } from "@/lib/persistence/mappers";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { indicatorsToStixBundle } from "@/lib/stix/bundle";
import { TAXII_COLLECTION_ID } from "@/lib/taxii/server";
import { NextResponse } from "next/server";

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

  const bundle = indicatorsToStixBundle({
    indicators,
    evidence: [],
    sources: {},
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
