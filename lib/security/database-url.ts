import { strictDataSecurityEnabled } from "./production-hardening";

/** Reject unsafe Postgres URLs in production-hardened deploys (NIST SC-8). */
export function assertDatabaseUrlSecurity(): void {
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
