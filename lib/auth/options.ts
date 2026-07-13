import { getDb } from "@/lib/db/transaction-context";
import { isDatabaseConfigured } from "@/lib/db/config";
import {
  withAuthEmailContext,
  withAuthLookupContext,
  withTenantContext,
} from "@/lib/db/tenant-context";
import { toUser } from "@/lib/persistence/mappers";
import { tenantMetaForId } from "@/lib/persistence/config";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import type { Role, User } from "@/lib/types";
import type { NextAuthOptions } from "next-auth";
import AzureADProvider from "next-auth/providers/azure-ad";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { getAuthSecret } from "./auth-secret";
import { entraAuthConfigured } from "./entra-configured";
import { googleAuthConfigured } from "./google-configured";
import { microsoftAuthConfigured, microsoftLookupTenantId } from "./microsoft-configured";
import { demoLoginEnabled } from "./demo-login-enabled";
import { passwordLoginEnabled } from "./password-login-enabled";
import { getUserWithPasswordByEmail } from "./password-repository";
import { verifyPassword } from "./password";
import { sessionMaxAgeSeconds, secureSessionCookiesEnabled } from "./session-policy";
import { loadSessionProfile } from "./session-profile";
import { resolveDemoSeedUser, isDemoSeedUserId } from "./resolve-demo-user";
import { withAuthDatabaseFallback } from "./db-resilience";
import { strictDataSecurityEnabled } from "@/lib/security/production-hardening";
import { normalizeIdePlan, type IdePlan } from "@/lib/ide/plans";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
} from "./login-rate-limit";
import {
  attachLookupSocialJwt,
  isLookupSocialProvider,
  lookupSocialSignInGate,
} from "./lookup-social-oauth";

async function resolveUserByEmail(email: string): Promise<User | null> {
  return withAuthEmailContext(email, async () => {
    const rows = await getDb().user.findMany({
      where: { email: { equals: email, mode: "insensitive" } },
      orderBy: { tenantId: "asc" },
    });
    if (rows.length === 0) return null;
    if (rows.length > 1) {
      console.error(
        `Multiple tenants share email ${email}; login refused. Use distinct emails per tenant.`
      );
      return null;
    }
    return toUser(rows[0]!);
  });
}

async function resolveUserById(userId: string): Promise<User | null> {
  return withAuthLookupContext(userId, async () => {
    const row = await getDb().user.findFirst({ where: { id: userId } });
    return row ? toUser(row) : null;
  });
}

async function attachProfileToToken(token: Record<string, unknown>) {
  const userId = token.userId as string | undefined;
  if (!userId) return token;
  const profile = await withAuthDatabaseFallback(
    () => loadSessionProfile(userId),
    null
  );
  if (profile) {
    token.productKind = profile.productKind;
    token.idePlan = profile.idePlan;
    token.emailVerified = profile.emailVerified;
  }
  return token;
}

