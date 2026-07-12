import { toApiCampaignSummary } from "@/lib/api/catalog-dto";
import {
  buildCampaignPatch,
  type ApiPatchCampaignBody,
} from "@/lib/api/campaign-from-body";
import { apiBadRequest, apiNotFound } from "@/lib/api/errors";
import { commitApiMutation } from "@/lib/api/mutation-side-effects";
import { parseApiJsonBody } from "@/lib/api/parse-json-body";
import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { apiUserFromAuth } from "@/lib/api/types";
import {
  deleteCampaign,
  getCampaignForApi,
  updateCampaign,
} from "@/lib/persistence/repositories/campaigns";
import type { AuditEntry } from "@/lib/types";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await resolveApiAuth(request, "indicator.read");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const campaign = await getCampaignForApi(auth.tenantId, id);
  if (!campaign) return apiNotFound("Campaign not found");

  return NextResponse.json({ data: toApiCampaignSummary(campaign) });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await resolveApiAuth(request, "indicator.promote");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const existing = await getCampaignForApi(auth.tenantId, id);
  if (!existing) return apiNotFound("Campaign not found");

  const body = await parseApiJsonBody<ApiPatchCampaignBody>(request);
  if (body instanceof Response) return body;

  const built = buildCampaignPatch({
    existing,
    body,
    actor: apiUserFromAuth(auth),
  });
  if (!built.ok) return apiBadRequest(built.message);

  const updated = await updateCampaign(
    { tenantId: auth.tenantId, actorId: auth.userId },
    { campaign: built.campaign, auditEntry: built.auditEntry }
  );
  if (!updated) return apiNotFound("Campaign not found");

  commitApiMutation({
    tenantId: auth.tenantId,
    auditEntry: built.auditEntry,
    platformEvents: [],
  });

  return NextResponse.json({ data: toApiCampaignSummary(updated) });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await resolveApiAuth(request, "indicator.deprecate");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const existing = await getCampaignForApi(auth.tenantId, id);
  if (!existing) return apiNotFound("Campaign not found");

  const auditEntry: AuditEntry = {
    id: `a_${Math.random().toString(36).slice(2, 10)}`,
    at: new Date().toISOString(),
    actorId: auth.userId,
    actorKind: "user",
    action: "campaign.delete",
    resourceKind: "campaign",
    resourceId: id,
    justification: "Campaign deleted via API",
  };

  const deleted = await deleteCampaign(
    { tenantId: auth.tenantId, actorId: auth.userId },
    { campaignId: id, auditEntry }
  );
  if (!deleted) return apiNotFound("Campaign not found");

  commitApiMutation({
    tenantId: auth.tenantId,
    auditEntry,
    platformEvents: [],
  });

  return NextResponse.json({ data: { id }, meta: { deleted: true } });
}
