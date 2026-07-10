import { Suspense } from "react";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { passwordLoginEnabled } from "@/lib/auth/password-login-enabled";

export const dynamic = "force-dynamic";

export default function ResetPasswordPage() {
  if (!passwordLoginEnabled()) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6 text-center text-[15px] text-[#D6D8D8]/70">
        <p>
          Password reset is not available on this deployment.{" "}
          <Link href="/login" className="underline">
            Back to sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
