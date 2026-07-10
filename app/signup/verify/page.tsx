import { Suspense } from "react";
import { SignupVerifyForm } from "@/components/signup/signup-verify-form";

export const dynamic = "force-dynamic";

export default function SignupVerifyPage() {
  return (
    <Suspense fallback={null}>
      <SignupVerifyForm />
    </Suspense>
  );
}
