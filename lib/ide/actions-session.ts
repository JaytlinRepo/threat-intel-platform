/** Shared session guard for the `lib/ide/*-actions.ts` server action modules. */

import { getServerSession } from "next-auth";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { authOptions } from "@/lib/auth/options";
import { getIdeTenantContext } from "./usage";

export async function requireIdeSession() {
  // Prefer a full JWT, but recover tenant/role from the DB when the cookie is
  // missing those claims — otherwise history/lookups fail while the UI looks signed in.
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
