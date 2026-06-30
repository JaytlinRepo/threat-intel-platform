/** Webpack replacement for `@prisma/client` on Cloudflare Worker builds (no query engine WASM). */

export class PrismaClient {
  constructor() {
    throw new Error(
      "Prisma is not available on Cloudflare Workers. Deploy the API tier to Azure or set PERSISTENCE_API_URL."
    );
  }
}

export const Prisma = {
  sql: () => {
    throw new Error("Prisma SQL is not available on Cloudflare Workers.");
  },
  join: () => {
    throw new Error("Prisma SQL is not available on Cloudflare Workers.");
  },
  empty: "",
};

export type Prisma = typeof Prisma;
