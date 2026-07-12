import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SignupForm } from "./signup-form";
import { ideSignupEnabled } from "@/lib/ide/signup";
import { googleAuthConfigured } from "@/lib/auth/google-configured";
import { microsoftAuthConfigured } from "@/lib/auth/microsoft-configured";
import { isDatabaseConfigured } from "@/lib/db/config";

/** Runtime env (SIGNUP_ENABLED, DATABASE_URL) — must not be statically baked at image build. */
export const dynamic = "force-dynamic";

export default function SignupPage() {
  if (!ideSignupEnabled()) {
    redirect("/login");
  }
  return (
    <Suspense fallback={null}>
      <SignupForm
        googleEnabled={googleAuthConfigured() && isDatabaseConfigured()}
        microsoftEnabled={microsoftAuthConfigured() && isDatabaseConfigured()}
      />
    </Suspense>
  );
}
