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
import {
  isAuthActionFailure,
  passwordSignInErrorMessage,
} from "@/lib/auth/action-error";
import { loginErrorMessage } from "@/lib/auth/login-errors";
import { signInWithOAuthRedirect } from "@/lib/auth/google-popup-signin";
import { isLookupCallbackUrl, LOOKUP_HOME_PATH } from "@/lib/lookup-product";
import { sanitizeAppCallbackUrl } from "@/lib/auth/safe-callback-url";
import { resolveAuthenticatedHomeAction } from "@/app/login/actions";
import { beginPasswordSignInAction } from "@/app/login/mfa/actions";
import { MFA_PATH } from "@/lib/auth/mfa-required";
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

  function navigateAfterAuth(dest: string) {
    window.location.assign(dest);
  }

  // Client fallback if the server redirect did not run (e.g. session landed
  // after SSR). No spinner / Continue parking screen — leave immediately.
  useEffect(() => {
    if (allowSwitchAccount || !alreadySignedIn) return;
    let cancelled = false;
    const fallback = lookupSignIn ? callbackUrl : callbackUrl || "/home";
    void resolveAuthenticatedHomeAction(callbackUrl)
      .then((dest) => {
        if (cancelled) return;
        if (dest.startsWith("/login")) {
          void signOut({ callbackUrl: dest });
          return;
        }
        navigateAfterAuth(dest);
      })
      .catch(() => {
        if (!cancelled) navigateAfterAuth(fallback);
      });
    return () => {
      cancelled = true;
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
    try {
      const result = await beginPasswordSignInAction(email.trim(), password);
      if (isAuthActionFailure(result)) {
        setPasswordError(passwordSignInErrorMessage(result.error));
        return;
      }
      if ("sessionReady" in result && result.sessionReady) {
        const signed = await signIn("credentials", {
          email: email.trim(),
          password,
          redirect: false,
        });
        if (signed?.ok) {
          await goAfterSignIn();
          return;
        }
        setPasswordError("Sign-in failed. Check your connection and try again.");
        return;
      }
      if (!("publicToken" in result) || !("channel" in result)) {
        setPasswordError("Sign-in failed. Check your connection and try again.");
        return;
      }
      const next = new URLSearchParams();
      next.set("pending", result.publicToken);
      next.set("channel", result.channel);
      if (result.maskedPhone) next.set("phone", result.maskedPhone);
      if ("maskedEmail" in result && result.maskedEmail) {
        next.set("email", result.maskedEmail);
      }
      if (result.devCode) sessionStorage.setItem("lookup_mfa_dev_code", result.devCode);
      else sessionStorage.removeItem("lookup_mfa_dev_code");
      router.push(`${MFA_PATH}?${next.toString()}`);
      return;
    } catch {
      setPasswordError("Sign-in failed. Check your connection and try again.");
    }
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
    return null;
  }

  return (
    <AuthPageShell
      wordmark={BRAND_WORDMARK}
      footerNote={
        <>
          By signing in you agree to our{" "}
          <Link href="/legal/terms" className="underline hover:text-foreground/80">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/legal/privacy" className="underline hover:text-foreground/80">
            Privacy Policy
          </Link>
          . Tenant administrators also accept the{" "}
          <Link href="/legal/dpa" className="underline hover:text-foreground/80">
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
                      className="text-[13px] text-foreground/65 underline decoration-foreground/30 underline-offset-2 hover:text-foreground visited:text-foreground/65"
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
          <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.16em] text-amber-900 dark:text-amber-200/80">
            <Shield className="h-3 w-3" />
            {THREATGRID_PLATFORM_ADMIN_TITLE}
          </div>
          <p className="text-[14px] text-foreground/70">
            Application owner console — customer enrollment and enrichment health.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => signInAs(platformAdminLogin.id)}
            className="group flex w-full items-center gap-3 rounded-xl border border-amber-500/20 bg-background/40 px-3 py-3 text-left hover:border-amber-500/35 disabled:opacity-70"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-500/15 text-[13px] font-semibold text-amber-950 dark:text-amber-950 dark:text-amber-100/90">
              {initials(platformAdminLogin.fullName)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-medium">{platformAdminLogin.fullName}</div>
              <div className="text-[13px] text-foreground/65">{platformAdminLogin.email}</div>
            </div>
            {busyMethod === "demo" ? (
              <Loader2 className="h-4 w-4 animate-spin text-foreground/55" />
            ) : (
              <ArrowRight className="h-3.5 w-3.5 text-foreground/55" />
            )}
          </button>
        </div>
      )}

      {showDemo && (
        <div className="space-y-4 rounded-2xl border border-dashed border-foreground/15 bg-foreground/[0.02] p-5">
          <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.16em] text-foreground/55">
            <KeyRound className="h-3 w-3" />
            Demo access
          </div>
          <p className="text-[14px] text-foreground/65">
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
                className="group flex w-full items-center gap-3 rounded-xl border border-transparent bg-foreground/[0.03] px-3 py-3 text-left hover:border-foreground/12 disabled:opacity-70"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-foreground/[0.06] text-[13px] font-semibold text-foreground/80">
                  {initials(u.fullName)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-medium">{u.fullName}</div>
                  <div className="text-[13px] text-foreground/60">
                    {u.team} · {ROLE_LABEL[u.role]} · Acme
                  </div>
                </div>
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin text-foreground/55" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5 text-foreground/55" />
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
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-foreground/14 bg-transparent px-5 text-[15px] font-medium text-foreground transition-colors hover:border-foreground/30 hover:bg-foreground/[0.04]"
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
