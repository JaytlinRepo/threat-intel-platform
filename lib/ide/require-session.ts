// Shared session resolver for Lookup research surfaces.

import { getServerSession } from "next-auth";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { authOptions } from "@/lib/auth/options";
import { getIdeTenantContext } from "@/lib/ide/usage";

/** Freemium Lookup only (`analyst_ide`). */
export async function requireIdeSession() {
  const resolved = await resolveLookupCapableSession();
  if (resolved.ctx.productKind !== "analyst_ide") {
    throw new Error("Lookup account required");
  }
  return resolved;
}

/**
 * Freemium Lookup or enterprise Workbench Lookup — personal research tools
 * (Feed library, Skills) that must never cross productKinds or merge accounts.
 */
export async function requireLookupResearchSession() {
  return resolveLookupCapableSession();
}

async function resolveLookupCapableSession() {
  const full = await getSessionAuth();
  if (full) {
    const ctx = await getIdeTenantContext(full.userId);
    if (!ctx || (ctx.productKind !== "analyst_ide" && ctx.productKind !== "enterprise")) {
      throw new Error("Lookup research account required");
    }
    return { session: full, ctx };
  }

  const raw = await getServerSession(authOptions);
  if (!raw?.userId) throw new Error("Sign in required");
  const ctx = await getIdeTenantContext(raw.userId);
  if (!ctx || (ctx.productKind !== "analyst_ide" && ctx.productKind !== "enterprise")) {
    throw new Error("Lookup research account required");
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
