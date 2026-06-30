/** Cloudflare Worker build — no Prisma/pg in the edge bundle. */

export { isDatabaseConfigured } from "./config";

export function getPrismaClient(): never {
  throw new Error(
    "Database access is disabled on Cloudflare Workers. Use PERSISTENCE_API_URL or deploy to Azure App Service."
  );
}

export const prisma = new Proxy(
  {},
  {
    get() {
      throw new Error(
        "Database access is disabled on Cloudflare Workers. Use PERSISTENCE_API_URL or deploy to Azure App Service."
      );
    },
  }
);
