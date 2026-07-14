import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { LoginForm } from "./login-form";
import { resolveAuthenticatedHomeAction } from "./actions";
import { authOptions } from "@/lib/auth/options";
import { entraAuthConfigured } from "@/lib/auth/entra-configured";
import { googleAuthConfigured } from "@/lib/auth/google-configured";
import { microsoftAuthConfigured } from "@/lib/auth/microsoft-configured";
import {
  demoLoginEnabled,
  userMayUseDemoLogin,
} from "@/lib/auth/demo-login-enabled";
import { passwordLoginEnabled } from "@/lib/auth/password-login-enabled";
import { enterpriseAppEnabled } from "@/lib/enterprise-app-enabled";
import { ideSignupEnabled } from "@/lib/ide/signup";
import { platformAdminDemoLoginEnabled } from "@/lib/auth/platform-admin-login";
import { isDatabaseConfigured } from "@/lib/db/config";
import { sanitizeAppCallbackUrl } from "@/lib/auth/safe-callback-url";
import {
  PLATFORM_ADMIN_DEMO_USER,
  PLATFORM_ADMIN_DEMO_USER_ID,
} from "@/lib/seed-platform-admin";

/** Runtime env (DEMO_LOGIN_ENABLED, ENTRA_*) — must not be statically baked at image build. */
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    callbackUrl?: string;
    reauth?: string;
    signedOut?: string;
    demo?: string;
  }>;
}) {
  const params = await searchParams;
  const forceReauth = params.reauth === "1";
  const justSignedOut = params.signedOut === "1";
  const session = await getServerSession(authOptions);
  const enterpriseOn = enterpriseAppEnabled();
  const flaggedDemoPicker =
    params.demo === "1" &&
    enterpriseOn &&
    userMayUseDemoLogin(session?.canAccessDemoLogin);

  // Already authenticated → leave /login immediately. Never park on
  // "Signing you in…" / Continue. reauth=1 or ?demo=1 (flagged users) keep the form.
  if (!forceReauth && !justSignedOut && !flaggedDemoPicker) {
    if (session?.userId) {
      const callbackUrl = sanitizeAppCallbackUrl(params.callbackUrl, "/home");
      const dest = await resolveAuthenticatedHomeAction(callbackUrl);
      if (!dest.startsWith("/login")) {
        redirect(dest);
      }
    }
  }

  const platformAdminLogin = platformAdminDemoLoginEnabled()
    ? { ...PLATFORM_ADMIN_DEMO_USER, id: PLATFORM_ADMIN_DEMO_USER_ID }
    : null;
  const entraEnabled = entraAuthConfigured();
  const entraReady = entraEnabled && isDatabaseConfigured();
  const showDemoAccess =
    enterpriseOn && (demoLoginEnabled() || flaggedDemoPicker);

  return (
    <Suspense fallback={null}>
      <LoginForm
        entraEnabled={entraEnabled}
        entraReady={entraReady}
        passwordLoginEnabled={passwordLoginEnabled()}
        signupEnabled={ideSignupEnabled()}
        demoLoginEnabled={showDemoAccess}
        platformAdminLogin={platformAdminLogin}
        googleEnabled={googleAuthConfigured() && isDatabaseConfigured()}
        microsoftEnabled={microsoftAuthConfigured() && isDatabaseConfigured()}
      />
    </Suspense>
  );
}
