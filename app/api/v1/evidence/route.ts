import { toApiEvidenceClaim } from "@/lib/api/indicator-dto";
import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { apiPaginatedJson, parseApiPagination } from "@/lib/api/pagination";
import { listEvidenceForApi } from "@/lib/persistence/repositories/evidence";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const auth = await resolveApiAuth(request, "indicator.read");
  if (auth instanceof NextResponse) return auth;

  const pagination = parseApiPagination(request);
  const indicatorId = new URL(request.url).searchParams.get("indicatorId") ?? undefined;
  const page = await listEvidenceForApi(auth.tenantId, { ...pagination, indicatorId });

  return NextResponse.json(
    apiPaginatedJson(page.rows.map(toApiEvidenceClaim), page, pagination)
  );
}
