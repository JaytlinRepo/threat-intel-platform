import { cookies, headers } from "next/headers";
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
import {
  isDemoSeedUserId,
  isEnterpriseDemoSwitchPersonaId,
  resolveDemoSeedUser,
} from "@/lib/auth/resolve-demo-user";
import { strictDataSecurityEnabled } from "@/lib/security/production-hardening";
import {
  demoLoginEnabled,
  demoLoginUserFlagsEnabled,
} from "@/lib/auth/demo-login-enabled";
import { platformAdminDemoLoginEnabled } from "@/lib/auth/platform-admin-login";
import { secureSessionCookiesEnabled } from "@/lib/auth/session-policy";
import { verifyDemoSwitchProof } from "@/lib/auth/demo-switch-proof";
import { PLATFORM_ADMIN_DEMO_USER_ID } from "@/lib/seed-platform-admin";

async function resolveUserById(userId: string): Promise<User | null> {
  return withAuthLookupContext(userId, async () => {
    const row = await getDb().user.findFirst({ where: { id: userId } });
    return row ? toUser(row) : null;
  });
}

function requestCookieHeader(): string {
  const fromHeaders = headers().get("cookie")?.trim();
  if (fromHeaders) return fromHeaders;
  return cookies()
    .getAll()
    .map((cookie) => `${cookie.name}=${cookie.value}`)
    .join("; ");
}

async function actorMayAccessDemo(actorId: string): Promise<boolean> {
  return withAuthLookupContext(actorId, async () => {
    const row = await getDb().user.findFirst({
      where: { id: actorId },
      select: { canAccessDemoLogin: true },
    });
    return row?.canAccessDemoLogin === true;
  });
}

async function sessionUserMayAccessDemo(): Promise<boolean> {
  if (!demoLoginUserFlagsEnabled()) return false;

  const token = await getToken({
    req: { headers: { cookie: requestCookieHeader() } } as never,
    secret: getAuthSecret(),
    secureCookie: secureSessionCookiesEnabled(),
  });
  if (token?.canAccessDemoLogin === true) return true;

  const actorId = typeof token?.userId === "string" ? token.userId : null;
  if (!actorId) return false;
  return actorMayAccessDemo(actorId);
}

function personaAllowedForPublicDemo(userId: string): boolean {
  if (userId === PLATFORM_ADMIN_DEMO_USER_ID) {
    return platformAdminDemoLoginEnabled();
  }
  // Public demo is Acme personas only — Globex stays out of the credentials path.
  return isEnterpriseDemoSwitchPersonaId(userId);
}

/** Authorize NextAuth `demo` credentials — seed personas only, gated for prod flags. */
export async function authorizeDemoPersonaLogin(
  credentials: Record<"userId" | "proof", string> | undefined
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
    if (!isEnterpriseDemoSwitchPersonaId(userId)) return null;
    const proof = credentials?.proof?.trim();
    if (proof) {
      const verified = verifyDemoSwitchProof({ proof, personaId: userId });
      if (!verified) return null;
      const allowed = await actorMayAccessDemo(verified.actorId).catch(() => false);
      if (!allowed) return null;
    } else {
      const allowed = await withAuthDatabaseFallback(() => sessionUserMayAccessDemo(), false);
      if (!allowed) return null;
    }
  } else if (!personaAllowedForPublicDemo(userId)) {
    return null;
  }

  let user: User | null = null;
  if (isDatabaseConfigured()) {
    try {
      user = await resolveUserById(userId);
    } catch (error) {
      console.error("[auth] demo persona DB lookup failed", error);
      if (strictDataSecurityEnabled()) throw error;
      user = null;
    }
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
