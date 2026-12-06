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
} from "@/components/auth/auth-page-shell";
import { BRAND_WORDMARK } from "@/lib/brand";
import { isAuthActionFailure } from "@/lib/auth/action-error";
import {
  resendMfaCodeAction,
  startSessionMfaAction,
  verifyMfaCodeAction,
} from "@/app/login/mfa/actions";
import { resolveAuthenticatedHomeAction } from "@/app/login/actions";

export function MfaChallengeForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();
  const pendingFromUrl = searchParams.get("pending")?.trim() ?? "";

  const [publicToken, setPublicToken] = useState(pendingFromUrl);
  const [maskedEmail, setMaskedEmail] = useState<string | null>(searchParams.get("email"));
  const [devCode, setDevCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [bootBusy, setBootBusy] = useState(!pendingFromUrl);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const stored = sessionStorage.getItem("lookup_mfa_dev_code");
    if (stored) setDevCode(stored);
  }, []);

  useEffect(() => {
    if (pendingFromUrl) {
      setBootBusy(false);
      return;
    }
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
    maskedEmail?: string | null;
    devCode?: string;
  }) {
    setPublicToken(result.publicToken);
    setMaskedEmail(result.maskedEmail ?? null);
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

  async function resend(notice = "New code sent.") {
    if (!publicToken || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await resendMfaCodeAction(publicToken, "email");
      if (isAuthActionFailure(result)) {
        setMessage(result.error);
        return;
      }
      if (!("publicToken" in result)) return;
      applyChallenge(result);
      setCode("");
      setMessage(notice);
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

      <AuthFormHeader
        title="Check your email"
        description={`Enter the 6-digit code we sent to ${maskedEmail ?? "the email on this account"}.`}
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
      <button
        type="button"
        className="mt-3 text-left text-[14px] text-foreground/70 underline hover:text-foreground"
        onClick={() => void resend()}
      >
        Resend code
      </button>
    </AuthPageShell>
  );
}
