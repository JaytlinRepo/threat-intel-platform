import { prisma } from "@/lib/db/client";
import { defaultTenantId } from "@/lib/persistence/config";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import { toUser } from "@/lib/persistence/mappers";
import type { Role, User } from "@/lib/types";
import type { NextAuthOptions } from "next-auth";
import AzureADProvider from "next-auth/providers/azure-ad";
import { entraAuthConfigured } from "./entra-configured";

async function resolveUserByEmail(email: string): Promise<User | null> {
  await ensureTenant();
  const tenantId = defaultTenantId();
  const row = await prisma.user.findFirst({
    where: { tenantId, email: { equals: email, mode: "insensitive" } },
  });
  return row ? toUser(row) : null;
}

export const authOptions: NextAuthOptions = {
  providers: entraAuthConfigured()
    ? [
        AzureADProvider({
          clientId: process.env.ENTRA_CLIENT_ID!,
          clientSecret: process.env.ENTRA_CLIENT_SECRET!,
          tenantId: process.env.ENTRA_TENANT_ID!,
        }),
      ]
    : [],
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  callbacks: {
    async jwt({ token, user, account }) {
      if (account && user?.email) {
        const platformUser = await resolveUserByEmail(user.email);
        if (platformUser) {
          token.userId = platformUser.id;
          token.role = platformUser.role;
          token.tenantId = defaultTenantId();
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.email = session.user.email ?? undefined;
        session.userId = token.userId as string | undefined;
        session.role = token.role as Role | undefined;
        session.tenantId = token.tenantId as string | undefined;
      }
      return session;
    },
  },
  secret: process.env.AUTH_SECRET,
};
