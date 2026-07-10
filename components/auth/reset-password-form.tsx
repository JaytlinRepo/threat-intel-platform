"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { PasswordInput } from "@/components/auth/password-input";
import { AppFooter } from "@/components/shell/app-footer";
import { BRAND_WORDMARK } from "@/lib/brand";
import { confirmPasswordError, passwordStrengthError } from "@/lib/auth/password-validation";
import {
  resendPasswordResetPhoneAction,
  resetPasswordByEmailAction,
  resetPasswordByPhoneAction,
} from "@/app/login/forgot-password/actions";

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
      <div className="mx-auto max-w-md px-6 py-16 text-center">
        <h1 className="text-[22px] font-medium">Reset link required</h1>
        <p className="mt-3 text-[14px] text-[#D6D8D8]/70">
          Start at{" "}
          <Link href="/login/forgot-password" className="underline">
            forgot password
          </Link>{" "}
          or use the link from your recovery email.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-card text-[#D6D8D8] flex flex-col">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center px-6">
          <Link href="/" className="text-base font-semibold tracking-[0.04em]">
            {BRAND_WORDMARK}
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 px-6 py-16">
        <h1 className="text-[28px] font-medium tracking-[-0.02em]">Set a new password</h1>
        <p className="mt-2 text-[15px] text-[#D6D8D8]/70">
          {isPhoneFlow
            ? "Enter the 6-digit code from your text message, then choose a new password. Enter it twice to confirm."
            : "Choose a new password and enter it twice to confirm."}
        </p>

        <form className="mt-8 space-y-4" onSubmit={onSubmit}>
          {isPhoneFlow && (
            <div>
              <label htmlFor="reset-code" className="mb-1 block text-[13px] text-[#D6D8D8]/70">
                Verification code
              </label>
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
                className="w-full rounded-md border border-white/10 bg-card px-3 py-2.5 text-center text-[18px] tracking-[0.3em] outline-none focus:border-white/30"
              />
            </div>
          )}

          <div>
            <label htmlFor="reset-password" className="mb-1 block text-[13px] text-[#D6D8D8]/70">
              New password
            </label>
            <PasswordInput
              id="reset-password"
              autoComplete="new-password"
              required
              value={password}
              onChange={setPassword}
            />
          </div>

          <div>
            <label
              htmlFor="reset-confirm-password"
              className="mb-1 block text-[13px] text-[#D6D8D8]/70"
            >
              Confirm new password
            </label>
            <PasswordInput
              id="reset-confirm-password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={setConfirmPassword}
            />
          </div>

          {(fieldError || message) && (
            <p className="text-[13px] text-red-100/90">{fieldError ?? message}</p>
          )}

          <button
            type="submit"
            disabled={busy || (isPhoneFlow && phoneCode.length !== 6)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#D6D8D8] px-4 py-2.5 text-[15px] font-medium text-[#0F1523] hover:bg-white disabled:opacity-70"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Update password
          </button>
        </form>

        {isPhoneFlow && (
          <>
            {devPhoneCode && (
              <p className="mt-4 rounded-md border border-amber-500/25 bg-amber-500/10 p-3 text-[12px] text-amber-100/90">
                Dev SMS code: {devPhoneCode}
              </p>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void resendPhone()}
              className="mt-4 text-[13px] text-[#D6D8D8]/70 underline hover:text-[#D6D8D8]"
            >
              Resend text code
            </button>
          </>
        )}

        {!isPhoneFlow && (
          <p className="mt-6 text-[13px] text-[#D6D8D8]/55">
            Link expired?{" "}
            <Link href="/login/forgot-password" className="underline hover:text-[#D6D8D8]/80">
              Request a new one
            </Link>
          </p>
        )}
      </main>

      <div className="px-6 pb-8">
        <AppFooter />
      </div>
    </div>
  );
}
