import { buildCaseDelete, buildCasePatch, type ApiPatchCaseBody } from "@/lib/api/case-from-body";
import { toApiCaseSummary } from "@/lib/api/case-dto";
import { apiBadRequest, apiNotFound } from "@/lib/api/errors";
import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { commitApiMutation } from "@/lib/api/mutation-side-effects";
import { parseApiJsonBody } from "@/lib/api/parse-json-body";
import { apiUserFromAuth } from "@/lib/api/types";
import {
  getCaseForApi,
  updateCase as updateCaseRepo,
} from "@/lib/persistence/repositories/cases";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const auth = await resolveApiAuth(request, "case.read");
  if (auth instanceof NextResponse) return auth;

  const row = await getCaseForApi(auth.tenantId, params.id);
  if (!row) return apiNotFound("Case not found");

  return NextResponse.json({
    data: toApiCaseSummary(row.case, row.updatedAt),
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const auth = await resolveApiAuth(request, "case.assign");
  if (auth instanceof NextResponse) return auth;

  const existing = await getCaseForApi(auth.tenantId, params.id);
  if (!existing) return apiNotFound("Case not found");

  const body = await parseApiJsonBody<ApiPatchCaseBody>(request);
  if (body instanceof Response) return body;

  const built = buildCasePatch({
    existing: existing.case,
    body,
    actor: apiUserFromAuth(auth),
  });
  if (!built.ok) return apiBadRequest(built.message);

  await updateCaseRepo(
    { tenantId: auth.tenantId, actorId: auth.userId },
    {
      case: built.case,
      auditEntry: built.auditEntry,
      platformEvents: built.platformEvents,
    }
  );

  commitApiMutation({
    tenantId: auth.tenantId,
    auditEntry: built.auditEntry,
    platformEvents: built.platformEvents,
  });

  return NextResponse.json({
    data: toApiCaseSummary(built.case, new Date().toISOString()),
  });
}

/** Soft-delete: move the case to cold. History is retained. */
export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  const auth = await resolveApiAuth(request, "case.dispose");
  if (auth instanceof NextResponse) return auth;

  const existing = await getCaseForApi(auth.tenantId, params.id);
  if (!existing) return apiNotFound("Case not found");

  const built = buildCaseDelete({
    existing: existing.case,
    actor: apiUserFromAuth(auth),
  });
  if (!built.ok) return apiBadRequest(built.message);

  await updateCaseRepo(
    { tenantId: auth.tenantId, actorId: auth.userId },
    {
      case: built.case,
      auditEntry: built.auditEntry,
      platformEvents: built.platformEvents,
    }
  );

  commitApiMutation({
    tenantId: auth.tenantId,
    auditEntry: built.auditEntry,
    platformEvents: built.platformEvents,
  });

  return NextResponse.json({
    data: toApiCaseSummary(built.case, new Date().toISOString()),
    meta: { softDeleted: true, status: "cold" },
  });
}
