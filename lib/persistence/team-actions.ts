"use server";

import { can } from "@/lib/rbac";
import { defaultTenantId, isPersistenceEnabled } from "@/lib/persistence/config";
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

  await ensureTenant();
  return updateUserPermissions(
    { tenantId: defaultTenantId(), actorId: input.actorId },
    input.userId,
    input.patch
  );
}
