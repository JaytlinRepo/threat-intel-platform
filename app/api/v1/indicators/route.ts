import { authenticateApiRequest, requireApiPermission } from "@/lib/api/authenticate";
import { apiForbidden, apiServiceUnavailable, apiUnauthorized } from "@/lib/api/errors";
import { toApiIndicatorSummary } from "@/lib/api/indicator-dto";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { listIndicatorsForApi } from "@/lib/persistence/repositories/indicators";
import { toIndicator } from "@/lib/persistence/mappers";
import { NextResponse } from "next/server";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

export async function GET(request: Request) {
  if (!isPersistenceEnabled()) {
    return apiServiceUnavailable(
      "REST API requires DATABASE_URL on the server. Configure persistence to enable programmatic access."
    );
  }

  const auth = await authenticateApiRequest(request);
  if (!auth) return apiUnauthorized();
  if (!requireApiPermission(auth, "indicator.read")) return apiForbidden();

  const url = new URL(request.url);
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Number(url.searchParams.get("limit") ?? DEFAULT_LIMIT) || DEFAULT_LIMIT)
  );
  const cursor = url.searchParams.get("cursor") ?? undefined;

  const page = await listIndicatorsForApi(auth.tenantId, { limit, cursor });

  return NextResponse.json({
    data: page.rows.map((row) =>
      toApiIndicatorSummary(toIndicator(row.indicator), row.evidenceCount, row.updatedAt)
    ),
    pagination: {
      limit,
      cursor,
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    },
  });
}
