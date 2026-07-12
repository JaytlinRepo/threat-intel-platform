"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn, signOut, useSession } from "next-auth/react";
import { ArrowRight, KeyRound, Loader2, Shield } from "lucide-react";
import { PasswordInput } from "@/components/auth/password-input";
import {
  AUTH_INPUT_CLASS,
  AuthField,
  AuthFormHeader,
  AuthNote,
  AuthOrDivider,
  AuthPageShell,
  AuthPrimaryButton,
  AuthSecondaryButton,
  AuthSwitchPanel,
} from "@/components/auth/auth-page-shell";
import { loginErrorMessage } from "@/lib/auth/login-errors";
import { signInWithOAuthRedirect } from "@/lib/auth/google-popup-signin";
import { isLookupCallbackUrl, LOOKUP_HOME_PATH } from "@/lib/lookup-product";
import { sanitizeAppCallbackUrl } from "@/lib/auth/safe-callback-url";
import { resolveAuthenticatedHomeAction } from "@/app/login/actions";
import { useStore } from "@/lib/store";
import { ROLE_LABEL } from "@/lib/rbac";
import {
  DEFAULT_DEMO_ADMIN_ID,
  DEFAULT_DEMO_DEVELOPER_ID,
  DEFAULT_DEMO_USER_ID,
} from "@/lib/demo-session";
import { THREATGRID_PLATFORM_ADMIN_TITLE } from "@/lib/copy/admin-terminology";
import { BRAND_WORDMARK } from "@/lib/brand";
import type { User } from "@/lib/types";

const DEMO_USER_IDS = new Set([
  DEFAULT_DEMO_USER_ID,
  DEFAULT_DEMO_DEVELOPER_ID,
  DEFAULT_DEMO_ADMIN_ID,
]);

