// Shared Lookup (analyst_ide) session resolver for server actions. Not a
// "use server" module, so it can be imported by multiple action files.

import { getServerSession } from "next-auth";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { authOptions } from "@/lib/auth/options";
import { getIdeTenantContext } from "@/lib/ide/usage";

export async function requireIdeSession() {
  const full = await getSessionAuth();
  if (full) {
    const ctx = await getIdeTenantContext(full.userId);
    if (!ctx || ctx.productKind !== "analyst_ide") {
      throw new Error("Lookup account required");
    }
    return { session: full, ctx };
  }

  const raw = await getServerSession(authOptions);
  if (!raw?.userId) throw new Error("Sign in required");
  const ctx = await getIdeTenantContext(raw.userId);
  if (!ctx || ctx.productKind !== "analyst_ide") {
    throw new Error("Lookup account required");
  }
  return {
    session: {
      userId: raw.userId,
      tenantId: raw.tenantId ?? ctx.tenantId,
      role: raw.role ?? ("user" as const),
    },
    ctx,
  };
}
