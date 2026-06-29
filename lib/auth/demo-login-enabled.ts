/** Demo persona login on /login — disable in production when Entra is primary. */
import { fedrampModeEnabled } from "@/lib/security/fedramp-mode";

export function demoLoginEnabled(): boolean {
  if (fedrampModeEnabled()) return false;
  return process.env.DEMO_LOGIN_ENABLED !== "0";
}