export function LoginForm({
  entraEnabled,
  entraReady,
  passwordLoginEnabled,
  signupEnabled,
  demoLoginEnabled,
  platformAdminLogin,
  googleEnabled,
  microsoftEnabled,
}: {
  entraEnabled: boolean;
  entraReady: boolean;
  passwordLoginEnabled: boolean;
  signupEnabled: boolean;
  demoLoginEnabled: boolean;
  platformAdminLogin: User | null;
  googleEnabled: boolean;
  microsoftEnabled: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();
  const users = useStore((s) => s.users);
  const setCurrentUser = useStore((s) => s.setCurrentUser);
  const [busy, setBusy] = useState(false);
  const [busyMethod, setBusyMethod] = useState<
    null | "google" | "microsoft" | "entra" | "password" | "demo"
  >(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [urlErrorDismissed, setUrlErrorDismissed] = useState(false);
  const [continueStalled, setContinueStalled] = useState(false);

  function startBusy(method: NonNullable<typeof busyMethod>) {
    setBusyMethod(method);
    setBusy(true);
  }

  function stopBusy() {
    setBusy(false);
    setBusyMethod(null);
  }

  const callbackUrl = sanitizeAppCallbackUrl(
    searchParams.get("callbackUrl"),
    "/home"
  );
  const lookupSignIn = isLookupCallbackUrl(callbackUrl);
  const forceReauth = searchParams.get("reauth") === "1";
  // Lookup sign-in never uses the "switch account" parking screen — a leftover
  // session should continue into /lookup, not show "Signed in as…" on the form.
  const allowSwitchAccount = forceReauth && !lookupSignIn;
  const passwordResetSuccess = searchParams.get("reset") === "1";
  const justVerified = searchParams.get("verified") === "1";
  const justSignedOut = searchParams.get("signedOut") === "1";
  const alreadySignedIn = status === "authenticated" && Boolean(session?.userId);
  const errorMessage =
    urlErrorDismissed || alreadySignedIn
      ? null
      : loginErrorMessage(searchParams.get("error"));

  function clearLoginUrlError() {
    setUrlErrorDismissed(true);
    setPasswordError(null);
    const hasError = Boolean(searchParams.get("error"));
    const hasSignedOut = searchParams.get("signedOut") === "1";
    if (!hasError && !hasSignedOut) return;
    const next = new URLSearchParams(searchParams.toString());
    next.delete("error");
    next.delete("signedOut");
    const query = next.toString();
    router.replace(query ? `/login?${query}` : "/login");
  }

  useEffect(() => {
    const prefill = searchParams.get("email")?.trim();
    if (prefill) setEmail(prefill);
  }, [searchParams]);

  // A new failure in the URL should surface again after a dismissed prior error.
  const urlErrorCode = searchParams.get("error");
  useEffect(() => {
    if (urlErrorCode) setUrlErrorDismissed(false);
  }, [urlErrorCode]);

  const demoUsers = useMemo(
    () => users.filter((u) => DEMO_USER_IDS.has(u.id)),
    [users]
  );

  // Soft client transitions can stall on a cold compile (first /home after a
  // cache wipe). Hard navigation always leaves this spinner screen.
  function navigateAfterAuth(dest: string) {
    window.location.assign(dest);
  }

  // Already signed in → go to the right product. Never show the form underneath.
  useEffect(() => {
    if (allowSwitchAccount || !alreadySignedIn) return;
    let cancelled = false;
    setContinueStalled(false);
    const fallback = lookupSignIn ? callbackUrl : callbackUrl || "/home";
    const stallTimer = window.setTimeout(() => {
      if (!cancelled) setContinueStalled(true);
    }, 4000);
    const fallbackTimer = window.setTimeout(() => {
      if (!cancelled) navigateAfterAuth(fallback);
    }, 8000);
    void resolveAuthenticatedHomeAction(callbackUrl)
      .then((dest) => {
        if (cancelled) return;
        // Unclassified sessions come back to /login — clear the cookie so the
        // form can render instead of looping "Taking you to…" forever.
        if (dest.startsWith("/login")) {
          void signOut({ callbackUrl: dest });
          return;
        }
        navigateAfterAuth(dest);
      })
      .catch(() => {
        if (!cancelled) navigateAfterAuth(fallback);
      })
      .finally(() => {
        window.clearTimeout(fallbackTimer);
      });
    return () => {
      cancelled = true;
      window.clearTimeout(stallTimer);
      window.clearTimeout(fallbackTimer);
    };
  }, [
    allowSwitchAccount,
    alreadySignedIn,
    session?.productKind,
    callbackUrl,
    lookupSignIn,
  ]);

  async function goAfterSignIn() {
    const dest = await resolveAuthenticatedHomeAction(callbackUrl);
    if (dest.startsWith("/login")) {
      void signOut({ callbackUrl: dest });
      return;
    }
    navigateAfterAuth(dest);
  }

  async function signInAs(userId: string) {
    startBusy("demo");
    setCurrentUser(userId);
    try {
      const result = await signIn("demo", { userId, redirect: false });
      if (result?.ok) {
        await goAfterSignIn();
        return;
      }
    } catch {
      // Demo credentials unavailable without AUTH_SECRET — Zustand still works for preview.
    }
    setTimeout(() => {
      void goAfterSignIn();
    }, 350);
  }

  async function signInWithEntra() {
    if (!entraReady) return;
    clearLoginUrlError();
    startBusy("entra");
    // productKind is only known after the OAuth round-trip; middleware sends
    // analyst_ide tenants away from enterprise paths if callback is /home.
    await signIn("azure-ad", { callbackUrl });
  }

  function signInWithGoogle() {
    if (!googleEnabled || busy) return;
    clearLoginUrlError();
    startBusy("google");
    const dest = lookupSignIn ? callbackUrl : LOOKUP_HOME_PATH;
    void (async () => {
      const outcome = await signInWithOAuthRedirect("google", dest);
      if (outcome === "redirect") return;
      setPasswordError("Google sign-in failed. Try again.");
      stopBusy();
    })();
  }

  function signInWithMicrosoftLookup() {
    if (!microsoftEnabled || busy) return;
    clearLoginUrlError();
    startBusy("microsoft");
    const dest = lookupSignIn ? callbackUrl : LOOKUP_HOME_PATH;
    void (async () => {
      const outcome = await signInWithOAuthRedirect("microsoft", dest);
      if (outcome === "redirect") return;
      setPasswordError("Microsoft sign-in failed. Try again.");
      stopBusy();
    })();
  }

  async function signInWithPassword(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    clearLoginUrlError();
    startBusy("password");
    const result = await signIn("credentials", {
      email: email.trim(),
      password,
      redirect: false,
    });
    if (result?.ok) {
      await goAfterSignIn();
      return;
    }
    setPasswordError(
      result?.error && /too many sign-in attempts/i.test(result.error)
        ? result.error
        : "Incorrect email or password."
    );
    stopBusy();
  }

  const showEntra = entraEnabled && !lookupSignIn;
  // Google / Lookup Microsoft are Lookup-only auth, but show on plain /login too
  // so marketing "Sign In" isn't a dead end when ENTERPRISE_APP_ENABLED is on.
  const showGoogle = googleEnabled;
  const showMicrosoftLookup = microsoftEnabled;
  const showPassword = passwordLoginEnabled;
  const showDemo = demoLoginEnabled && !lookupSignIn;
  // Env-gated (OPS_CONSOLE + PLATFORM_OPERATOR_ALLOW_DEMO); show on local /login without ?ops=1.
  const showPlatformAdmin = platformAdminLogin != null && !lookupSignIn;
  const showSocial = showEntra || showGoogle || showMicrosoftLookup;
  const showAnyMethod = showSocial || showPassword || showDemo || showPlatformAdmin;

  // Enterprise-only switch-account mode. Lookup always continues instead.
  if (alreadySignedIn && allowSwitchAccount) {
    return (
      <AuthPageShell wordmark={BRAND_WORDMARK}>
        <AuthFormHeader
          title="You're signed in"
          description={
            session?.user?.email
              ? `Continue as ${session.user.email}, or sign out to use a different account.`
              : "Continue with your current session, or sign out to use a different account."
          }
        />
        <div className="flex flex-col gap-3">
          <AuthPrimaryButton
            type="button"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void goAfterSignIn();
            }}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Continue
          </AuthPrimaryButton>
          <AuthSecondaryButton
            type="button"
            disabled={busy}
            onClick={() => void signOut({ callbackUrl: "/login" })}
          >
            Use a different account
          </AuthSecondaryButton>
        </div>
      </AuthPageShell>
    );
  }

  if (alreadySignedIn) {
    const fallback = lookupSignIn ? callbackUrl : callbackUrl || "/home";
    return (
      <AuthPageShell wordmark={BRAND_WORDMARK}>
        <div className="flex flex-col items-center justify-center gap-4 py-16 text-[15px] text-[#D6D8D8]/70">
          <div className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            {lookupSignIn ? "Taking you to Lookup…" : "Signing you in…"}
          </div>
          {continueStalled ? (
            <div className="flex flex-col items-center gap-3">
              <AuthPrimaryButton
                type="button"
                onClick={() => navigateAfterAuth(fallback)}
              >
                Continue
              </AuthPrimaryButton>
              <AuthSecondaryButton
                type="button"
                onClick={() => void signOut({ callbackUrl: "/login" })}
              >
                Sign out
              </AuthSecondaryButton>
            </div>
          ) : null}
        </div>
      </AuthPageShell>
    );
  }

  return (
    <AuthPageShell
      wordmark={BRAND_WORDMARK}
      footerNote={
        <>
          By signing in you agree to our{" "}
          <Link href="/legal/terms" className="underline hover:text-[#D6D8D8]/80">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/legal/privacy" className="underline hover:text-[#D6D8D8]/80">
            Privacy Policy
          </Link>
          . Tenant administrators also accept the{" "}
          <Link href="/legal/dpa" className="underline hover:text-[#D6D8D8]/80">
            DPA
          </Link>{" "}
          on first use.
        </>
      }
    >
      <AuthFormHeader
        title="Sign In"
        description={
          lookupSignIn
            ? showSocial && showPassword
              ? "Continue with Google or Microsoft, or sign in with email and password."
              : showSocial
                ? "Continue with Google or Microsoft."
                : "Use the email and password for your Lookup account."
            : showEntra && (showGoogle || showMicrosoftLookup) && showPassword
              ? "Work Microsoft is enterprise SSO. Google / Microsoft (Lookup) are for personal Lookup accounts."
              : showEntra && showPassword
                ? "Continue with your work Microsoft account, or email and password."
                : showSocial && showPassword
                  ? "Continue with Google or Microsoft for Lookup, or email and password."
                  : showEntra
                    ? "Use your work account via Microsoft Entra ID."
                    : showSocial
                      ? "Continue with Google or Microsoft for Lookup."
                      : "Use the email and password for your account."
        }
      />

      {passwordResetSuccess && (
        <AuthNote tone="success">Your password was updated. Sign in with your new password.</AuthNote>
      )}

      {justVerified && (
        <AuthNote tone="success">
          Account verified. Sign in with your password to continue.
        </AuthNote>
      )}

      {justSignedOut && !alreadySignedIn && (
        <AuthNote tone="success">Signed out.</AuthNote>
      )}

      {errorMessage && <AuthNote tone="error">{errorMessage}</AuthNote>}

      {(showSocial || showPassword) && (
        <div className="space-y-5">
          {showEntra && (
            <>
              {!entraReady && (
                <AuthNote tone="warning">
                  Entra credentials are set, but this deployment still needs{" "}
                  <code className="font-mono text-[12px]">DATABASE_URL</code> so we can map your
                  Microsoft email to a tenant user.
                </AuthNote>
              )}
              <AuthSecondaryButton
                disabled={busy || !entraReady}
                onClick={() => void signInWithEntra()}
              >
                {busyMethod === "entra" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {showMicrosoftLookup ? "Continue with work Microsoft" : "Continue with Microsoft"}
              </AuthSecondaryButton>
            </>
          )}

          {showGoogle && (
            <AuthSecondaryButton disabled={busy} onClick={signInWithGoogle}>
              {busyMethod === "google" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Continue with Google
            </AuthSecondaryButton>
          )}

          {showMicrosoftLookup && (
            <AuthSecondaryButton disabled={busy} onClick={signInWithMicrosoftLookup}>
              {busyMethod === "microsoft" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {showEntra ? "Continue with Microsoft (Lookup)" : "Continue with Microsoft"}
            </AuthSecondaryButton>
          )}

          {showSocial && showPassword && <AuthOrDivider />}

          {showPassword && (
            <form className="space-y-4" onSubmit={signInWithPassword}>
              <AuthField label="Email" htmlFor="login-email" required>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  required
                  placeholder="Fill in your email…"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={AUTH_INPUT_CLASS}
                />
              </AuthField>
              <AuthField label="Password" htmlFor="login-password" required>
                <div className="space-y-2">
                  <PasswordInput
                    id="login-password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={setPassword}
                    className={AUTH_INPUT_CLASS}
                  />
                  <div className="flex justify-end">
                    <Link
                      href="/login/forgot-password"
                      className="text-[13px] text-[#D6D8D8]/60 underline hover:text-[#D6D8D8]"
                    >
                      Forgot password?
                    </Link>
                  </div>
                </div>
              </AuthField>
              {passwordError && <AuthNote tone="error">{passwordError}</AuthNote>}
              <div className="flex justify-end pt-1">
                <AuthPrimaryButton disabled={busy}>
                  {busyMethod === "password" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Sign In
                </AuthPrimaryButton>
              </div>
            </form>
          )}
        </div>
      )}

      {showPlatformAdmin && (
        <div className="space-y-4 rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-5">
          <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.16em] text-amber-200/80">
            <Shield className="h-3 w-3" />
            {THREATGRID_PLATFORM_ADMIN_TITLE}
          </div>
          <p className="text-[14px] text-[#D6D8D8]/70">
            Application owner console — customer enrollment and enrichment health.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => signInAs(platformAdminLogin.id)}
            className="group flex w-full items-center gap-3 rounded-xl border border-amber-500/20 bg-background/40 px-3 py-3 text-left hover:border-amber-500/35 disabled:opacity-70"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-500/15 text-[13px] font-semibold text-amber-100/90">
              {initials(platformAdminLogin.fullName)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-medium">{platformAdminLogin.fullName}</div>
              <div className="text-[13px] text-[#D6D8D8]/65">{platformAdminLogin.email}</div>
            </div>
            {busyMethod === "demo" ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#D6D8D8]/55" />
            ) : (
              <ArrowRight className="h-3.5 w-3.5 text-[#D6D8D8]/55" />
            )}
          </button>
        </div>
      )}

      {showDemo && (
        <div className="space-y-4 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-5">
          <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.16em] text-[#D6D8D8]/55">
            <KeyRound className="h-3 w-3" />
            Demo access
          </div>
          <p className="text-[14px] text-[#D6D8D8]/65">
            {showEntra
              ? "Local preview without Entra — seeded users only."
              : "Skip auth and explore the platform as a seeded user."}
          </p>
          <div className="space-y-2">
            {demoUsers.map((u) => (
              <button
                key={u.id}
                type="button"
                disabled={busy}
                onClick={() => signInAs(u.id)}
                className="group flex w-full items-center gap-3 rounded-xl border border-transparent bg-white/[0.03] px-3 py-3 text-left hover:border-white/12 disabled:opacity-70"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-[13px] font-semibold text-[#D6D8D8]/80">
                  {initials(u.fullName)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-medium">{u.fullName}</div>
                  <div className="text-[13px] text-[#D6D8D8]/60">
                    {u.team} · {ROLE_LABEL[u.role]} · Acme
                  </div>
                </div>
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#D6D8D8]/55" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5 text-[#D6D8D8]/55" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {!showAnyMethod && (
        <AuthNote>No sign-in methods are configured for this deployment.</AuthNote>
      )}

      {signupEnabled && (
        <AuthSwitchPanel
          title="New here?"
          description={
            lookupSignIn
              ? "Create a Lookup account to start researching indicators."
              : "Create an account to get started."
          }
          action={
            <Link
              href="/signup"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/14 bg-transparent px-5 text-[15px] font-medium text-[#D6D8D8] transition-colors hover:border-white/30 hover:bg-white/[0.04]"
            >
              {lookupSignIn ? "Create a Lookup account" : "Sign Up"}
            </Link>
          }
        />
      )}
    </AuthPageShell>
  );
}

function initials(name: string): string {
  return name
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
