import type { PrismaClient } from "@prisma/client";

export type DbClient = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

export function getActiveDbClient(): DbClient | undefined {
  return undefined;
}

export function getDb(): DbClient {
  throw new Error("Database access is disabled on Cloudflare Workers.");
}

export async function withTransactionClient<T>(
  _tx: DbClient,
  fn: () => Promise<T>
): Promise<T> {
  return fn();
}

export async function runInTransaction<T>(
  _fn: (db: DbClient) => Promise<T>
): Promise<T> {
  throw new Error("Database access is disabled on Cloudflare Workers.");
}
