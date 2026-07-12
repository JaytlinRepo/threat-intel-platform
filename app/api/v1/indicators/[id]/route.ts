import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { apiBadRequest, apiNotFound } from "@/lib/api/errors";
import { toApiEvidenceClaim, toApiIndicatorSummary } from "@/lib/api/indicator-dto";
import {
  buildIndicatorDeprecate,
  buildIndicatorPatch,
  type ApiPatchIndicatorBody,
} from "@/lib/api/indicator-from-body";
import { commitApiMutation } from "@/lib/api/mutation-side-effects";
import { parseApiJsonBody } from "@/lib/api/parse-json-body";
import { apiUserFromAuth } from "@/lib/api/types";
import {
  deprecateIndicator,
  getIndicatorForApi,
  promoteIndicator,
  updateIndicatorCuration,
} from "@/lib/persistence/repositories/indicators";
import { toEvidence, toIndicator } from "@/lib/persistence/mappers";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await resolveApiAuth(request, "indicator.read");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const row = await getIndicatorForApi(auth.tenantId, id);
  if (!row) return apiNotFound("Indicator not found");

  const indicator = toIndicator(row.indicator);
  const evidence = row.evidence.map(toEvidence);

  return NextResponse.json({
    data: {
      ...toApiIndicatorSummary(indicator, evidence.length, row.updatedAt),
      threatGroupIds: indicator.threatGroupIds,
      campaignIds: indicator.campaignIds,
      mitreTechniques: indicator.mitreTechniques ?? [],
      internalObservation: indicator.internalObservation,
      isMassScanner: indicator.isMassScanner,
      evidence: evidence.map(toApiEvidenceClaim),
    },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await resolveApiAuth(request, "indicator.promote");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const row = await getIndicatorForApi(auth.tenantId, id);
  if (!row) return apiNotFound("Indicator not found");

  const body = await parseApiJsonBody<ApiPatchIndicatorBody>(request);
  if (body instanceof Response) return body;

  const existing = toIndicator(row.indicator);
  const built = buildIndicatorPatch({
    existing,
    body,
    actor: apiUserFromAuth(auth),
  });
  if (!built.ok) return apiBadRequest(built.message);

  const ctx = { tenantId: auth.tenantId, actorId: auth.userId };
  let saved = built.indicator;

  if (built.kind === "curation") {
    const updated = await updateIndicatorCuration(ctx, {
      indicator: built.indicator,
      auditEntry: built.auditEntry,
    });
    if (!updated) return apiNotFound("Indicator not found");
    saved = updated;
  } else if (built.kind === "promote") {
    const promoted = await promoteIndicator(ctx, {
      indicatorId: id,
      auditEntry: built.auditEntry,
      platformEvent: built.platformEvents[0]!,
    });
    if (!promoted) return apiNotFound("Indicator not found");
    saved = promoted;
  } else {
    const deprecated = await deprecateIndicator(ctx, {
      indicatorId: id,
      auditEntry: built.auditEntry,
      platformEvent: built.platformEvents[0]!,
    });
    if (!deprecated) return apiNotFound("Indicator not found");
    saved = deprecated;
  }

  commitApiMutation({
    tenantId: auth.tenantId,
    auditEntry: built.auditEntry,
    platformEvents: built.platformEvents,
  });

  return NextResponse.json({
    data: toApiIndicatorSummary(saved, row.evidence.length, new Date().toISOString()),
  });
}

/** Soft-delete: deprecate the indicator. Evidence is retained (append-only). */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await resolveApiAuth(request, "indicator.deprecate");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const row = await getIndicatorForApi(auth.tenantId, id);
  if (!row) return apiNotFound("Indicator not found");

  const existing = toIndicator(row.indicator);
  const built = buildIndicatorDeprecate({
    existing,
    actor: apiUserFromAuth(auth),
  });
  if (!built.ok) return apiBadRequest(built.message);

  const deprecated = await deprecateIndicator(
    { tenantId: auth.tenantId, actorId: auth.userId },
    {
      indicatorId: id,
      auditEntry: built.auditEntry,
      platformEvent: built.platformEvents[0]!,
    }
  );
  if (!deprecated) return apiNotFound("Indicator not found");

  commitApiMutation({
    tenantId: auth.tenantId,
    auditEntry: built.auditEntry,
    platformEvents: built.platformEvents,
  });

  return NextResponse.json({
    data: toApiIndicatorSummary(deprecated, row.evidence.length, new Date().toISOString()),
    meta: { softDeleted: true, state: "deprecated" },
  });
}
