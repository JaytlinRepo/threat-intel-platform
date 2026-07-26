import { NextResponse } from "next/server";
import { parseApiJsonBody } from "@/lib/api/parse-json-body";
import { apiBadRequest, apiNotFound } from "@/lib/api/errors";
import { resolveOemAuth } from "@/lib/oem/api-helpers";
import { getOemVerdict, recordOemVerdictOutcome } from "@/lib/oem/verdict-store";
import {
  isLookupAnalystOutcome,
  type LookupAnalystOutcome,
} from "@/lib/ide/lookup-analyst-outcome";

interface OutcomeBody {
  outcome?: string;
  note?: string;
}

/**
 * Free, unmetered resolution write-back — the OEM moat.
 * Does not call withOemUsageHeaders / recordOemUniqueObservable.
 */
export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const auth = await resolveOemAuth(request);
  if (auth instanceof NextResponse) return auth;

  const product = await getOemVerdict(auth.tenantId, params.id);
  if (!product) return apiNotFound("Verdict not found.");

  const body = await parseApiJsonBody<OutcomeBody>(request);
  if (body instanceof Response) return body;

  const outcome = body.outcome?.trim();
  if (!outcome || !isLookupAnalystOutcome(outcome)) {
    return apiBadRequest(
      "outcome must be one of: malicious, benign, false_positive, inconclusive"
    );
  }

  const recorded = await recordOemVerdictOutcome({
    verdictId: params.id,
    outcome: outcome as LookupAnalystOutcome,
    note: body.note?.trim() || undefined,
    reportedAt: new Date().toISOString(),
    reporterTenantId: auth.tenantId,
  });

  return NextResponse.json({
    data: recorded,
    metered: false,
    message:
      "Outcome recorded. This endpoint is free and does not consume unique-observable quota.",
  });
}
