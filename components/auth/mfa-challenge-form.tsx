"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn, useSession } from "next-auth/react";
import { ArrowLeft, Loader2 } from "lucide-react";
import {
  AUTH_INPUT_CLASS,
  AuthField,
  AuthFormHeader,
  AuthNote,
  AuthPageShell,
  AuthPrimaryButton,
  AuthSecondaryButton,
} from "@/components/auth/auth-page-shell";
import { BRAND_WORDMARK } from "@/lib/brand";
import { isAuthActionFailure } from "@/lib/auth/action-error";
import { DEFAULT_CALLING_ISO } from "@/lib/auth/calling-codes";
import { composeE164 } from "@/lib/auth/phone";
import { PhoneNumberFields } from "@/components/auth/phone-number-fields";
import type { MfaChannel, MfaDeliveryChannel } from "@/lib/auth/mfa-required";
import {
  resendMfaCodeAction,
  saveMfaPhoneAction,
  startSessionMfaAction,
  verifyMfaCodeAction,
} from "@/app/login/mfa/actions";
import { resolveAuthenticatedHomeAction } from "@/app/login/actions";

function asChannel(value: string | null): MfaChannel {
  if (value === "sms" || value === "email") return value;
  return "choose";
}

export function MfaChallengeForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();
  const pendingFromUrl = searchParams.get("pending")?.trim() ?? "";

  const [publicToken, setPublicToken] = useState(pendingFromUrl);
  const [channel, setChannel] = useState<MfaChannel>(asChannel(searchParams.get("channel")));
  const [maskedPhone, setMaskedPhone] = useState<string | null>(searchParams.get("phone"));
  const [maskedEmail, setMaskedEmail] = useState<string | null>(searchParams.get("email"));
  const [hasPhone, setHasPhone] = useState(Boolean(searchParams.get("phone")));
  const [devCode, setDevCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [bootBusy, setBootBusy] = useState(!pendingFromUrl);
  const [message, setMessage] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState("");
  const [phoneCountryIso, setPhoneCountryIso] = useState(DEFAULT_CALLING_ISO);

  useEffect(() => {
    const stored = sessionStorage.getItem("lookup_mfa_dev_code");
    if (stored) setDevCode(stored);
  }, []);

  useEffect(() => {
    if (pendingFromUrl) return;
    if (status === "loading") return;
    if (!session?.userId) {
      router.replace("/login");
      return;
    }
    if (session.mfaSatisfied) {
      void resolveAuthenticatedHomeAction().then((dest) => {
        if (!dest.startsWith("/login/mfa")) window.location.assign(dest);
      });
      return;
    }
    let cancelled = false;
    void startSessionMfaAction().then((result) => {
      if (cancelled) return;
      setBootBusy(false);
      if (isAuthActionFailure(result)) {
        setMessage(result.error);
        return;
      }
      if (!("publicToken" in result) || !("channel" in result)) return;
      applyChallenge(result);
    });
    return () => {
      cancelled = true;
    };
  }, [pendingFromUrl, session?.userId, session?.mfaSatisfied, status, router]);

  function applyChallenge(result: {
    publicToken: string;
    channel: MfaChannel;
    maskedPhone: string | null;
    maskedEmail?: string | null;
    hasPhone?: boolean;
    delivered?: boolean;
    devCode?: string;
  }) {
    setPublicToken(result.publicToken);
    setChannel(result.channel);
    setMaskedPhone(result.maskedPhone);
    setMaskedEmail(result.maskedEmail ?? null);
    setHasPhone(result.hasPhone ?? Boolean(result.maskedPhone));
    setDevCode(result.devCode ?? null);
    if (result.devCode) sessionStorage.setItem("lookup_mfa_dev_code", result.devCode);
    else sessionStorage.removeItem("lookup_mfa_dev_code");
  }

  async function finishWithLoginToken(loginToken: string) {
    const signed = await signIn("mfa-login", { token: loginToken, redirect: false });
    if (!signed?.ok) {
      setMessage("Sign-in failed. Try again.");
      return;
    }
    const dest = await resolveAuthenticatedHomeAction();
    window.location.assign(dest.startsWith("/login/mfa") ? "/lookup" : dest);
  }

  async function submitCode(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !publicToken) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await verifyMfaCodeAction(publicToken, code);
      if (isAuthActionFailure(result)) {
        setMessage(result.error);
        return;
      }
      if (!("loginToken" in result)) return;
      await finishWithLoginToken(result.loginToken);
    } catch {
      setMessage("Sign-in failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submitPhone(event: React.FormEvent) {
    event.preventDefault();
    if (!publicToken || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await saveMfaPhoneAction(
        publicToken,
        composeE164(phoneCountryIso, phoneDraft)
      );
      if (isAuthActionFailure(result)) {
        setMessage(result.error);
        return;
      }
      if (!("channel" in result)) return;
      applyChallenge(result);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Enter a valid phone number.");
    } finally {
      setBusy(false);
    }
  }

  async function sendTo(nextChannel: MfaDeliveryChannel, notice?: string) {
    if (!hasPhone || !publicToken || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await resendMfaCodeAction(publicToken, nextChannel);
      if (isAuthActionFailure(result)) {
        setMessage(result.error);
        return;
      }
      if (!("channel" in result)) return;
      applyChallenge(result);
      setCode("");
      if (notice) setMessage(notice);
    } finally {
      setBusy(false);
    }
  }

  if (bootBusy) {
    return (
      <AuthPageShell wordmark={BRAND_WORDMARK}>
        <div className="flex justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-foreground/55" />
        </div>
      </AuthPageShell>
    );
  }

  return (
    <AuthPageShell wordmark={BRAND_WORDMARK}>
      <Link
        href="/login"
        className="inline-flex items-center gap-1.5 text-[14px] text-foreground/70 hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to sign in
      </Link>

      {!hasPhone ? (
        <>
          <AuthFormHeader
            title="Add your phone"
            description="Lookup needs a mobile number on this account before you can sign in."
          />
          <form className="space-y-5" onSubmit={(event) => void submitPhone(event)}>
            <PhoneNumberFields
              id="mfa-phone"
              countryIso={phoneCountryIso}
              onCountryIsoChange={setPhoneCountryIso}
              nationalNumber={phoneDraft}
              onNationalNumberChange={setPhoneDraft}
              disabled={busy}
            />
            {message ? <AuthNote tone="warning">{message}</AuthNote> : null}
            <div className="flex justify-end">
              <AuthPrimaryButton disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Continue
              </AuthPrimaryButton>
            </div>
          </form>
        </>
      ) : channel === "choose" ? (
        <>
          <AuthFormHeader
            title="Get a sign-in code"
            description="We'll send a 6-digit code. Choose phone or email."
          />
          {message ? <AuthNote tone="warning">{message}</AuthNote> : null}
          <div className="space-y-3">
            <AuthSecondaryButton
              disabled={busy}
              onClick={() => void sendTo("sms")}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Text {maskedPhone ?? "my phone"}
            </AuthSecondaryButton>
            <AuthSecondaryButton
              disabled={busy}
              onClick={() => void sendTo("email")}
            >
              Email {maskedEmail ?? "me"}
            </AuthSecondaryButton>
          </div>
        </>
      ) : (
        <>
          <AuthFormHeader
            title={channel === "sms" ? "Check your phone" : "Check your email"}
            description={`Enter the 6-digit code we sent to ${
              channel === "sms" ? maskedPhone ?? "your phone" : maskedEmail ?? "your email"
            }.`}
          />
          <form className="space-y-5" onSubmit={(event) => void submitCode(event)}>
            <AuthField label="Code" htmlFor="mfa-code" required>
              <input
                id="mfa-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className={`${AUTH_INPUT_CLASS} text-center tracking-[0.35em]`}
              />
            </AuthField>
            {devCode ? <AuthNote tone="warning">Dev code: {devCode}</AuthNote> : null}
            {message ? <AuthNote tone="warning">{message}</AuthNote> : null}
            <div className="flex justify-end">
              <AuthPrimaryButton disabled={busy || code.length !== 6}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Continue
              </AuthPrimaryButton>
            </div>
          </form>
          <div className="flex flex-col gap-2 text-[14px] text-foreground/70">
            <button
              type="button"
              className="text-left underline hover:text-foreground"
              onClick={() => {
                if (channel === "sms" || channel === "email") {
                  void sendTo(channel, "New code sent.");
                }
              }}
            >
              Resend code
            </button>
            {channel === "sms" ? (
              <button
                type="button"
                className="text-left underline hover:text-foreground"
                onClick={() => void sendTo("email", "New code sent.")}
              >
                Email me a code instead
              </button>
            ) : (
              <button
                type="button"
                className="text-left underline hover:text-foreground"
                onClick={() => void sendTo("sms", "New code sent.")}
              >
                Text me a code instead
              </button>
            )}
          </div>
        </>
      )}
    </AuthPageShell>
  );
}
