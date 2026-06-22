import { AsyncLocalStorage } from "async_hooks";
import type { PrismaClient } from "@prisma/client";
import { getPrismaClient } from "./client";

/** Prisma client or interactive transaction handle — used for RLS-scoped queries. */
export type DbClient = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

const txStore = new AsyncLocalStorage<DbClient>();

export function getActiveDbClient(): DbClient | undefined {
  return txStore.getStore();
}

/** Prefer the active transaction client so Postgres session vars apply to every query. */
export function getDb(): DbClient {
  return txStore.getStore() ?? getPrismaClient();
}

export async function withTransactionClient<T>(
  tx: DbClient,
  fn: () => Promise<T>
): Promise<T> {
  return txStore.run(tx, fn);
}

/** Reuse the outer transaction when already inside `withTenantContext`. */
export async function runInTransaction<T>(
  fn: (db: DbClient) => Promise<T>
): Promise<T> {
  const existing = txStore.getStore();
  if (existing) return fn(existing);
  return getPrismaClient().$transaction((tx) => fn(tx));
}
