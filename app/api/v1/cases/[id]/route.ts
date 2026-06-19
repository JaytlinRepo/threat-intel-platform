import { buildCasePatch, type ApiPatchCaseBody } from "@/lib/api/case-from-body";
import { toApiCaseSummary } from "@/lib/api/case-dto";
import { apiBadRequest, apiNotFound } from "@/lib/api/errors";
import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { mirrorAuditEntry } from "@/lib/audit/mirror";
import {
  getCaseForApi,
  updateCase as updateCaseRepo,
} from "@/lib/persistence/repositories/cases";
import { toUser } from "@/lib/persistence/mappers";
import { prisma } from "@/lib/db/client";
import { dispatchPlatformEventWebhooks } from "@/lib/webhooks/dispatch";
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

  let body: ApiPatchCaseBody;
  try {
    body = (await request.json()) as ApiPatchCaseBody;
  } catch {
    return apiBadRequest("Request body must be valid JSON.");
  }

  const userRow = await prisma.user.findFirst({
    where: { id: auth.userId, tenantId: auth.tenantId },
  });
  if (!userRow) return apiNotFound("User not found");

  const built = buildCasePatch({
    existing: existing.case,
    body,
    actor: toUser(userRow),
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

  void mirrorAuditEntry(built.auditEntry, auth.tenantId);
  for (const event of built.platformEvents) {
    void dispatchPlatformEventWebhooks(event, auth.tenantId);
  }

  return NextResponse.json({
    data: toApiCaseSummary(built.case, new Date().toISOString()),
  });
}
