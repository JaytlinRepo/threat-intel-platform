import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { isPlatformOperatorEmail } from "@/lib/platform-operator";
import { prisma } from "@/lib/db/client";
import { defaultTenantId, isPersistenceEnabled } from "@/lib/persistence/config";
import { seedUsers } from "@/lib/seed";

async function emailForUserId(userId: string): Promise<string | null> {
  if (isPersistenceEnabled()) {
    const row = await prisma.user.findFirst({
      where: { id: userId, tenantId: defaultTenantId() },
      select: { email: true },
    });
    return row?.email ?? null;
  }
  return seedUsers.find((u) => u.id === userId)?.email ?? null;
}

/** Resolve the signed-in user's email from session or a trusted user id lookup. */
export async function resolveAuthenticatedEmail(
  userId?: string
): Promise<string | null> {
  const session = await getServerSession(authOptions);
  if (session?.user?.email) return session.user.email;

  if (!userId) return null;
  return emailForUserId(userId);
}

export async function isAuthenticatedPlatformOperator(
  userId?: string
): Promise<boolean> {
  const session = await getServerSession(authOptions);
  if (session?.user?.email) {
    return isPlatformOperatorEmail(session.user.email);
  }

  // Demo persona login has no server session — deny operator UI unless explicitly
  // enabled for local/staging (never on customer-facing production).
  if (process.env.PLATFORM_OPERATOR_ALLOW_DEMO !== "1" || !userId) {
    return false;
  }

  const email = await emailForUserId(userId);
  return isPlatformOperatorEmail(email);
}

export async function requirePlatformOperator(userId?: string): Promise<void> {
  if (!(await isAuthenticatedPlatformOperator(userId))) {
    throw new Error("Permission denied");
  }
}
