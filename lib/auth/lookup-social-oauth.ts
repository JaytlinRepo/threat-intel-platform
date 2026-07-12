/**
 * Shared Lookup social OAuth (Google / Microsoft) — analyst_ide only.
 */

import { isDatabaseConfigured } from "@/lib/db/config";
import { withTenantContext } from "@/lib/db/tenant-context";
import { tenantMetaForId } from "@/lib/persistence/config";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import { normalizeIdePlan } from "@/lib/ide/plans";
import type { User } from "@/lib/types";
import { withAuthDatabaseFallback } from "./db-resilience";
import { loadSessionProfile } from "./session-profile";

export const LOOKUP_SOCIAL_PROVIDERS = ["google", "microsoft"] as const;
export type LookupSocialProvider = (typeof LOOKUP_SOCIAL_PROVIDERS)[number];

export function isLookupSocialProvider(
  provider: string | undefined
): provider is LookupSocialProvider {
  return provider === "google" || provider === "microsoft";
}

export function lookupSocialEnterpriseDeniedPath(
  provider: LookupSocialProvider
): string {
  return provider === "google"
    ? "/login?error=GoogleEnterpriseDenied"
    : "/login?error=MicrosoftEnterpriseDenied";
}

type ResolveUserByEmail = (email: string) => Promise<User | null>;
type ResolveUserById = (userId: string) => Promise<User | null>;

/** signIn callback branch for Lookup Google / Microsoft. */
export async function lookupSocialSignInGate(input: {
  provider: LookupSocialProvider;
  email: string | null | undefined;
  resolveUserByEmail: ResolveUserByEmail;
}): Promise<true | string> {
  if (!isDatabaseConfigured()) {
    return "/login?error=DatabaseRequired";
  }
  const email = input.email?.trim();
  if (!email) return "/login?error=AccessDenied";

  const platformUser = await withAuthDatabaseFallback(
    () => input.resolveUserByEmail(email),
    null
  );
  if (platformUser?.tenantId) {
    const profile = await withAuthDatabaseFallback(
      () => loadSessionProfile(platformUser.id),
      null
    );
    if (profile?.productKind === "enterprise") {
      return lookupSocialEnterpriseDeniedPath(input.provider);
    }
    await withTenantContext(platformUser.tenantId, () =>
      ensureTenant(tenantMetaForId(platformUser.tenantId!))
    );
    return true;
  }

  const { peekLookupOauthSignupIntent } = await import(
    "@/lib/auth/lookup-oauth-signup-intent"
  );
  const { ideSignupEnabled } = await import("@/lib/ide/signup");
  const intent = await peekLookupOauthSignupIntent();
  if (!intent || !ideSignupEnabled()) {
    return "/signup?error=NeedSignup";
  }
  return true;
}

/** jwt callback branch for Lookup Google / Microsoft — JIT provision on signup. */
export async function attachLookupSocialJwt(input: {
  provider: LookupSocialProvider;
  email: string;
  name: string | null | undefined;
  token: Record<string, unknown>;
  resolveUserByEmail: ResolveUserByEmail;
  resolveUserById: ResolveUserById;
}): Promise<Record<string, unknown>> {
  const { token, email } = input;
  let platformUser = await withAuthDatabaseFallback(
    () => input.resolveUserByEmail(email),
    null
  );
  if (!platformUser) {
    const {
      consumeLookupOauthSignupIntent,
      writeLookupOauthCheckoutPath,
    } = await import("@/lib/auth/lookup-oauth-signup-intent");
    const { provisionGoogleLookupUser } = await import(
      "@/lib/ide/google-lookup-provision"
    );
    const intent = await consumeLookupOauthSignupIntent();
    if (!intent) {
      return token;
    }
    try {
      const provisioned = await provisionGoogleLookupUser({
        email,
        fullName: input.name?.trim() || email.split("@")[0] || "Analyst",
        plan: intent.plan,
        billingInterval: intent.billingInterval,
      });
      if (provisioned.checkoutPath) {
        await writeLookupOauthCheckoutPath(provisioned.checkoutPath);
      }
      platformUser = await withAuthDatabaseFallback(
        () => input.resolveUserById(provisioned.userId),
        null
      );
      token.productKind = "analyst_ide";
      token.idePlan = normalizeIdePlan(
        provisioned.checkoutPath ? "free" : provisioned.selectedPlan
      );
    } catch (err) {
      console.error(`[auth] ${input.provider} Lookup provision failed`, err);
      return token;
    }
  }
  if (platformUser?.tenantId) {
    token.userId = platformUser.id;
    token.role = platformUser.role;
    token.tenantId = platformUser.tenantId;
  }
  return token;
}
