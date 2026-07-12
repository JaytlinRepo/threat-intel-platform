import { toApiCampaignSummary } from "@/lib/api/catalog-dto";
import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { apiPaginatedJson, parseApiPagination } from "@/lib/api/pagination";
import { listCampaignsForApi } from "@/lib/persistence/repositories/campaigns";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const auth = await resolveApiAuth(request, "indicator.read");
  if (auth instanceof NextResponse) return auth;

  const pagination = parseApiPagination(request);
  const page = await listCampaignsForApi(auth.tenantId, pagination);

  return NextResponse.json(
    apiPaginatedJson(page.rows.map(toApiCampaignSummary), page, pagination)
  );
}
