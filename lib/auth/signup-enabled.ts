// Self-service signup (email + password, creates a new tenant per user).
// Off by default; enable per-environment with SIGNUP_ENABLED=1. Kept off in
// production, where accounts are provisioned by admins / company SSO.
import { isDatabaseConfigured } from "@/lib/db/config";

export function signupEnabled(): boolean {
  if (process.env.SIGNUP_ENABLED !== "1") return false;
  return isDatabaseConfigured();
}
