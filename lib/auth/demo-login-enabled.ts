/** Demo persona login on /login — disable in production when Entra is primary. */
export function demoLoginEnabled(): boolean {
  return process.env.DEMO_LOGIN_ENABLED !== "0";
}
