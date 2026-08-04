import { NextResponse } from "next/server";
import { getSessionAuth, lookupTenantIdForUser } from "@/lib/auth/resolve-tenant";
import { getTenantCoreSnapshotAction } from "@/lib/persistence/actions";
import {
  isPersistenceEnabled,
  persistenceDisabledReason,
} from "@/lib/persistence/config";
import { assertTenantAllowed } from "@/lib/tenants/isolation";
import { allowHeaderActorAuth } from "@/lib/security/production-hardening";

export async function handleTenantPersistenceGet(request: Request) {
  if (!isPersistenceEnabled()) {
    // 503 — not 200. Callers must not treat "disabled" as an empty tenant.
    return NextResponse.json(
      {
        enabled: false,
        payload: null,
        reason: persistenceDisabledReason() ?? "disabled",
      },
      { status: 503 }
    );
  }

  const session = await getSessionAuth();
  const actorId = allowHeaderActorAuth()
    ? request.headers.get("x-tip-user-id")?.trim()
    : undefined;

  if (!session && !actorId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session && actorId && actorId !== session.userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let payload;
  try {
    payload = await getTenantCoreSnapshotAction({
      tenantId: session?.tenantId,
      actorId: session?.userId ?? actorId ?? undefined,
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes("rate limit")) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }
    throw err;
  }

  if (!payload) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
  }

  try {
    assertTenantAllowed(payload.tenantId);
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!session && actorId) {
    const resolved = await lookupTenantIdForUser(actorId);
    if (resolved !== payload.tenantId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  return NextResponse.json({ enabled: true, payload });
}
