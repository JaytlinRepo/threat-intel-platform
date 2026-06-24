import { requireApiPermission } from "@/lib/api/authenticate";
import { toApiAuditEntry } from "@/lib/api/audit-dto";
import { resolveApiAuthAny } from "@/lib/api/resolve-auth";
import { apiPaginatedJson, parseApiPagination } from "@/lib/api/pagination";
import { listAuditEntriesForApi } from "@/lib/persistence/repositories/audit-events";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const auth = await resolveApiAuthAny(request, ["audit.read_all", "audit.read_own"]);
  if (auth instanceof NextResponse) return auth;

  const canReadAll = requireApiPermission(auth, "audit.read_all");
  const pagination = parseApiPagination(request);
  const page = await listAuditEntriesForApi(auth.tenantId, {
    ...pagination,
    actorId: canReadAll ? undefined : auth.userId,
  });

  return NextResponse.json(
    apiPaginatedJson(page.rows.map(toApiAuditEntry), page, pagination)
  );
}
