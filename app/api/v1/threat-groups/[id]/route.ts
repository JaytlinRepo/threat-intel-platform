import { toApiThreatGroupSummary } from "@/lib/api/catalog-dto";
import { apiBadRequest, apiNotFound } from "@/lib/api/errors";
import {
  buildThreatGroupPatch,
  type ApiPatchThreatGroupBody,
} from "@/lib/api/threat-group-from-body";
import { commitApiMutation } from "@/lib/api/mutation-side-effects";
import { parseApiJsonBody } from "@/lib/api/parse-json-body";
import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { apiUserFromAuth } from "@/lib/api/types";
import {
  getThreatGroupForApi,
  updateThreatGroupForApi,
} from "@/lib/persistence/repositories/threat-groups";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await resolveApiAuth(request, "indicator.read");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const group = await getThreatGroupForApi(auth.tenantId, id);
  if (!group) return apiNotFound("Threat group not found");

  return NextResponse.json({ data: toApiThreatGroupSummary(group) });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await resolveApiAuth(request, "indicator.promote");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const existing = await getThreatGroupForApi(auth.tenantId, id);
  if (!existing) return apiNotFound("Threat group not found");

  const body = await parseApiJsonBody<ApiPatchThreatGroupBody>(request);
  if (body instanceof Response) return body;

  const built = buildThreatGroupPatch({
    existing,
    body,
    actor: apiUserFromAuth(auth),
  });
  if (!built.ok) return apiBadRequest(built.message);

  const updated = await updateThreatGroupForApi(
    { tenantId: auth.tenantId, actorId: auth.userId },
    { group: built.group, auditEntry: built.auditEntry }
  );
  if (!updated) return apiNotFound("Threat group not found");

  commitApiMutation({
    tenantId: auth.tenantId,
    auditEntry: built.auditEntry,
    platformEvents: [],
  });

  return NextResponse.json({ data: toApiThreatGroupSummary(updated) });
}
