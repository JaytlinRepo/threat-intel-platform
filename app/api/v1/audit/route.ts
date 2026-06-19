import { authenticateApiRequest, requireApiPermission } from "@/lib/api/authenticate";
import { toApiAuditEntry } from "@/lib/api/audit-dto";
import { apiForbidden, apiServiceUnavailable, apiTooManyRequests, apiUnauthorized } from "@/lib/api/errors";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { listAuditEntriesForApi } from "@/lib/persistence/repositories/audit-events";
import { NextResponse } from "next/server";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

export async function GET(request: Request) {
  if (!isPersistenceEnabled()) {
    return apiServiceUnavailable(
      "REST API requires DATABASE_URL on the server. Configure persistence to enable programmatic access."
    );
  }

  const authResult = await authenticateApiRequest(request);
  if (authResult.kind === "rate_limited") return apiTooManyRequests();
  if (authResult.kind !== "ok") return apiUnauthorized();
  const auth = authResult.auth;

  const canReadAll = requireApiPermission(auth, "audit.read_all");
  const canReadOwn = requireApiPermission(auth, "audit.read_own");
  if (!canReadAll && !canReadOwn) return apiForbidden();

  const url = new URL(request.url);
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Number(url.searchParams.get("limit") ?? DEFAULT_LIMIT) || DEFAULT_LIMIT)
  );
  const cursor = url.searchParams.get("cursor") ?? undefined;

  const page = await listAuditEntriesForApi(auth.tenantId, {
    limit,
    cursor,
    actorId: canReadAll ? undefined : auth.userId,
  });

  return NextResponse.json({
    data: page.rows.map(toApiAuditEntry),
    pagination: {
      limit,
      cursor,
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    },
  });
}
