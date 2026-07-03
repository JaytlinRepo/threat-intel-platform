import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SignupForm } from "./signup-form";
import { ideSignupEnabled } from "@/lib/ide/signup";

/** Runtime env (SIGNUP_ENABLED, DATABASE_URL) — must not be statically baked at image build. */
export const dynamic = "force-dynamic";

export default function SignupPage() {
  if (!ideSignupEnabled()) {
    redirect("/login");
  }
  return (
    <Suspense fallback={null}>
      <SignupForm />
    </Suspense>
  );
}
