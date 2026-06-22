import { demoLoginEnabled } from "./demo-login-enabled";

/** ThreatGrid platform admin persona on /login — local/staging only. */
export function platformAdminDemoLoginEnabled(): boolean {
  return (
    demoLoginEnabled() &&
    process.env.OPS_CONSOLE_ENABLED === "1" &&
    process.env.PLATFORM_OPERATOR_ALLOW_DEMO === "1"
  );
}
