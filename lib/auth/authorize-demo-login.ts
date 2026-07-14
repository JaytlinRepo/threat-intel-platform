import { cookies } from "next/headers";
import { getToken } from "next-auth/jwt";
import type { User } from "@/lib/types";
import { isDatabaseConfigured } from "@/lib/db/config";
import { getDb } from "@/lib/db/transaction-context";
import { withAuthLookupContext, withTenantContext } from "@/lib/db/tenant-context";
import { withAuthDatabaseFallback } from "@/lib/auth/db-resilience";
import { getAuthSecret } from "@/lib/auth/auth-secret";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import { tenantMetaForId } from "@/lib/persistence/config";
import { toUser } from "@/lib/persistence/mappers";
import { resolveDemoSeedUser, isDemoSeedUserId } from "@/lib/auth/resolve-demo-user";
import { strictDataSecurityEnabled } from "@/lib/security/production-hardening";
import {
  demoLoginEnabled,
  demoLoginUserFlagsEnabled,
} from "@/lib/auth/demo-login-enabled";

async function resolveUserById(userId: string): Promise<User | null> {
  return withAuthLookupContext(userId, async () => {
    const row = await getDb().user.findFirst({ where: { id: userId } });
    return row ? toUser(row) : null;
  });
}

async function sessionUserMayAccessDemo(): Promise<boolean> {
  if (!demoLoginUserFlagsEnabled()) return false;
  const cookieHeader = cookies()
    .getAll()
    .map((cookie) => `${cookie.name}=${cookie.value}`)
    .join("; ");
  const token = await getToken({
    req: { headers: { cookie: cookieHeader } } as never,
    secret: getAuthSecret(),
  });
  const actorId = typeof token?.userId === "string" ? token.userId : null;
  if (!actorId) return false;
  return withAuthLookupContext(actorId, async () => {
    const row = await getDb().user.findFirst({
      where: { id: actorId },
      select: { canAccessDemoLogin: true },
    });
    return row?.canAccessDemoLogin === true;
  });
}

/** Authorize NextAuth `demo` credentials — seed personas only, gated for prod flags. */
export async function authorizeDemoPersonaLogin(
  credentials: Record<"userId", string> | undefined
): Promise<{
  id: string;
  email: string;
  name: string;
  tenantId: string;
  role: User["role"];
  productKind: "enterprise";
} | null> {
  const userId = credentials?.userId?.trim();
  if (!userId || !isDemoSeedUserId(userId)) return null;

  if (!demoLoginEnabled()) {
    const allowed = await withAuthDatabaseFallback(() => sessionUserMayAccessDemo(), false);
    if (!allowed) return null;
  }

  let user: User | null = null;
  if (isDatabaseConfigured()) {
    user = await withAuthDatabaseFallback(() => resolveUserById(userId), null);
  }
  if (!user && !strictDataSecurityEnabled()) {
    user = resolveDemoSeedUser(userId);
  }
  if (!user?.tenantId) return null;

  const tenantId = user.tenantId;
  if (isDatabaseConfigured()) {
    await withAuthDatabaseFallback(
      () => withTenantContext(tenantId, () => ensureTenant(tenantMetaForId(tenantId))),
      undefined
    );
  }

  return {
    id: user.id,
    email: user.email,
    name: user.fullName,
    tenantId,
    role: user.role,
    productKind: "enterprise",
  };
}
