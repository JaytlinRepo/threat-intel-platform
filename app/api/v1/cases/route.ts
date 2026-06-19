import { authenticateApiRequest, requireApiPermission } from "@/lib/api/authenticate";
import { toApiCaseSummary } from "@/lib/api/case-dto";
import { apiForbidden, apiServiceUnavailable, apiUnauthorized } from "@/lib/api/errors";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { listCasesForApi } from "@/lib/persistence/repositories/cases";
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
  if (!requireApiPermission(auth, "case.read")) return apiForbidden();

  const url = new URL(request.url);
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Number(url.searchParams.get("limit") ?? DEFAULT_LIMIT) || DEFAULT_LIMIT)
  );
  const cursor = url.searchParams.get("cursor") ?? undefined;

  const page = await listCasesForApi(auth.tenantId, { limit, cursor });

  return NextResponse.json({
    data: page.rows.map((row) => toApiCaseSummary(row.case, row.updatedAt)),
    pagination: {
      limit,
      cursor,
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    },
  });
}
