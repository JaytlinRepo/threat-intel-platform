import { authenticateApiRequest, requireApiPermission } from "@/lib/api/authenticate";
import { toApiCaseSummary } from "@/lib/api/case-dto";
import {
  apiForbidden,
  apiNotFound,
  apiServiceUnavailable,
  apiUnauthorized,
} from "@/lib/api/errors";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { getCaseForApi } from "@/lib/persistence/repositories/cases";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  if (!isPersistenceEnabled()) {
    return apiServiceUnavailable(
      "REST API requires DATABASE_URL on the server. Configure persistence to enable programmatic access."
    );
  }

  const auth = await authenticateApiRequest(request);
  if (!auth) return apiUnauthorized();
  if (!requireApiPermission(auth, "case.read")) return apiForbidden();

  const row = await getCaseForApi(auth.tenantId, params.id);
  if (!row) return apiNotFound("Case not found");

  return NextResponse.json({
    data: toApiCaseSummary(row.case, row.updatedAt),
  });
}
