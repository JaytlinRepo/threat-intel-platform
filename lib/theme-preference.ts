import { getDb } from "@/lib/db/transaction-context";
import { withAuthLookupContext, withTenantContext } from "@/lib/db/tenant-context";
import { parseTheme, type Theme } from "@/lib/theme";

export async function getUserPreferredTheme(userId: string): Promise<Theme | null> {
  return withAuthLookupContext(userId, async () => {
    const row = await getDb().user.findFirst({
      where: { id: userId },
      select: { preferredTheme: true },
    });
    return parseTheme(row?.preferredTheme);
  });
}

export async function updateUserPreferredTheme(
  tenantId: string,
  userId: string,
  theme: Theme
): Promise<void> {
  await withTenantContext(tenantId, async () => {
    const existing = await getDb().user.findFirst({
      where: { id: userId, tenantId },
      select: { id: true },
    });
    if (!existing) throw new Error("Account not found");

    await getDb().user.update({
      where: { id: userId },
      data: { preferredTheme: theme },
    });
  });
}
