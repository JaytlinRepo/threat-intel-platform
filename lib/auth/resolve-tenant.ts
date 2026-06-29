import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { getAuthSecret } from "@/lib/auth/auth-secret";
import { getDb } from "@/lib/db/transaction-context";
import { withAuthLookupContext } from "@/lib/db/tenant-context";
import { assertTenantAllowed } from "@/lib/tenants/isolation";
import { strictDataSecurityEnabled } from "@/lib/security/production-hardening";
import type { Role } from "@/lib/types";
import type { TenantContext } from "@/lib/persistence/types";

export interface SessionAuth {
  userId: string;
  tenantId: string;
  role: Role;
}

export async function getSessionAuth(): Promise<SessionAuth | null> {
  if (!getAuthSecret()) return null;
  const session = await getServerSession(authOptions);
  if (!session?.userId || !session?.tenantId || !session.role) return null;
  return {
    userId: session.userId,
    tenantId: session.tenantId,
    role: session.role,
  };
}

export async function lookupTenantIdForUser(userId: string): Promise<string | null> {
  return withAuthLookupContext(userId, async () => {
    const row = await getDb().user.findFirst({
      where: { id: userId },
      select: { tenantId: true },
    });
    return row?.tenantId ?? null;
  });
}

export async function assertUserInTenant(userId: string, tenantId: string): Promise<void> {
  assertTenantAllowed(tenantId);
  await withAuthLookupContext(userId, async () => {
    const row = await getDb().user.findFirst({
      where: { id: userId, tenantId },
      select: { id: true },
    });
    if (!row) throw new Error("User is not a member of this tenant");
  });
}

/** Resolve tenant + actor for persistence mutations (session-first, DB lookup fallback). */
export async function resolvePersistenceContext(input: {
  actorId: string;
  tenantId?: string;
}): Promise<TenantContext> {
  const session = await getSessionAuth();
  if (session) {
    if (input.actorId !== session.userId) {
      throw new Error("Permission denied");
    }
    assertTenantAllowed(session.tenantId);
    return { tenantId: session.tenantId, actorId: session.userId };
  }

  if (strictDataSecurityEnabled()) {
    throw new Error("Permission denied — sign in required");
  }

  const tenantId = input.tenantId ?? (await lookupTenantIdForUser(input.actorId));
  if (!tenantId) throw new Error("Tenant not resolved");
  assertTenantAllowed(tenantId);
  await assertUserInTenant(input.actorId, tenantId);
  return { tenantId, actorId: input.actorId };
}

/** Tenant id for read/hydration paths — requires session or explicit tenant hint. */
export async function resolveTenantIdForRead(explicitTenantId?: string): Promise<string> {
  const session = await getSessionAuth();
  if (session?.tenantId) {
    assertTenantAllowed(session.tenantId);
    return session.tenantId;
  }
  if (explicitTenantId) {
    assertTenantAllowed(explicitTenantId);
    return explicitTenantId;
  }
  throw new Error("Tenant not resolved — sign in or pass a tenant context");
}
