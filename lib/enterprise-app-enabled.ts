/**
 * Enterprise platform surfaces (/home, /workbench, …).
 * Off unless explicitly enabled — Lookup is the public product today.
 * Demo seed personas may still enter when DEMO_LOGIN_USER_FLAGS grants access.
 */
import { isDemoSeedUserId } from "@/lib/auth/resolve-demo-user";

export function enterpriseAppEnabled(): boolean {
  return process.env.ENTERPRISE_APP_ENABLED === "1";
}

/** True when enterprise UI routes are allowed for this authenticated user. */
export function enterpriseUiAllowedForUser(userId: string | null | undefined): boolean {
  if (enterpriseAppEnabled()) return true;
  return Boolean(userId && isDemoSeedUserId(userId));
}
