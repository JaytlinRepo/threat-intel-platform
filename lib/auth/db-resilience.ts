import { isDatabaseConfigured } from "@/lib/db/config";
import { strictDataSecurityEnabled } from "@/lib/security/production-hardening";

/** Demo/offline auth fallback when DATABASE_URL is set but Postgres is unreachable. */
export function allowAuthDatabaseFallback(): boolean {
  return !strictDataSecurityEnabled();
}

export async function withAuthDatabaseFallback<T>(
  operation: () => Promise<T>,
  fallback: T
): Promise<T> {
  if (!isDatabaseConfigured()) return fallback;
  try {
    return await operation();
  } catch (error) {
    if (!allowAuthDatabaseFallback()) throw error;
    const detail = error instanceof Error ? error.message : String(error);
    console.warn(
      `[auth] Database unavailable; continuing with offline fallback. (${detail})`
    );
    return fallback;
  }
}
