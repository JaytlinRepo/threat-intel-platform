import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { apiBadRequest, apiConflict } from "@/lib/api/errors";
import { commitApiMutation } from "@/lib/api/mutation-side-effects";
import { apiPaginatedJson, parseApiPagination } from "@/lib/api/pagination";
import { parseApiJsonBody } from "@/lib/api/parse-json-body";
import { toApiIndicatorSummary } from "@/lib/api/indicator-dto";
import {
  buildIndicatorSubmission,
  type ApiSubmitIndicatorBody,
} from "@/lib/api/submit-indicator-from-body";
import { apiUserFromAuth } from "@/lib/api/types";
import {
  listIndicatorsForApi,
  submitIndicator as submitIndicatorRepo,
} from "@/lib/persistence/repositories/indicators";
import { toIndicator } from "@/lib/persistence/mappers";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

export async function GET(request: Request) {
  const auth = await resolveApiAuth(request, "indicator.read");
  if (auth instanceof NextResponse) return auth;

  const pagination = parseApiPagination(request);
  const page = await listIndicatorsForApi(auth.tenantId, pagination);

  return NextResponse.json(
    apiPaginatedJson(
      page.rows.map((row) =>
        toApiIndicatorSummary(toIndicator(row.indicator), row.evidenceCount, row.updatedAt)
      ),
      page,
      pagination
    )
  );
}

export async function POST(request: Request) {
  const auth = await resolveApiAuth(request, "indicator.submit");
  if (auth instanceof NextResponse) return auth;

  const body = await parseApiJsonBody<ApiSubmitIndicatorBody>(request);
  if (body instanceof Response) return body;

  const built = buildIndicatorSubmission({
    body,
    actor: apiUserFromAuth(auth),
  });

  if (!built.ok) {
    return apiBadRequest("Validation failed.", built.errors);
  }

  try {
    await submitIndicatorRepo(
      { tenantId: auth.tenantId, actorId: auth.userId },
      {
        indicator: built.indicator,
        evidence: built.evidence,
        auditEntry: built.auditEntry,
        platformEvent: built.platformEvent,
      }
    );
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return apiConflict("An indicator with this type and value already exists.");
    }
    throw err;
  }

  commitApiMutation({
    tenantId: auth.tenantId,
    auditEntry: built.auditEntry,
    platformEvents: built.platformEvent,
  });

  return NextResponse.json(
    {
      data: toApiIndicatorSummary(
        built.indicator,
        built.evidence.length,
        built.indicator.createdAt
      ),
    },
    { status: 201 }
  );
}
