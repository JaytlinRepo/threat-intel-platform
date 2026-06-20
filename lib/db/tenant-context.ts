import { Prisma, type PrismaClient } from "@prisma/client";
import { prisma } from "./client";

type Tx = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

/** Run queries with Postgres RLS tenant context (app.tenant_id). */
export async function withTenantContext<T>(
  tenantId: string,
  fn: (tx: Tx) => Promise<T>
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw(
      Prisma.sql`SELECT set_config('app.tenant_id', ${tenantId}, true)`
    );
    return fn(tx);
  });
}

/** Resolve a user's tenant before app.tenant_id is known (strict RLS on User). */
export async function withAuthLookupContext<T>(
  userId: string,
  fn: () => Promise<T>
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw(
      Prisma.sql`SELECT set_config('app.auth_user_id', ${userId}, true)`
    );
    return fn();
  });
}
