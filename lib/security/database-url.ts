import { strictDataSecurityEnabled } from "./production-hardening";

const DEV_POSTGRES_HOSTS = new Set([
  "intellescope-pg-dev.postgres.database.azure.com",
  "intellescope-pg-io-dev.postgres.database.azure.com",
]);

const PROD_POSTGRES_HOSTS = new Set([
  "intellescope-pg-platform.postgres.database.azure.com",
  "intellescope-pg-io-platform.postgres.database.azure.com",
]);

function databaseHostname(url: string): string | null {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

/** Block production Postgres and stray routing during locked local dev. */
export function assertLocalDevDatabaseHost(): void {
  if (process.env.LOCAL_DEV_DATABASE_LOCKED !== "1") return;
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return;

  const host = databaseHostname(url);
  if (host && PROD_POSTGRES_HOSTS.has(host)) {
    throw new Error(
      "Local dev is locked to the shared dev database — production Postgres is not allowed."
    );
  }
  if (
    host &&
    !DEV_POSTGRES_HOSTS.has(host) &&
    host !== "localhost" &&
    host !== "127.0.0.1"
  ) {
    throw new Error(
      `Local dev is locked to company/shared Azure Dev Postgres — got ${host}.`
    );
  }
}

/** Reject unsafe Postgres URLs in production-hardened deploys (NIST SC-8). */
export function assertDatabaseUrlSecurity(): void {
  assertLocalDevDatabaseHost();
  if (!strictDataSecurityEnabled()) return;
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("DATABASE_URL is not a valid URL");
  }

  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error("DATABASE_URL must use the postgresql:// scheme");
  }

  const ssl = parsed.searchParams.get("sslmode")?.toLowerCase();
  if (ssl === "disable" || ssl === "allow" || ssl === "prefer") {
    throw new Error(
      "DATABASE_URL must use sslmode=require (or verify-full) when production data security is enabled"
    );
  }
}
