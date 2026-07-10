"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { AppFooter } from "@/components/shell/app-footer";
import { BRAND_WORDMARK } from "@/lib/brand";
import { forgotPasswordAction } from "@/app/login/forgot-password/actions";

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
    <div className="min-h-screen bg-card text-[#D6D8D8] flex flex-col">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center px-6">
          <Link href="/" className="text-base font-semibold tracking-[0.04em]">
            {BRAND_WORDMARK}
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 px-6 py-16">
        <h1 className="text-[28px] font-medium tracking-[-0.02em]">Reset your password</h1>
        <p className="mt-2 text-[15px] text-[#D6D8D8]/70">
          Enter the email or phone number on your account. We will send a recovery link or text code
          so you can set a new password in the app.
        </p>

        <form className="mt-8 space-y-4" onSubmit={onSubmit}>
          <div>
            <label htmlFor="reset-contact" className="mb-1 block text-[13px] text-[#D6D8D8]/70">
              Email or phone
            </label>
            <input
              id="reset-contact"
              type="text"
              autoComplete="username"
              required
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="you@company.com or +1 555 123 4567"
              className="w-full rounded-md border border-white/10 bg-card px-3 py-2.5 text-[15px] text-[#D6D8D8] outline-none focus:border-white/30"
            />
          </div>

          {message && (
            <p className="text-[13px] text-[#D6D8D8]/80">{message}</p>
          )}

          {devLink && (
            <p className="break-all rounded-md border border-amber-500/25 bg-amber-500/10 p-3 text-[12px] text-amber-100/90">
              Dev reset link: {devLink}
            </p>
          )}

          {devPhoneCode && (
            <p className="rounded-md border border-amber-500/25 bg-amber-500/10 p-3 text-[12px] text-amber-100/90">
              Dev SMS code: {devPhoneCode}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#D6D8D8] px-4 py-2.5 text-[15px] font-medium text-[#0F1523] hover:bg-white disabled:opacity-70"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Send recovery instructions
          </button>
        </form>

        <p className="mt-6 text-center text-[13px] text-[#D6D8D8]/55">
          Remember your password?{" "}
          <Link href="/login" className="underline hover:text-[#D6D8D8]/80">
            Sign in
          </Link>
        </p>
      </main>

      <div className="px-6 pb-8">
        <AppFooter />
      </div>
    </div>
  );
}
