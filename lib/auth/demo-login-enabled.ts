/**
 * Demo persona login access.
 *
 * - DEMO_LOGIN_ENABLED=1 → public Demo access on /login (local/dev).
 * - DEMO_LOGIN_USER_FLAGS=1 → prod-safe path: only users with
 *   User.canAccessDemoLogin may switch into Priya/Kira via avatar or /login?demo=1.
 * - Unset / any other value → public demo off (fail closed).
 * - FEDRAMP_MODE always disables demos.
 */
import { fedrampModeEnabled } from "@/lib/security/fedramp-mode";

/** Public /login Demo access (Priya button for everyone). */
export function demoLoginEnabled(): boolean {
  if (fedrampModeEnabled()) return false;
  return process.env.DEMO_LOGIN_ENABLED === "1";
}

/** Register the NextAuth `demo` credentials provider (authorize still gates). */
export function demoLoginProviderEnabled(): boolean {
  if (fedrampModeEnabled()) return false;
  return demoLoginEnabled() || process.env.DEMO_LOGIN_USER_FLAGS === "1";
}

/** Master switch for the per-user demo flag path on production. */
export function demoLoginUserFlagsEnabled(): boolean {
  if (fedrampModeEnabled()) return false;
  return process.env.DEMO_LOGIN_USER_FLAGS === "1";
}

export function userMayUseDemoLogin(canAccessDemoLogin: boolean | null | undefined): boolean {
  if (demoLoginEnabled()) return true;
  return demoLoginUserFlagsEnabled() && canAccessDemoLogin === true;
}
