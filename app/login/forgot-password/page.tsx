import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { resolveAuthenticatedHomeAction } from "@/app/login/actions";
import { authOptions } from "@/lib/auth/options";
import { passwordLoginEnabled } from "@/lib/auth/password-login-enabled";

export const dynamic = "force-dynamic";

export default async function ForgotPasswordPage() {
  let session = null;
  try {
    session = await getServerSession(authOptions);
  } catch (error) {
    console.error("[Auth] forgot-password session read failed:", error);
  }
  if (session?.userId) {
    redirect(await resolveAuthenticatedHomeAction());
  }

  if (!passwordLoginEnabled()) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6 text-center text-[15px] text-foreground/70">
        <p>
          Password reset is not available on this deployment.{" "}
          <Link href="/login" className="underline">
            Back to sign in
          </Link>
        </p>
      </div>
    );
  }

  return <ForgotPasswordForm />;
}
