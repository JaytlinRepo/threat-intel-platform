/**
 * Enterprise platform surfaces (/home, /workbench, …).
 * Off unless explicitly enabled — Lookup is the public product today.
 */
export function enterpriseAppEnabled(): boolean {
  return process.env.ENTERPRISE_APP_ENABLED === "1";
}
