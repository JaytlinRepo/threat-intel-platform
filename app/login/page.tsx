import { LoginForm } from "./login-form";
import { entraAuthConfigured } from "@/lib/auth/entra-configured";
import { demoLoginEnabled } from "@/lib/auth/demo-login-enabled";
import { platformAdminDemoLoginEnabled } from "@/lib/auth/platform-admin-login";
import {
  PLATFORM_ADMIN_DEMO_USER,
  PLATFORM_ADMIN_DEMO_USER_ID,
} from "@/lib/seed-platform-admin";

export default function LoginPage() {
  const platformAdminLogin = platformAdminDemoLoginEnabled()
    ? { ...PLATFORM_ADMIN_DEMO_USER, id: PLATFORM_ADMIN_DEMO_USER_ID }
    : null;

  return (
    <LoginForm
      entraEnabled={entraAuthConfigured()}
      demoLoginEnabled={demoLoginEnabled()}
      platformAdminLogin={platformAdminLogin}
    />
  );
}
