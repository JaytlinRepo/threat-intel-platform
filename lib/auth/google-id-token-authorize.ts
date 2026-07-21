/**
 * NextAuth credentials authorize() for Google GIS ID tokens — Lookup only.
 * Mirrors Google OAuth signIn/jwt provision rules without a browser redirect.
 */

import { getDb } from "@/lib/db/transaction-context";
import {
  withAuthEmailContext,
  withAuthLookupContext,
  withTenantContext,
} from "@/lib/db/tenant-context";
import { isDatabaseConfigured } from "@/lib/db/config";
import { toUser } from "@/lib/persistence/mappers";
import { tenantMetaForId } from "@/lib/persistence/config";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import { normalizeIdePlan } from "@/lib/ide/plans";
import { withAuthDatabaseFallback } from "./db-resilience";
import { loadSessionProfile } from "./session-profile";
import { verifyGoogleIdToken } from "./verify-google-id-token";
import { checkLoginRateLimit, clearLoginRateLimit } from "./login-rate-limit";

export type GoogleIdTokenAuthUser = {
  id: string;
  email: string;
  name: string;
  tenantId: string;
  role: "user" | "admin";
  productKind: "analyst_ide";
  idePlan: string | null;
};

function lookupSessionRole(role: string): "user" | "admin" {
  return role === "admin" ? "admin" : "user";
}

async function resolveUserByEmail(email: string) {
  return withAuthEmailContext(email, async () => {
    const rows = await getDb().user.findMany({
      where: { email: { equals: email, mode: "insensitive" } },
      orderBy: { tenantId: "asc" },
    });
    if (rows.length === 0) return null;
    if (rows.length > 1) {
      console.error(
        `Multiple tenants share email ${email}; Google login refused.`
      );
      return null;
    }
    return toUser(rows[0]!);
  });
}

async function resolveUserById(userId: string) {
  return withAuthLookupContext(userId, async () => {
    const row = await getDb().user.findFirst({ where: { id: userId } });
    return row ? toUser(row) : null;
  });
}

export async function authorizeGoogleIdToken(
  idToken: string | undefined
): Promise<GoogleIdTokenAuthUser | null> {
  const token = idToken?.trim();
  if (!token || !isDatabaseConfigured()) return null;

  const claims = await verifyGoogleIdToken(token);
  if (!claims) return null;
  if (!claims.emailVerified) return null;

  if (!checkLoginRateLimit({ email: claims.email })) {
    throw new Error("Too many sign-in attempts. Try again in a few minutes.");
  }

  let platformUser = await withAuthDatabaseFallback(
    () => resolveUserByEmail(claims.email),
    null
  );

  if (platformUser?.tenantId) {
    const profile = await withAuthDatabaseFallback(
      () => loadSessionProfile(platformUser!.id),
      null
    );
    if (profile?.productKind === "enterprise") {
      throw new Error("GoogleEnterpriseDenied");
    }
    await withTenantContext(platformUser.tenantId, () =>
      ensureTenant(tenantMetaForId(platformUser!.tenantId!))
    );
    clearLoginRateLimit(claims.email);
    return {
      id: platformUser.id,
      email: platformUser.email,
      name: platformUser.fullName || claims.name,
      tenantId: platformUser.tenantId,
      role: lookupSessionRole(platformUser.role),
      productKind: "analyst_ide",
      idePlan: profile?.idePlan ?? null,
    };
  }

  const { peekLookupOauthSignupIntent, consumeLookupOauthSignupIntent, writeLookupOauthCheckoutPath } =
    await import("@/lib/auth/lookup-oauth-signup-intent");
  const { ideSignupEnabled } = await import("@/lib/ide/signup");
  const intentPeek = await peekLookupOauthSignupIntent();
  if (!intentPeek || !ideSignupEnabled()) {
    throw new Error("NeedSignup");
  }

  const intent = await consumeLookupOauthSignupIntent();
  if (!intent) {
    throw new Error("NeedSignup");
  }

  const { provisionGoogleLookupUser } = await import(
    "@/lib/ide/google-lookup-provision"
  );
  const provisioned = await provisionGoogleLookupUser({
    email: claims.email,
    fullName: claims.name,
    plan: intent.plan,
    billingInterval: intent.billingInterval,
  });
  if (provisioned.checkoutPath) {
    await writeLookupOauthCheckoutPath(provisioned.checkoutPath);
  }

  platformUser = await withAuthDatabaseFallback(
    () => resolveUserById(provisioned.userId),
    null
  );
  if (!platformUser?.tenantId) return null;

  clearLoginRateLimit(claims.email);
  return {
    id: platformUser.id,
    email: platformUser.email,
    name: platformUser.fullName || claims.name,
    tenantId: platformUser.tenantId,
    role: lookupSessionRole(platformUser.role),
    productKind: "analyst_ide",
    idePlan: normalizeIdePlan(
      provisioned.checkoutPath ? "free" : provisioned.selectedPlan
    ),
  };
}
