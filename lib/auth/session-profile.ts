import { getDb } from "@/lib/db/transaction-context";
import { withAuthLookupContext } from "@/lib/db/tenant-context";
import { normalizeIdePlan, type IdePlan } from "@/lib/ide/plans";

export interface SessionProfile {
  productKind: string;
  idePlan: IdePlan;
  emailVerified: boolean;
}

export async function loadSessionProfile(userId: string): Promise<SessionProfile | null> {
  return withAuthLookupContext(userId, async () => {
    const row = await getDb().user.findFirst({
      where: { id: userId },
      select: {
        emailVerifiedAt: true,
        tenant: { select: { productKind: true, idePlan: true } },
      },
    });
    if (!row?.tenant) return null;
    return {
      productKind: row.tenant.productKind,
      idePlan: normalizeIdePlan(row.tenant.idePlan),
      emailVerified: Boolean(row.emailVerifiedAt),
    };
  });
}
