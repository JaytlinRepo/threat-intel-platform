/** When enabled, applies FedRAMP Moderate–aligned defaults (see docs/fedramp-security.md). */
export function fedrampModeEnabled(): boolean {
  return process.env.FEDRAMP_MODE === "1";
}
