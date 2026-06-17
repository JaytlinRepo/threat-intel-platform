// Prisma client singleton — Phase B persistence entry point.
// Production DATABASE_URL points at Azure Database for PostgreSQL Flexible Server.
// Local dev uses Docker Postgres; see docs/phase-b.md. Not used by the UI yet.

import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/** True when DATABASE_URL is set and persistence layer should be used. */
export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}
