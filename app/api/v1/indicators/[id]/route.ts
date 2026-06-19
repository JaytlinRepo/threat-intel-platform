import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { apiNotFound } from "@/lib/api/errors";
import { toApiEvidenceClaim, toApiIndicatorSummary } from "@/lib/api/indicator-dto";
import { getIndicatorForApi } from "@/lib/persistence/repositories/indicators";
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