export const authOptions: NextAuthOptions = {
  providers: [
    ...(entraAuthConfigured()
      ? [
          AzureADProvider({
            clientId: process.env.ENTRA_CLIENT_ID!,
            clientSecret: process.env.ENTRA_CLIENT_SECRET!,
            tenantId: process.env.ENTRA_TENANT_ID!,
            authorization: {
              params: {
                scope: "openid profile email User.Read",
              },
            },
          }),
        ]
      : []),
    ...(microsoftAuthConfigured()
      ? [
          AzureADProvider({
            id: "microsoft",
            name: "Microsoft",
            clientId: process.env.MICROSOFT_CLIENT_ID!,
            clientSecret: process.env.MICROSOFT_CLIENT_SECRET!,
            tenantId: microsoftLookupTenantId(),
            allowDangerousEmailAccountLinking: true,
            authorization: {
              params: {
                scope: "openid profile email User.Read",
              },
            },
          }),
        ]
      : []),
    ...(googleAuthConfigured()
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            allowDangerousEmailAccountLinking: true,
          }),
          CredentialsProvider({
            id: "google-id-token",
            name: "Google Identity",
            credentials: {
              idToken: { label: "ID token", type: "text" },
            },
            async authorize(credentials) {
              const { authorizeGoogleIdToken } = await import(
                "@/lib/auth/google-id-token-authorize"
              );
              return authorizeGoogleIdToken(credentials?.idToken);
            },
          }),
        ]
      : []),
    ...(passwordLoginEnabled()
      ? [
          CredentialsProvider({
            id: "credentials",
            name: "Email and password",
            credentials: {
              email: { label: "Email", type: "email" },
              password: { label: "Password", type: "password" },
            },
            async authorize(credentials) {
              const email = credentials?.email?.trim();
              const password = credentials?.password;
              if (!email || !password) return null;
              if (!isDatabaseConfigured()) return null;
              if (!checkLoginRateLimit({ email })) {
                throw new Error("Too many sign-in attempts. Try again in a few minutes.");
              }
              const found = await withAuthDatabaseFallback(
                () => getUserWithPasswordByEmail(email),
                null
              );
              if (!found?.passwordHash) return null;
              const tenantId = found.tenantId;
              if (!verifyPassword(password, found.passwordHash)) return null;
              clearLoginRateLimit(email);
              const { user } = found;
              await withTenantContext(tenantId, () =>
                ensureTenant(tenantMetaForId(tenantId))
              );
              return {
                id: user.id,
                email: user.email,
                name: user.fullName,
                tenantId,
                role: user.role,
                productKind: found.productKind,
                idePlan: found.idePlan,
              };
            },
          }),
          CredentialsProvider({
            id: "signup-login",
            name: "Post-verify signup login",
            credentials: {
              token: { label: "Token", type: "text" },
            },
            async authorize(credentials) {
              const token = credentials?.token?.trim();
              if (!token || !isDatabaseConfigured()) return null;
              if (!checkLoginRateLimit({ email: `signup-token:${token.slice(0, 16)}` })) {
                throw new Error("Too many sign-in attempts. Try again in a few minutes.");
              }
              const { consumeSignupLoginToken } = await import("@/lib/ide/pending-signup");
              const user = await withAuthDatabaseFallback(
                () => consumeSignupLoginToken(token),
                null
              );
              if (!user) return null;
              await withTenantContext(user.tenantId, () =>
                ensureTenant(tenantMetaForId(user.tenantId))
              );
              return {
                id: user.id,
                email: user.email,
                name: user.name,
                tenantId: user.tenantId,
                role: user.role,
                productKind: user.productKind,
                idePlan: user.idePlan,
              };
            },
          }),
        ]
      : []),
    ...(demoLoginEnabled()
      ? [
          CredentialsProvider({
            id: "demo",
            name: "Demo persona",
            credentials: {
              userId: { label: "User ID", type: "text" },
            },
            async authorize(credentials) {
              const userId = credentials?.userId?.trim();
              // Never accept arbitrary DB user IDs — allowlist seed personas only.
              if (!userId || !isDemoSeedUserId(userId)) return null;

              let user: User | null = null;
              if (isDatabaseConfigured()) {
                user = await withAuthDatabaseFallback(
                  () => resolveUserById(userId),
                  null
                );
              }
              if (!user && !strictDataSecurityEnabled()) {
                user = resolveDemoSeedUser(userId);
              }
              if (!user?.tenantId) return null;

              const tenantId = user.tenantId;
              if (isDatabaseConfigured()) {
                await withAuthDatabaseFallback(
                  () =>
                    withTenantContext(tenantId, () =>
                      ensureTenant(tenantMetaForId(tenantId))
                    ),
                  undefined
                );
              }
              // Platform demo personas are always enterprise — do not depend on a
              // DB profile load (seed-only / RLS miss would otherwise leave
              // productKind unset and bounce back to Lookup login).
              return {
                id: user.id,
                email: user.email,
                name: user.fullName,
                tenantId,
                role: user.role,
                productKind: "enterprise",
              };
            },
          }),
        ]
      : []),
  ],
  session: { strategy: "jwt", maxAge: sessionMaxAgeSeconds() },
  pages: { signIn: "/login" },
  secret: getAuthSecret(),
  useSecureCookies: secureSessionCookiesEnabled(),
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === "azure-ad") {
        if (!isDatabaseConfigured()) {
          return "/login?error=DatabaseRequired";
        }
        const email = user.email?.trim();
        if (!email) return "/login?error=AccessDenied";
        const platformUser = await withAuthDatabaseFallback(
          () => resolveUserByEmail(email),
          null
        );
        if (!platformUser?.tenantId) {
          return "/login?error=NotProvisioned";
        }
        const tenantId = platformUser.tenantId;
        await withTenantContext(tenantId, () => ensureTenant(tenantMetaForId(tenantId)));
        return true;
      }

      if (isLookupSocialProvider(account?.provider)) {
        return lookupSocialSignInGate({
          provider: account.provider,
          email: user.email,
          resolveUserByEmail,
        });
      }

      return true;
    },
    async jwt({ token, user, account, trigger, session }) {
      if (trigger === "update") {
        if (session && typeof session === "object" && "name" in session) {
          const name = (session as { name?: string }).name;
          if (name) token.name = name;
        }
        // Refresh productKind / plan on session.update() so Lookup gates stop flashing.
        if (token.userId) {
          return attachProfileToToken(token);
        }
      }
      if (
        (account?.provider === "demo" ||
          account?.provider === "credentials" ||
          account?.provider === "signup-login" ||
          account?.provider === "google-id-token") &&
        user
      ) {
        const authedUser = user as {
          tenantId?: string;
          role?: Role;
          id?: string;
          productKind?: string;
          idePlan?: string | null;
        };
        token.userId = authedUser.id;
        token.role = authedUser.role;
        token.tenantId = authedUser.tenantId;
        // Stamp productKind from authorize() so middleware/login routing work even
        // if the follow-up profile load fails under RLS.
        if (authedUser.productKind) token.productKind = authedUser.productKind;
        if (authedUser.idePlan != null) token.idePlan = normalizeIdePlan(authedUser.idePlan);
        return attachProfileToToken(token);
      }
      if (account?.provider === "azure-ad" && user?.email) {
        const platformUser = await withAuthDatabaseFallback(
          () => resolveUserByEmail(user.email!),
          null
        );
        if (platformUser?.tenantId) {
          token.userId = platformUser.id;
          token.role = platformUser.role;
          token.tenantId = platformUser.tenantId;
        }
        return attachProfileToToken(token);
      }
      if (isLookupSocialProvider(account?.provider) && user?.email) {
        return attachProfileToToken(
          await attachLookupSocialJwt({
            provider: account.provider,
            email: user.email,
            name: user.name,
            token,
            resolveUserByEmail,
            resolveUserById,
          })
        );
      }
      if (token.userId && token.tenantId) {
        return attachProfileToToken(token);
      }
      const email = token.email ?? user?.email;
      if (email) {
        const platformUser = await withAuthDatabaseFallback(
          () => resolveUserByEmail(email),
          null
        );
        if (platformUser?.tenantId) {
          token.userId = platformUser.id;
          token.role = platformUser.role;
          token.tenantId = platformUser.tenantId;
        }
      }
      return attachProfileToToken(token);
    },
    async session({ session, token }) {
      // Always attach Lookup claims from the JWT — do not gate on session.user,
      // or client history loads never see userId and stay empty.
      session.userId =
        (token.userId as string | undefined) ||
        (typeof token.sub === "string" && token.sub ? token.sub : undefined);
      session.role = token.role as Role | undefined;
      session.tenantId = token.tenantId as string | undefined;
      session.productKind = token.productKind as string | undefined;
      session.idePlan = token.idePlan as IdePlan | undefined;
      session.emailVerified = token.emailVerified as boolean | undefined;
      if (session.user) {
        session.user.email = session.user.email ?? undefined;
        if (typeof token.name === "string") {
          session.user.name = token.name;
        }
      }
      return session;
    },
  },
};
