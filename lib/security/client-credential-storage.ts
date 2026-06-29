import { isDatabaseConfigured } from "@/lib/db/config";
import { strictDataSecurityEnabled } from "./production-hardening";

/** Block browser localStorage for integration credentials when persistence is authoritative. */
export function clientCredentialStorageAllowed(): boolean {
  if (typeof window === "undefined") return true;
  if (strictDataSecurityEnabled()) return false;
  if (process.env.NEXT_PUBLIC_USE_PERSISTENCE === "0") return true;
  if (isDatabaseConfigured() && process.env.NODE_ENV === "production") return false;
  return true;
}
