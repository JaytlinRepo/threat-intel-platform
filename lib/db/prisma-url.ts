/**
 * Cap Prisma's Postgres pool so one app replica cannot exhaust Azure
 * Flexible Server max_connections (B1ms is 50, and Node often reports
 * host CPUs — Prisma's default is num_cpus * 2 + 1).
 */

export const DEFAULT_PRISMA_CONNECTION_LIMIT = 5;
export const DEFAULT_PRISMA_POOL_TIMEOUT_SECONDS = 10;

function envPositiveInt(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) return fallback;
  return value;
}

function hasQueryParam(url: string, key: string): boolean {
  return new RegExp(`[?&]${key}=`, "i").test(url);
}

function appendQueryParam(url: string, key: string, value: string): string {
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}${key}=${value}`;
}

/** Append pool params when missing. Does not override explicit URL values. */
export function withPrismaPoolParams(databaseUrl: string): string {
  let url = databaseUrl.trim();
  if (!url) return databaseUrl;

  if (!hasQueryParam(url, "connection_limit")) {
    url = appendQueryParam(
      url,
      "connection_limit",
      String(envPositiveInt("PRISMA_CONNECTION_LIMIT", DEFAULT_PRISMA_CONNECTION_LIMIT))
    );
  }
  if (!hasQueryParam(url, "pool_timeout")) {
    url = appendQueryParam(
      url,
      "pool_timeout",
      String(
        envPositiveInt("PRISMA_POOL_TIMEOUT", DEFAULT_PRISMA_POOL_TIMEOUT_SECONDS)
      )
    );
  }
  return url;
}
