"use server";

import { can } from "@/lib/rbac";
import { resolvePersistenceContext } from "@/lib/auth/resolve-tenant";
import { tenantMetaForId, isPersistenceEnabled } from "@/lib/persistence/config";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import { updateUserPermissions } from "@/lib/persistence/repositories/users";
import type { Role, User } from "@/lib/types";

export async function setUserPermissionsAction(input: {
  actorId: string;
  actorRole: Role;
  userId: string;
  patch: Partial<Pick<User, "canRead" | "canEdit" | "canSubmitIndicators">>;
}): Promise<User | null> {
  if (!can(input.actorRole, "user.manage")) {
    throw new Error("Permission denied");
  }
  if (!isPersistenceEnabled()) return null;

  const ctx = await resolvePersistenceContext({ actorId: input.actorId });
  await ensureTenant(tenantMetaForId(ctx.tenantId));
  return updateUserPermissions(ctx, input.userId, input.patch);
}
