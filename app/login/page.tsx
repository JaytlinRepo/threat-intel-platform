import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { entraAuthConfigured } from "@/lib/auth/entra-configured";
import { googleAuthConfigured } from "@/lib/auth/google-configured";
import { microsoftAuthConfigured } from "@/lib/auth/microsoft-configured";
import { demoLoginEnabled } from "@/lib/auth/demo-login-enabled";
import { passwordLoginEnabled } from "@/lib/auth/password-login-enabled";
import { enterpriseAppEnabled } from "@/lib/enterprise-app-enabled";
import { ideSignupEnabled } from "@/lib/ide/signup";
import { platformAdminDemoLoginEnabled } from "@/lib/auth/platform-admin-login";
import { isDatabaseConfigured } from "@/lib/db/config";
import {
  PLATFORM_ADMIN_DEMO_USER,
  PLATFORM_ADMIN_DEMO_USER_ID,
} from "@/lib/seed-platform-admin";

/** Runtime env (DEMO_LOGIN_ENABLED, ENTRA_*) — must not be statically baked at image build. */
export const dynamic = "force-dynamic";

export default function LoginPage() {
  const platformAdminLogin = platformAdminDemoLoginEnabled()
    ? { ...PLATFORM_ADMIN_DEMO_USER, id: PLATFORM_ADMIN_DEMO_USER_ID }
    : null;
  const entraEnabled = entraAuthConfigured();
  const entraReady = entraEnabled && isDatabaseConfigured();

  return (
    <Suspense fallback={null}>
      <LoginForm
        entraEnabled={entraEnabled}
        entraReady={entraReady}
        passwordLoginEnabled={passwordLoginEnabled()}
        signupEnabled={ideSignupEnabled()}
        demoLoginEnabled={demoLoginEnabled() && enterpriseAppEnabled()}
        platformAdminLogin={platformAdminLogin}
        googleEnabled={googleAuthConfigured() && isDatabaseConfigured()}
        microsoftEnabled={microsoftAuthConfigured() && isDatabaseConfigured()}
      />
    </Suspense>
  );
}
