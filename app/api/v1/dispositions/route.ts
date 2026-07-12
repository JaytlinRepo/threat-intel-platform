import { toApiDispositionSummary } from "@/lib/api/catalog-dto";
import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { apiPaginatedJson, parseApiPagination } from "@/lib/api/pagination";
import { listDispositionsForApi } from "@/lib/persistence/repositories/dispositions";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const auth = await resolveApiAuth(request, "disposition.read");
  if (auth instanceof NextResponse) return auth;

  const pagination = parseApiPagination(request);
  const indicatorId = new URL(request.url).searchParams.get("indicatorId") ?? undefined;
  const page = await listDispositionsForApi(auth.tenantId, { ...pagination, indicatorId });

  return NextResponse.json(
    apiPaginatedJson(page.rows.map(toApiDispositionSummary), page, pagination)
  );
}
