import { buildCaseCreate, type ApiCreateCaseBody } from "@/lib/api/case-from-body";
import { toApiCaseSummary } from "@/lib/api/case-dto";
import { apiBadRequest, apiUnauthorized } from "@/lib/api/errors";
import { resolveApiAuth } from "@/lib/api/resolve-auth";
import { mirrorAuditEntry } from "@/lib/audit/mirror";
import { createCase as createCaseRepo, listCasesForApi } from "@/lib/persistence/repositories/cases";
import { toUser } from "@/lib/persistence/mappers";
import { prisma } from "@/lib/db/client";
import { dispatchPlatformEventWebhooks } from "@/lib/webhooks/dispatch";
import { NextResponse } from "next/server";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

export async function GET(request: Request) {
  const auth = await resolveApiAuth(request, "case.read");
  if (auth instanceof NextResponse) return auth;

  const url = new URL(request.url);
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Number(url.searchParams.get("limit") ?? DEFAULT_LIMIT) || DEFAULT_LIMIT)
  );
  const cursor = url.searchParams.get("cursor") ?? undefined;

  const page = await listCasesForApi(auth.tenantId, { limit, cursor });

  return NextResponse.json({
    data: page.rows.map((row) => toApiCaseSummary(row.case, row.updatedAt)),
    pagination: {
      limit,
      cursor,
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    },
  });
}

export async function POST(request: Request) {
  const auth = await resolveApiAuth(request, "case.create");
  if (auth instanceof NextResponse) return auth;

  let body: ApiCreateCaseBody;
  try {
    body = (await request.json()) as ApiCreateCaseBody;
  } catch {
    return apiBadRequest("Request body must be valid JSON.");
  }

  const userRow = await prisma.user.findFirst({
    where: { id: auth.userId, tenantId: auth.tenantId },
  });
  if (!userRow) return apiUnauthorized("User not found.");

  const built = buildCaseCreate({ body, actor: toUser(userRow) });
  if (!built.ok) return apiBadRequest(built.message);

  await createCaseRepo(
    { tenantId: auth.tenantId, actorId: auth.userId },
    {
      case: built.case,
      auditEntry: built.auditEntry,
      platformEvent: built.platformEvent,
    }
  );

  void mirrorAuditEntry(built.auditEntry, auth.tenantId);
  void dispatchPlatformEventWebhooks(built.platformEvent, auth.tenantId);

  return NextResponse.json(
    { data: toApiCaseSummary(built.case, built.case.createdAt) },
    { status: 201 }
  );
}
