// Local email + password sign-in. On by default when a database is configured;
// set PASSWORD_LOGIN_ENABLED=0 to force SSO-only (e.g. a FedRAMP tenant).
import { isDatabaseConfigured } from "@/lib/db/config";

export function passwordLoginEnabled(): boolean {
  if (process.env.PASSWORD_LOGIN_ENABLED === "0") return false;
  return isDatabaseConfigured();
}
