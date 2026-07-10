"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { Loader2 } from "lucide-react";
import { LOOKUP_HOME_PATH, LOOKUP_WORDMARK } from "@/lib/lookup-product";
import { AppFooter } from "@/components/shell/app-footer";
import {
  signupResendEmailAction,
  signupResendPhoneAction,
  signupVerifyEmailAction,
  signupVerifyPhoneAction,
} from "@/app/signup/actions";

const SIGNUP_PASSWORD_KEY = "lookup_pending_signup_password";

export function SignupVerifyForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pendingToken = searchParams.get("pending")?.trim() ?? "";
  const emailToken = searchParams.get("emailToken")?.trim() ?? "";

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);
  const [devPhoneCode, setDevPhoneCode] = useState<string | null>(null);
  const [phoneCode, setPhoneCode] = useState("");
  const [emailHint, setEmailHint] = useState<string | null>(null);

  async function finishSignup(email: string, checkoutUrl?: string) {
    const storedPassword = sessionStorage.getItem(SIGNUP_PASSWORD_KEY);
    sessionStorage.removeItem(SIGNUP_PASSWORD_KEY);

    if (checkoutUrl) {
      window.location.href = checkoutUrl;
      return;
    }

    if (storedPassword) {
      const signInResult = await signIn("credentials", {
        email,
        password: storedPassword,
        redirect: false,
      });
      if (signInResult?.ok) {
        router.replace(LOOKUP_HOME_PATH);
        return;
      }
    }

    router.replace(`/login?callbackUrl=${encodeURIComponent(LOOKUP_HOME_PATH)}&verified=1`);
  }

  useEffect(() => {
    if (!emailToken) return;
    setBusy(true);
    void signupVerifyEmailAction(emailToken)
      .then((result) => finishSignup(result.email, result.checkoutUrl))
      .catch((err) => setMessage(err instanceof Error ? err.message : String(err)))
      .finally(() => setBusy(false));
  }, [emailToken, router]);

  async function submitPhoneCode(event: React.FormEvent) {
    event.preventDefault();
    if (!pendingToken || phoneCode.length !== 6 || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await signupVerifyPhoneAction(pendingToken, phoneCode);
      await finishSignup(result.email, result.checkoutUrl);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function resendEmail() {
    if (!pendingToken) return;
    setBusy(true);
    try {
      const result = await signupResendEmailAction(pendingToken);
      setMessage("New verification email sent — your previous link no longer works.");
      if (result.devLink) {
        setDevLink(result.devLink);
        sessionStorage.setItem("lookup_pending_dev_email", result.devLink);
      }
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
      const result = await signupResendPhoneAction(pendingToken);
      setMessage("New verification code sent — your previous code no longer works.");
      if (result.devCode) {
        setDevPhoneCode(result.devCode);
        sessionStorage.setItem("lookup_pending_dev_phone", result.devCode);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (pendingToken) {
      setEmailHint(sessionStorage.getItem("lookup_pending_signup_email"));
      setDevLink(sessionStorage.getItem("lookup_pending_dev_email"));
      setDevPhoneCode(sessionStorage.getItem("lookup_pending_dev_phone"));
    }
  }, [pendingToken]);

  if (emailToken && busy && !message) {
    return (
      <div className="flex min-h-screen items-center justify-center text-[14px] text-[#D6D8D8]/65">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Verifying your email…
      </div>
    );
  }

  if (!pendingToken && !emailToken) {
    return (
      <div className="mx-auto max-w-md px-6 py-16 text-center">
        <h1 className="text-[22px] font-medium">Verification link required</h1>
        <p className="mt-3 text-[14px] text-[#D6D8D8]/70">
          Start at{" "}
          <Link href="/signup" className="underline">
            signup
          </Link>{" "}
          or use the link from your verification email.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-card text-[#D6D8D8] flex flex-col">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center px-6">
          <Link href="/" className="text-base font-semibold tracking-[0.14em]">
            {LOOKUP_WORDMARK}
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 px-6 py-16">
        <h1 className="text-center text-[26px] font-medium">Verify to activate</h1>
        <p className="mt-3 text-center text-[15px] text-[#D6D8D8]/70">
          We sent a verification email{emailHint ? ` to ${emailHint}` : ""} and a text code. Confirm
          either one — your account is created only after verification.
        </p>

        {message && (
          <p className="mt-4 text-center text-[13px] text-[#D6D8D8]/80">{message}</p>
        )}

        {pendingToken && (
          <>
            <section className="mt-8 rounded-xl border border-white/10 bg-white/[0.03] p-5">
              <h2 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">Email</h2>
              <p className="mt-2 text-[14px] text-[#D6D8D8]/75">
                Open the link in your inbox. It expires in 10 minutes — use resend if it expired.
              </p>
              {devLink && (
                <p className="mt-3 break-all rounded-md border border-amber-500/25 bg-amber-500/10 p-3 text-[12px] text-amber-100/90">
                  {devLink}
                </p>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void resendEmail()}
                className="mt-4 rounded-md border border-white/15 px-4 py-2 text-[14px] disabled:opacity-60"
              >
                Resend email
              </button>
            </section>

            <section className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-5">
              <h2 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">Phone</h2>
              <p className="mt-2 text-[14px] text-[#D6D8D8]/75">
                Enter the 6-digit code from your text message. Codes expire in 10 minutes.
              </p>
              <form className="mt-4 space-y-3" onSubmit={submitPhoneCode}>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="123456"
                  value={phoneCode}
                  onChange={(e) => setPhoneCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="w-full rounded-md border border-white/10 bg-card px-3 py-2.5 text-center text-[18px] tracking-[0.3em] outline-none focus:border-white/30"
                />
                <button
                  type="submit"
                  disabled={busy || phoneCode.length !== 6}
                  className="inline-flex w-full items-center justify-center rounded-md bg-[#D6D8D8] px-4 py-2.5 text-[15px] font-medium text-[#0F1523] disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify & create account"}
                </button>
              </form>
              {devPhoneCode && (
                <p className="mt-3 rounded-md border border-amber-500/25 bg-amber-500/10 p-3 text-[12px] text-amber-100/90">
                  Dev SMS code: {devPhoneCode}
                </p>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void resendPhone()}
                className="mt-3 text-[13px] text-[#D6D8D8]/70 underline hover:text-[#D6D8D8]"
              >
                Resend text code
              </button>
            </section>
          </>
        )}

        <p className="mt-8 text-center text-[13px] text-[#D6D8D8]/55">
          Wrong details?{" "}
          <Link href="/signup" className="underline hover:text-[#D6D8D8]/80">
            Start over
          </Link>
        </p>
      </main>
      <div className="px-6 pb-8">
        <AppFooter />
      </div>
    </div>
  );
}

export { SIGNUP_PASSWORD_KEY };
