"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { Loader2 } from "lucide-react";
import { IdeShell } from "@/components/ide/ide-shell";
import {
  ideConsumeOauthCheckoutAction,
  ideResendPhoneVerificationAction,
  ideResendVerificationAction,
  ideSetPhoneAndSendOtpAction,
  ideVerificationStatusAction,
  ideVerifyEmailAction,
  ideVerifyPhoneAction,
} from "@/lib/ide/actions";
import {
  LOOKUP_HOME_PATH,
  buildLookupLoginUrl,
} from "@/lib/lookup-product";
import { DEFAULT_CALLING_ISO } from "@/lib/auth/calling-codes";
import { composeE164 } from "@/lib/auth/phone";
import { PhoneNumberFields } from "@/components/auth/phone-number-fields";

export function VerifyAccountForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, update } = useSession();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);
  const [devPhoneCode, setDevPhoneCode] = useState<string | null>(null);
  const [phoneCode, setPhoneCode] = useState("");
  const [phoneDraft, setPhoneDraft] = useState("");
  const [phoneCountryIso, setPhoneCountryIso] = useState(DEFAULT_CALLING_ISO);
  const [maskedPhone, setMaskedPhone] = useState<string | null>(null);
  const [hasPhone, setHasPhone] = useState(false);
  const [statusLoaded, setStatusLoaded] = useState(false);
  const finishingRef = useRef(false);

  async function finishVerified() {
    if (finishingRef.current) return;
    finishingRef.current = true;
    try {
      const checkout = await ideConsumeOauthCheckoutAction().catch(() => ({ path: null }));
      await update();
      router.replace(checkout.path ?? LOOKUP_HOME_PATH);
    } catch {
      finishingRef.current = false;
    }
  }

  useEffect(() => {
    let cancelled = false;
    void ideVerificationStatusAction()
      .then((status) => {
        if (cancelled) return;
        setHasPhone(status.hasPhone);
        setMaskedPhone(status.maskedPhone);
        if (status.accountVerified) {
          void finishVerified();
        }
      })
      .catch((err) => {
        if (!cancelled) setMessage(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setStatusLoaded(true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount status only
  }, []);

  useEffect(() => {
    const token = searchParams.get("token");
    if (!token) return;
    setBusy(true);
    void ideVerifyEmailAction(token)
      .then(async () => {
        await update();
        await finishVerified();
      })
      .catch((err) => setMessage(err instanceof Error ? err.message : String(err)))
      .finally(() => setBusy(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- token-driven
  }, [searchParams, update]);

  useEffect(() => {
    if (!session?.emailVerified) return;
    void finishVerified();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- session gate only
  }, [session?.emailVerified]);

  async function resendEmail() {
    setBusy(true);
    try {
      const result = await ideResendVerificationAction();
      setMessage(result.message);
      if (result.devLink) setDevLink(result.devLink);
      if (result.devCode) setDevPhoneCode(result.devCode);
      if (result.maskedPhone) {
        setMaskedPhone(result.maskedPhone);
        setHasPhone(true);
      }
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
      setMessage(result.message);
      if (result.devCode) setDevPhoneCode(result.devCode);
      if (result.devLink) setDevLink(result.devLink);
      if (result.maskedPhone) setMaskedPhone(result.maskedPhone);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function submitPhoneNumber(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !phoneDraft.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await ideSetPhoneAndSendOtpAction(
        composeE164(phoneCountryIso, phoneDraft)
      );
      setHasPhone(true);
      setMaskedPhone(result.maskedPhone);
      if (result.devCode) setDevPhoneCode(result.devCode);
      if (result.devLink) setDevLink(result.devLink);
      setMessage(result.message);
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
      await finishVerified();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (session?.emailVerified) {
    return (
      <IdeShell>
        <div className="flex items-center justify-center gap-2 px-6 py-24 text-[15px] text-foreground/70">
          <Loader2 className="h-4 w-4 animate-spin" />
          Taking you to Lookup…
        </div>
      </IdeShell>
    );
  }

  if (!statusLoaded) {
    return (
      <IdeShell>
        <div className="flex items-center justify-center gap-2 px-6 py-24 text-[15px] text-foreground/70">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading…
        </div>
      </IdeShell>
    );
  }

  const email = session?.user?.email ?? "your inbox";

  return (
    <IdeShell>
      <div className="mx-auto max-w-md px-6 py-16">
        <h1 className="text-center text-[26px] font-medium">Verify your account</h1>
        <p className="mt-3 text-center text-[15px] text-foreground/70">
          Confirm your email or phone before your first lookup. Either method unlocks your
          account. If one channel fails to deliver, we send the other.
        </p>

        {message && (
          <p className="mt-4 text-center text-[13px] text-foreground/80">{message}</p>
        )}

        <section className="mt-8 rounded-xl border border-foreground/10 p-5">
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">Email</h2>
          <p className="mt-2 text-[14px] text-foreground/75">
            We can send a link to <strong>{email}</strong>.
          </p>
          {devLink && (
            <p className="mt-3 break-all rounded-md border border-amber-500/25 bg-amber-500/10 p-3 text-[12px] text-amber-950 dark:text-amber-950 dark:text-amber-100/90">
              {devLink}
            </p>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void resendEmail()}
            className="mt-4 rounded-md border border-foreground/15 px-4 py-2 text-[14px] disabled:opacity-60"
          >
            {busy ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "Send email link"}
          </button>
        </section>

        <section className="mt-4 rounded-xl border border-foreground/10 p-5">
          <h2 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">Phone</h2>

          {!hasPhone ? (
            <>
              <form className="mt-4 space-y-3" onSubmit={submitPhoneNumber}>
                <PhoneNumberFields
                  id="verify-phone"
                  variant="plain"
                  countryIso={phoneCountryIso}
                  onCountryIsoChange={setPhoneCountryIso}
                  nationalNumber={phoneDraft}
                  onNationalNumberChange={setPhoneDraft}
                  disabled={busy}
                />
                <button
                  type="submit"
                  disabled={busy || !phoneDraft.trim()}
                  className="inline-flex w-full items-center justify-center rounded-md bg-primary px-4 py-2.5 text-[15px] font-medium text-primary-foreground disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send verification code"}
                </button>
              </form>
            </>
          ) : (
            <>
              <p className="mt-2 text-[14px] text-foreground/75">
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
                  className="w-full rounded-md border border-foreground/10 bg-card px-3 py-2.5 text-center text-[18px] tracking-[0.3em] text-foreground outline-none focus:border-foreground/30"
                />
                <button
                  type="submit"
                  disabled={busy || phoneCode.length !== 6}
                  className="inline-flex w-full items-center justify-center rounded-md bg-primary px-4 py-2.5 text-[15px] font-medium text-primary-foreground disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify phone"}
                </button>
              </form>
              {devPhoneCode && (
                <p className="mt-3 rounded-md border border-amber-500/25 bg-amber-500/10 p-3 text-[12px] text-amber-950 dark:text-amber-950 dark:text-amber-100/90">
                  Dev SMS code: {devPhoneCode}
                </p>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void resendPhone()}
                className="mt-3 text-[13px] text-foreground/70 underline hover:text-foreground"
              >
                Resend text code
              </button>
            </>
          )}
        </section>

        <p className="mt-8 text-center text-[13px] text-foreground/55">
          Wrong account?{" "}
          <button
            type="button"
            onClick={() =>
              void signOut({ callbackUrl: buildLookupLoginUrl(undefined, { signedOut: true }) })
            }
            className="underline hover:text-foreground/80"
          >
            Sign out
          </button>
        </p>
      </div>
    </IdeShell>
  );
}
