"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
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
import { PasswordInput } from "@/components/auth/password-input";
import { BRAND_WORDMARK } from "@/lib/brand";
import { confirmPasswordError, passwordStrengthError } from "@/lib/auth/password-validation";
import {
  resendPasswordResetPhoneAction,
  resetPasswordByEmailAction,
  resetPasswordByPhoneAction,
} from "@/app/login/forgot-password/actions";
import { isAuthActionFailure } from "@/lib/auth/action-error";

export function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const emailToken = searchParams.get("token")?.trim() ?? "";
  const pendingToken = searchParams.get("pending")?.trim() ?? "";
  const isPhoneFlow = Boolean(pendingToken && !emailToken);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [devPhoneCode, setDevPhoneCode] = useState<string | null>(null);
  const [phoneCode, setPhoneCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);

  useEffect(() => {
    const stored = sessionStorage.getItem("lookup_reset_dev_phone");
    if (stored) setDevPhoneCode(stored);
  }, []);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;

    setFieldError(null);
    setMessage(null);

    const strengthError = passwordStrengthError(password);
    if (strengthError) {
      setFieldError(strengthError);
      return;
    }
    const matchError = confirmPasswordError(password, confirmPassword);
    if (matchError) {
      setFieldError(matchError);
      return;
    }

    setBusy(true);
    try {
      const result = isPhoneFlow
        ? await resetPasswordByPhoneAction(pendingToken, phoneCode, password, confirmPassword)
        : await resetPasswordByEmailAction(emailToken, password, confirmPassword);
      if (isAuthActionFailure(result)) {
        setMessage(result.error);
        return;
      }

      sessionStorage.removeItem("lookup_reset_dev_phone");
      sessionStorage.removeItem("lookup_reset_dev_email");
      router.replace(`/login?reset=1&email=${encodeURIComponent(result.email)}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function resendPhone() {
    if (!pendingToken) return;
    setBusy(true);
    try {
      const result = await resendPasswordResetPhoneAction(pendingToken);
      if (isAuthActionFailure(result)) {
        setMessage(result.error);
        return;
      }
      setMessage("New verification code sent — your previous code no longer works.");
      if (result.devCode) {
        setDevPhoneCode(result.devCode);
        sessionStorage.setItem("lookup_reset_dev_phone", result.devCode);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (!emailToken && !pendingToken) {
    return (
      <AuthPageShell wordmark={BRAND_WORDMARK}>
        <AuthFormHeader
          title="Reset link required"
          description="Start from forgot password, or open the link from your recovery email."
        />
        <div className="flex flex-col gap-3">
          <Link
            href="/login/forgot-password"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 text-[15px] font-medium text-primary-foreground hover:opacity-90"
          >
            Forgot password
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center justify-center gap-1.5 text-[14px] text-foreground/70 hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to sign in
          </Link>
        </div>
      </AuthPageShell>
    );
  }

  return (
    <AuthPageShell wordmark={BRAND_WORDMARK}>
      <Link
        href={isPhoneFlow ? "/login/forgot-password" : "/login"}
        className="inline-flex items-center gap-1.5 text-[14px] text-foreground/70 transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {isPhoneFlow ? "Back to forgot password" : "Back to sign in"}
      </Link>

      <AuthFormHeader
        title="Set a new password"
        description={
          isPhoneFlow
            ? "Enter the 6-digit code from your text message, then choose a new password."
            : "Choose a new password and enter it twice to confirm."
        }
      />

      <form className="space-y-5" onSubmit={onSubmit}>
        {isPhoneFlow && (
          <AuthField label="Verification code" htmlFor="reset-code" required>
            <input
              id="reset-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={phoneCode}
              onChange={(e) => setPhoneCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className={`${AUTH_INPUT_CLASS} text-center tracking-[0.3em]`}
            />
          </AuthField>
        )}

        <AuthField label="New password" htmlFor="reset-password" required>
          <PasswordInput
            id="reset-password"
            autoComplete="new-password"
            required
            value={password}
            onChange={setPassword}
          />
        </AuthField>

        <AuthField label="Confirm new password" htmlFor="reset-confirm-password" required>
          <PasswordInput
            id="reset-confirm-password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={setConfirmPassword}
          />
        </AuthField>

        {(fieldError || message) && (
          <AuthNote tone="warning">{fieldError ?? message}</AuthNote>
        )}

        <div className="flex justify-end">
          <AuthPrimaryButton disabled={busy || (isPhoneFlow && phoneCode.length !== 6)}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Update password
          </AuthPrimaryButton>
        </div>
      </form>

      {isPhoneFlow && (
        <>
          {devPhoneCode && <AuthNote tone="warning">Dev SMS code: {devPhoneCode}</AuthNote>}
          <button
            type="button"
            disabled={busy}
            onClick={() => void resendPhone()}
            className="text-[13px] text-foreground/70 underline hover:text-foreground"
          >
            Resend text code
          </button>
        </>
      )}

      {!isPhoneFlow && (
        <p className="text-[13px] text-foreground/55">
          Link expired?{" "}
          <Link href="/login/forgot-password" className="underline hover:text-foreground/80">
            Request a new one
          </Link>
        </p>
      )}

      <AuthSwitchPanel
        title="Changed your mind?"
        description="Return to sign in without changing your password."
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
