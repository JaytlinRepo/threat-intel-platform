import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { apiBadRequest, apiConflict, apiUnauthorized } from "@/lib/api/errors";
import { toApiIndicatorSummary } from "@/lib/api/indicator-dto";
import {
  buildIndicatorSubmission,
  type ApiSubmitIndicatorBody,
} from "@/lib/api/submit-indicator-from-body";
import { mirrorAuditEntry } from "@/lib/audit/mirror";
import {
  listIndicatorsForApi,
  submitIndicator as submitIndicatorRepo,
} from "@/lib/persistence/repositories/indicators";
import { toIndicator, toUser } from "@/lib/persistence/mappers";
import { prisma } from "@/lib/db/client";
import { dispatchPlatformEventWebhooks } from "@/lib/webhooks/dispatch";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

export async function GET(request: Request) {
  const auth = await resolveApiAuth(request, "indicator.read");
  if (auth instanceof NextResponse) return auth;

  const url = new URL(request.url);
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Number(url.searchParams.get("limit") ?? DEFAULT_LIMIT) || DEFAULT_LIMIT)
  );
  const cursor = url.searchParams.get("cursor") ?? undefined;

  const page = await listIndicatorsForApi(auth.tenantId, { limit, cursor });

  return NextResponse.json({
    data: page.rows.map((row) =>
      toApiIndicatorSummary(toIndicator(row.indicator), row.evidenceCount, row.updatedAt)
    ),
    pagination: {
      limit,
      cursor,
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    },
  });
}

export async function POST(request: Request) {
  const auth = await resolveApiAuth(request, "indicator.submit");
  if (auth instanceof NextResponse) return auth;

  let body: ApiSubmitIndicatorBody;
  try {
    body = (await request.json()) as ApiSubmitIndicatorBody;
  } catch {
    return apiBadRequest("Request body must be valid JSON.");
  }

  const userRow = await prisma.user.findFirst({
    where: { id: auth.userId, tenantId: auth.tenantId },
  });
  if (!userRow) return apiUnauthorized("User not found.");

  const built = buildIndicatorSubmission({
    body,
    actor: toUser(userRow),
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

  void mirrorAuditEntry(built.auditEntry, auth.tenantId);
  void dispatchPlatformEventWebhooks(built.platformEvent, auth.tenantId);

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
