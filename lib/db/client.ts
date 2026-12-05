// Prisma client — Node.js singleton locally; per-request driver adapter on Cloudflare Workers.
// See https://opennext.js.org/cloudflare/howtos/db#prisma-orm

import { PrismaClient } from "@prisma/client";
import { assertDatabaseUrlSecurity } from "@/lib/security/database-url";
import { withPrismaPoolParams } from "@/lib/db/prisma-url";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** Set by OpenNext on the Worker; absent in `next dev` and CLI scripts. */
function isCloudflareWorkerRuntime(): boolean {
  return Boolean(process.env.OPEN_NEXT_ORIGIN);
}

function createPrismaClient(): PrismaClient {
  const url = process.env.DATABASE_URL?.trim();
  assertDatabaseUrlSecurity();
  const pooledUrl = url ? withPrismaPoolParams(url) : undefined;
  if (isCloudflareWorkerRuntime() && pooledUrl) {
    // Lazy require keeps pg out of the browser bundle.
    const { PrismaPg } = require("@prisma/adapter-pg") as typeof import("@prisma/adapter-pg");
    const adapter = new PrismaPg({ connectionString: pooledUrl, maxUses: 1 });
    return new PrismaClient({ adapter });
  }
  if (pooledUrl) {
    return new PrismaClient({
      datasources: { db: { url: pooledUrl } },
    });
  }
  return new PrismaClient();
}

function getWorkerPrismaClient(): PrismaClient {
  if (!getWorkerPrismaClient.cached) {
    const { cache } = require("react") as typeof import("react");
    getWorkerPrismaClient.cached = cache(() => createPrismaClient());
  }
  return getWorkerPrismaClient.cached();
}
getWorkerPrismaClient.cached = null as (() => PrismaClient) | null;

export function getPrismaClient(): PrismaClient {
  if (isCloudflareWorkerRuntime()) {
    return getWorkerPrismaClient();
  }
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }
  return globalForPrisma.prisma;
}

export { isDatabaseConfigured } from "./config";

/** Back-compat — delegates to the runtime-appropriate client. */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrismaClient();
    const value = client[prop as keyof PrismaClient];
    return typeof value === "function"
      ? (value as (...args: unknown[]) => unknown).bind(client)
      : value;
  },
});
