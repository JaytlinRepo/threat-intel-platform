// Password reads/writes for local sign-in. Kept out of the domain User type so
// the hash never crosses into the client store.

import { getDb } from "@/lib/db/transaction-context";
import { withAuthEmailContext, withTenantContext } from "@/lib/db/tenant-context";
import { toUser } from "@/lib/persistence/mappers";
import { hashPassword } from "./password";
import type { User } from "@/lib/types";

export interface UserWithPassword {
  user: User;
  tenantId: string;
  passwordHash: string | null;
  productKind: string;
  idePlan: string | null;
  accountVerified: boolean;
}

/** Look up a single user + password hash by email (pre-tenant RLS context). */
export async function getUserWithPasswordByEmail(
  email: string
): Promise<UserWithPassword | null> {
  const normalized = email.trim();
  return withAuthEmailContext(normalized, async () => {
    const rows = await getDb().user.findMany({
      where: { email: { equals: normalized, mode: "insensitive" } },
      orderBy: { tenantId: "asc" },
      include: { tenant: { select: { productKind: true, idePlan: true } } },
    });
    if (rows.length !== 1) return null;
    const row = rows[0]!;
    return {
      user: toUser(row),
      tenantId: row.tenantId,
      passwordHash: row.passwordHash ?? null,
      productKind: row.tenant.productKind,
      idePlan: row.tenant.idePlan,
      accountVerified: Boolean(row.emailVerifiedAt || row.phoneVerifiedAt),
    };
  });
}

/** Set (or clear) a user's password. Requires the user's tenant for RLS writes. */
export async function setUserPassword(
  tenantId: string,
  userId: string,
  plainPassword: string
): Promise<void> {
  await setUserPasswordHash(tenantId, userId, hashPassword(plainPassword));
}

export async function setUserPasswordHash(
  tenantId: string,
  userId: string,
  passwordHash: string
): Promise<void> {
  await withTenantContext(tenantId, async () => {
    await getDb().user.update({
      where: { id: userId },
      data: { passwordHash },
    });
  });
}

export async function hasPassword(tenantId: string, userId: string): Promise<boolean> {
  return withTenantContext(tenantId, async () => {
    const row = await getDb().user.findFirst({
      where: { id: userId },
      select: { passwordHash: true },
    });
    return Boolean(row?.passwordHash);
  });
}
