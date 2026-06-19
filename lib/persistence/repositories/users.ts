import { prisma } from "@/lib/db/client";
import type { User } from "@/lib/types";
import { toUser, userUpdateData } from "../mappers";
import type { TenantContext } from "../types";

export async function updateUserProfile(
  ctx: TenantContext,
  userId: string,
  patch: Pick<Partial<User>, "fullName" | "positionTitle">
): Promise<User | null> {
  const existing = await prisma.user.findFirst({
    where: { id: userId, tenantId: ctx.tenantId },
  });
  if (!existing) return null;

  const updated = await prisma.user.update({
    where: { id: userId },
    data: userUpdateData({
      fullName: patch.fullName ?? existing.fullName,
      positionTitle: patch.positionTitle ?? existing.positionTitle ?? undefined,
    }),
  });
  return toUser(updated);
}
