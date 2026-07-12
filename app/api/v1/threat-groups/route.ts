import { toApiThreatGroupSummary } from "@/lib/api/catalog-dto";
import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { apiPaginatedJson, parseApiPagination } from "@/lib/api/pagination";
import { listThreatGroupsForApi } from "@/lib/persistence/repositories/threat-groups";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const auth = await resolveApiAuth(request, "indicator.read");
  if (auth instanceof NextResponse) return auth;

  const pagination = parseApiPagination(request);
  const page = await listThreatGroupsForApi(auth.tenantId, pagination);

  return NextResponse.json(
    apiPaginatedJson(page.rows.map(toApiThreatGroupSummary), page, pagination)
  );
}
