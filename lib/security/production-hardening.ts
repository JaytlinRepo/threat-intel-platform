import { isDatabaseConfigured } from "@/lib/db/config";
import { fedrampModeEnabled } from "./fedramp-mode";

/**
 * Stricter data-security controls for production / regulated deployments.
 * Demo local dev stays permissive unless FEDRAMP_MODE or PRODUCTION_DATA_SECURITY is set.
 */
export function strictDataSecurityEnabled(): boolean {
  if (fedrampModeEnabled()) return true;
  if (process.env.PRODUCTION_DATA_SECURITY === "1") return true;
  if (process.env.DEMO_LOGIN_ENABLED === "0" && isDatabaseConfigured()) return true;
  return false;
}

/** Header-based actor impersonation (x-tip-user-id) — dev/demo only. */
export function allowHeaderActorAuth(): boolean {
  return !strictDataSecurityEnabled();
}

/** Sensitive routes require a signed session or API key when persistence is on. */
export function requireSessionForSensitiveRoutes(): boolean {
  return strictDataSecurityEnabled() || isDatabaseConfigured();
}
