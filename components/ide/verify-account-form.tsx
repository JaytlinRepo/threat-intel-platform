"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { Loader2 } from "lucide-react";
import { IdeShell } from "@/components/ide/ide-shell";
import {
  ideResendPhoneVerificationAction,
  ideResendVerificationAction,
  ideVerifyEmailAction,
  ideVerifyPhoneAction,
} from "@/lib/ide/actions";
import {
  LOOKUP_HOME_PATH,
  LOOKUP_VERIFY_ACCOUNT_PATH,
  buildLookupLoginUrl,
} from "@/lib/lookup-product";

export function VerifyAccountForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, update } = useSession();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);
  const [devPhoneCode, setDevPhoneCode] = useState<string | null>(null);
  const [phoneCode, setPhoneCode] = useState("");
  const [maskedPhone, setMaskedPhone] = useState<string | null>(null);

  useEffect(() => {
    const token = searchParams.get("token");
    if (!token) return;
    setBusy(true);
    void ideVerifyEmailAction(token)
      .then(async () => {
        await update();
        router.replace(LOOKUP_HOME_PATH);
      })
      .catch((err) => setMessage(err instanceof Error ? err.message : String(err)))
      .finally(() => setBusy(false));
  }, [searchParams, router, update]);

  async function resendEmail() {
    setBusy(true);
    try {
      const result = await ideResendVerificationAction();
      setMessage("Verification email sent.");
      if (result.devLink) setDevLink(result.devLink);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function resendPhone() {
    setBusy(true);
    try {
      const result = await ideResendPhoneVerificationAction();
      setMessage("Verification code sent by text.");
      if (result.devCode) setDevPhoneCode(result.devCode);
      if (result.maskedPhone) setMaskedPhone(result.maskedPhone);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function submitPhoneCode(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !phoneCode.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      await ideVerifyPhoneAction(phoneCode.trim());
      await update();
      router.replace(LOOKUP_HOME_PATH);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (session?.emailVerified) {
    router.replace(LOOKUP_HOME_PATH);
    return null;
  }

  const email = session?.user?.email ?? "your inbox";

  return (
    <IdeShell>
      <div className="mx-auto max-w-md px-6 py-16">
        <h1 className="text-center text-[26px] font-medium">Verify your account</h1>
        <p className="mt-3 text-center text-[15px] text-[#D6D8D8]/70">
          Confirm your email or phone before your first lookup. Either method unlocks your account.
        </p>

        {message && (
          <p className="mt-4 text-center text-[13px] text-[#D6D8D8]/80">{message}</p>
        )}

        <section className="mt-8 rounded-xl border border-white/10 bg-white/[0.03] p-5">
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">Email</h2>
          <p className="mt-2 text-[14px] text-[#D6D8D8]/75">
            We sent a link to <strong>{email}</strong>.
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
            {busy ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "Resend email"}
          </button>
        </section>

        <section className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-5">
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-[#D6D8D8]/55">Phone</h2>
          <p className="mt-2 text-[14px] text-[#D6D8D8]/75">
            Enter the 6-digit code we texted
            {maskedPhone ? ` to ${maskedPhone}` : " to your phone"}.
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
              className="w-full rounded-md border border-white/10 bg-card px-3 py-2.5 text-center text-[18px] tracking-[0.3em] text-[#D6D8D8] outline-none focus:border-white/30"
            />
            <button
              type="submit"
              disabled={busy || phoneCode.length !== 6}
              className="inline-flex w-full items-center justify-center rounded-md bg-[#D6D8D8] px-4 py-2.5 text-[15px] font-medium text-[#0F1523] disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify phone"}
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

        <p className="mt-8 text-center text-[13px] text-[#D6D8D8]/55">
          Wrong account?{" "}
          <button
            type="button"
            onClick={() => void signOut({ callbackUrl: buildLookupLoginUrl() })}
            className="underline hover:text-[#D6D8D8]/80"
          >
            Sign out
          </button>
        </p>
      </div>
    </IdeShell>
  );
}
