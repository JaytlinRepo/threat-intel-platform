import { getDb } from "@/lib/db/transaction-context";
import type { Disposition } from "@/lib/types";
import { dispositionCreateData } from "../mappers";
import type { TenantContext } from "../types";

export async function createDisposition(
  ctx: TenantContext,
  disposition: Disposition
): Promise<void> {
  await getDb().disposition.create({
    data: dispositionCreateData(ctx.tenantId, disposition),
  });
}
