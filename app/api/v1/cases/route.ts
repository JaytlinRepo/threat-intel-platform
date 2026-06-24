import { buildCaseCreate, type ApiCreateCaseBody } from "@/lib/api/case-from-body";
import { toApiCaseSummary } from "@/lib/api/case-dto";
import { apiBadRequest } from "@/lib/api/errors";
import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { commitApiMutation } from "@/lib/api/mutation-side-effects";
import { apiPaginatedJson, parseApiPagination } from "@/lib/api/pagination";
import { parseApiJsonBody } from "@/lib/api/parse-json-body";
import { apiUserFromAuth } from "@/lib/api/types";
import { createCase as createCaseRepo, listCasesForApi } from "@/lib/persistence/repositories/cases";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const auth = await resolveApiAuth(request, "case.read");
  if (auth instanceof NextResponse) return auth;

  const pagination = parseApiPagination(request);
  const page = await listCasesForApi(auth.tenantId, pagination);

  return NextResponse.json(
    apiPaginatedJson(
      page.rows.map((row) => toApiCaseSummary(row.case, row.updatedAt)),
      page,
      pagination
    )
  );
}

export async function POST(request: Request) {
  const auth = await resolveApiAuth(request, "case.create");
  if (auth instanceof NextResponse) return auth;

  const body = await parseApiJsonBody<ApiCreateCaseBody>(request);
  if (body instanceof Response) return body;

  const built = buildCaseCreate({ body, actor: apiUserFromAuth(auth) });
  if (!built.ok) return apiBadRequest(built.message);

  await createCaseRepo(
    { tenantId: auth.tenantId, actorId: auth.userId },
    {
      case: built.case,
      auditEntry: built.auditEntry,
      platformEvent: built.platformEvent,
    }
  );

  commitApiMutation({
    tenantId: auth.tenantId,
    auditEntry: built.auditEntry,
    platformEvents: built.platformEvent,
  });

  return NextResponse.json(
    { data: toApiCaseSummary(built.case, built.case.createdAt) },
    { status: 201 }
  );
}
