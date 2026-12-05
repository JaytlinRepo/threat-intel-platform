"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import {
  AUTH_INPUT_CLASS,
  AuthField,
  AuthFormHeader,
  AuthNote,
  AuthPageShell,
  AuthPrimaryButton,
  AuthSwitchPanel,
} from "@/components/auth/auth-page-shell";
import { BRAND_WORDMARK } from "@/lib/brand";
import { forgotPasswordAction } from "@/app/login/forgot-password/actions";
import { isAuthActionFailure } from "@/lib/auth/action-error";

const GENERIC_SUCCESS =
  "If an account with that email or phone exists, we sent recovery instructions.";

export function ForgotPasswordForm() {
  const router = useRouter();
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);
  const [devPhoneCode, setDevPhoneCode] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);
    setDevLink(null);
    setDevPhoneCode(null);

    try {
      const result = await forgotPasswordAction(contact.trim());
      if (isAuthActionFailure(result)) {
        setMessage(result.error);
        return;
      }

      if (result.channel === "phone" && result.publicToken) {
        if (result.devPhoneCode) {
          sessionStorage.setItem("lookup_reset_dev_phone", result.devPhoneCode);
        }
        router.push(`/login/reset-password?pending=${encodeURIComponent(result.publicToken)}`);
        return;
      }

      setMessage(GENERIC_SUCCESS);
      if (result.devResetLink) {
        setDevLink(result.devResetLink);
        sessionStorage.setItem("lookup_reset_dev_email", result.devResetLink);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthPageShell wordmark={BRAND_WORDMARK}>
      <Link
        href="/login"
        className="inline-flex items-center gap-1.5 text-[14px] text-foreground/70 transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to sign in
      </Link>

      <AuthFormHeader
        title="Reset Password"
        description="Enter the email or phone on your account. We’ll send a recovery link or text code."
      />

      <form className="space-y-5" onSubmit={onSubmit}>
        <AuthField label="Email or phone" htmlFor="reset-contact" required>
          <input
            id="reset-contact"
            type="text"
            autoComplete="username"
            required
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="Fill in your email or phone…"
            className={AUTH_INPUT_CLASS}
          />
        </AuthField>

        {message && <AuthNote>{message}</AuthNote>}
        {devLink && (
          <AuthNote tone="warning">
            Dev reset link: <span className="break-all">{devLink}</span>
          </AuthNote>
        )}
        {devPhoneCode && <AuthNote tone="warning">Dev SMS code: {devPhoneCode}</AuthNote>}

        <div className="flex justify-end">
          <AuthPrimaryButton disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Send recovery
          </AuthPrimaryButton>
        </div>
      </form>

      <AuthSwitchPanel
        title="Remember your password?"
        description="Return to sign in and continue."
        action={
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-foreground/14 bg-transparent px-5 text-[15px] font-medium text-foreground transition-colors hover:border-foreground/30 hover:bg-foreground/[0.04]"
          >
            Sign In
          </Link>
        }
      />
    </AuthPageShell>
  );
}
