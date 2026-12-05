import { getDb } from "@/lib/db/transaction-context";
import { withAuthLookupContext } from "@/lib/db/tenant-context";
import { isLookupAccountVerified } from "@/lib/auth/account-verification";
import { normalizeIdePlan, type IdePlan } from "@/lib/ide/plans";
import type { Role } from "@/lib/types";

export interface SessionProfile {
  productKind: string;
  idePlan: IdePlan;
  emailVerified: boolean;
  canAccessDemoLogin: boolean;
  canPublishBlog: boolean;
  role: Role;
  tenantId: string;
}

export async function loadSessionProfile(userId: string): Promise<SessionProfile | null> {
  return withAuthLookupContext(userId, async () => {
    const row = await getDb().user.findFirst({
      where: { id: userId },
      select: {
        role: true,
        tenantId: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
        canAccessDemoLogin: true,
        canPublishBlog: true,
        tenant: { select: { productKind: true, idePlan: true } },
      },
    });
    if (!row?.tenant) return null;
    return {
      productKind: row.tenant.productKind,
      idePlan: normalizeIdePlan(row.tenant.idePlan),
      // Session field name is historical — true when email OR phone is verified.
      emailVerified: isLookupAccountVerified(row),
      canAccessDemoLogin: row.canAccessDemoLogin === true,
      canPublishBlog: row.canPublishBlog === true,
      role: row.role as Role,
      tenantId: row.tenantId,
    };
  });
}
