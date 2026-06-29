import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { entraAuthConfigured } from "@/lib/auth/entra-configured";
import { appBaseUrl, entraRedirectUri } from "@/lib/auth/entra-redirect-uri";
import { demoLoginEnabled } from "@/lib/auth/demo-login-enabled";
import { platformAdminDemoLoginEnabled } from "@/lib/auth/platform-admin-login";
import { isDatabaseConfigured } from "@/lib/db/config";
import {
  PLATFORM_ADMIN_DEMO_USER,
  PLATFORM_ADMIN_DEMO_USER_ID,
} from "@/lib/seed-platform-admin";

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
        entraRedirectUri={entraEnabled ? entraRedirectUri(appBaseUrl()) : undefined}
        demoLoginEnabled={demoLoginEnabled()}
        platformAdminLogin={platformAdminLogin}
      />
    </Suspense>
  );
}
