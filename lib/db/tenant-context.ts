import { Prisma } from "@prisma/client";
import { prisma } from "./client";
import { assertStrictRlsActive } from "./rls-guard";
import {
  getActiveDbClient,
  withTransactionClient,
} from "./transaction-context";

/** Run queries with Postgres RLS tenant context (app.tenant_id). */
export async function withTenantContext<T>(
  tenantId: string,
  fn: () => Promise<T>
): Promise<T> {
  const existing = getActiveDbClient();
  if (existing) {
    // Refuse to run tenant-scoped queries unless strict RLS is proven active —
    // the base policy fails OPEN, so isolation depends on the strict migration
    // having run. Memoized: one pg_class lookup per isolate.
    await assertStrictRlsActive(existing);
    await existing.$executeRaw(
      Prisma.sql`SELECT set_config('app.tenant_id', ${tenantId}, true)`
    );
    return fn();
  }
  return prisma.$transaction(async (tx) => {
    await assertStrictRlsActive(tx);
    await tx.$executeRaw(
      Prisma.sql`SELECT set_config('app.tenant_id', ${tenantId}, true)`
    );
    return withTransactionClient(tx, fn);
  });
}

/** Resolve a user's tenant before app.tenant_id is known (strict RLS on User). */
export async function withAuthLookupContext<T>(
  userId: string,
  fn: () => Promise<T>
): Promise<T> {
  const existing = getActiveDbClient();
  if (existing) {
    await existing.$executeRaw(
      Prisma.sql`SELECT set_config('app.auth_user_id', ${userId}, true)`
    );
    return fn();
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw(
      Prisma.sql`SELECT set_config('app.auth_user_id', ${userId}, true)`
    );
    return withTransactionClient(tx, fn);
  });
}

/** Entra / email login before tenant is known (strict RLS on User). */
export async function withAuthEmailContext<T>(
  email: string,
  fn: () => Promise<T>
): Promise<T> {
  const existing = getActiveDbClient();
  if (existing) {
    await existing.$executeRaw(
      Prisma.sql`SELECT set_config('app.auth_email', ${email}, true)`
    );
    return fn();
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw(
      Prisma.sql`SELECT set_config('app.auth_email', ${email}, true)`
    );
    return withTransactionClient(tx, fn);
  });
}

/** Signup duplicate check before tenant is known (strict RLS on User). */
export async function withAuthPhoneContext<T>(
  phone: string,
  fn: () => Promise<T>
): Promise<T> {
  const existing = getActiveDbClient();
  if (existing) {
    await existing.$executeRaw(
      Prisma.sql`SELECT set_config('app.auth_phone', ${phone}, true)`
    );
    return fn();
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw(
      Prisma.sql`SELECT set_config('app.auth_phone', ${phone}, true)`
    );
    return withTransactionClient(tx, fn);
  });
}

/** Bearer API key lookup before tenant is known (strict RLS on PersonalApiKey). */
export async function withAuthApiKeyHashContext<T>(
  secretHash: string,
  fn: () => Promise<T>
): Promise<T> {
  const existing = getActiveDbClient();
  if (existing) {
    await existing.$executeRaw(
      Prisma.sql`SELECT set_config('app.auth_api_key_hash', ${secretHash}, true)`
    );
    return fn();
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw(
      Prisma.sql`SELECT set_config('app.auth_api_key_hash', ${secretHash}, true)`
    );
    return withTransactionClient(tx, fn);
  });
}

/** OAuth access-token lookup before tenant is known (strict RLS on OAuthAccessToken). */
export async function withAuthOAuthTokenHashContext<T>(
  tokenHash: string,
  fn: () => Promise<T>
): Promise<T> {
  const existing = getActiveDbClient();
  if (existing) {
    await existing.$executeRaw(
      Prisma.sql`SELECT set_config('app.auth_oauth_token_hash', ${tokenHash}, true)`
    );
    return fn();
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw(
      Prisma.sql`SELECT set_config('app.auth_oauth_token_hash', ${tokenHash}, true)`
    );
    return withTransactionClient(tx, fn);
  });
}

/**
 * OAuth grant-material lookup before tenant is known — used at the token
 * endpoint for both authorization codes and refresh tokens (each hashed).
 */
export async function withAuthOAuthGrantHashContext<T>(
  grantHash: string,
  fn: () => Promise<T>
): Promise<T> {
  const existing = getActiveDbClient();
  if (existing) {
    await existing.$executeRaw(
      Prisma.sql`SELECT set_config('app.auth_oauth_grant_hash', ${grantHash}, true)`
    );
    return fn();
  }
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw(
      Prisma.sql`SELECT set_config('app.auth_oauth_grant_hash', ${grantHash}, true)`
    );
    return withTransactionClient(tx, fn);
  });
}
