import { isDatabaseConfigured } from "@/lib/db/config";
import { strictDataSecurityEnabled } from "@/lib/security/production-hardening";

/** When users must accept Terms + Privacy (and admins must accept DPA). */
export function legalAcceptanceRequired(): boolean {
  if (process.env.LEGAL_ACCEPTANCE_REQUIRED === "0") return false;
  if (process.env.LEGAL_ACCEPTANCE_REQUIRED === "1") return true;
  if (strictDataSecurityEnabled()) return true;
  return isDatabaseConfigured();
}
