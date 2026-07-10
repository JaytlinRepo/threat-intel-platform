"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn, signOut, useSession } from "next-auth/react";
import { AlertCircle, ArrowRight, KeyRound, Loader2, Shield } from "lucide-react";
import { PasswordInput } from "@/components/auth/password-input";
import { AppFooter } from "@/components/shell/app-footer";
import { loginErrorMessage } from "@/lib/auth/login-errors";
import { isLookupCallbackUrl } from "@/lib/lookup-product";
import { useStore } from "@/lib/store";
import { ROLE_LABEL } from "@/lib/rbac";
import { DEFAULT_DEMO_ADMIN_ID, DEFAULT_DEMO_USER_ID, GLOBEX_DEMO_ADMIN_ID, GLOBEX_DEMO_USER_ID } from "@/lib/demo-session";
import { THREATGRID_PLATFORM_ADMIN_TITLE } from "@/lib/copy/admin-terminology";
import { BRAND_WORDMARK } from "@/lib/brand";
import type { User } from "@/lib/types";

const DEMO_USER_IDS = new Set([
  DEFAULT_DEMO_USER_ID,
  DEFAULT_DEMO_ADMIN_ID,
  GLOBEX_DEMO_USER_ID,
  GLOBEX_DEMO_ADMIN_ID,
]);

export function LoginForm({
  entraEnabled,
  entraReady,
  passwordLoginEnabled,
  signupEnabled,
  demoLoginEnabled,
  platformAdminLogin,
}: {
  entraEnabled: boolean;
  entraReady: boolean;
  passwordLoginEnabled: boolean;
  signupEnabled: boolean;
  demoLoginEnabled: boolean;
  platformAdminLogin: User | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();
  const users = useStore((s) => s.users);
  const setCurrentUser = useStore((s) => s.setCurrentUser);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const callbackUrl = searchParams.get("callbackUrl") || "/home";
  const lookupSignIn = isLookupCallbackUrl(callbackUrl);
  const forceReauth = searchParams.get("reauth") === "1";
  const passwordResetSuccess = searchParams.get("reset") === "1";
  const errorMessage = loginErrorMessage(searchParams.get("error"));

  const sessionMatchesCallback =
    status === "authenticated" &&
    Boolean(session?.userId) &&
    (lookupSignIn
      ? session?.productKind === "analyst_ide"
      : session?.productKind !== "analyst_ide");

  const demoUsers = useMemo(
    () => users.filter((u) => DEMO_USER_IDS.has(u.id)),
    [users]
  );

  useEffect(() => {
    if (forceReauth || !sessionMatchesCallback) return;
    router.replace(callbackUrl);
  }, [forceReauth, sessionMatchesCallback, router, callbackUrl]);

  async function signInAs(userId: string) {
    setBusy(true);
    setCurrentUser(userId);
    try {
      const result = await signIn("demo", { userId, redirect: false });
      if (result?.ok) {
        router.push(callbackUrl);
        return;
      }
    } catch {
      // Demo credentials unavailable without AUTH_SECRET — Zustand still works for preview.
    }
    setTimeout(() => router.push(callbackUrl), 350);
  }

  async function signInWithEntra() {
    if (!entraReady) return;
    setBusy(true);
    await signIn("azure-ad", { callbackUrl });
  }

  async function signInWithPassword(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setPasswordError(null);
    setBusy(true);
    const result = await signIn("credentials", {
      email: email.trim(),
      password,
      redirect: false,
    });
    if (result?.ok) {
      router.push(callbackUrl);
      return;
    }
    setPasswordError("Incorrect email or password.");
    setBusy(false);
  }

  const showEntra = entraEnabled && !lookupSignIn;
  const showPassword = passwordLoginEnabled;
  const showDemo = demoLoginEnabled && !lookupSignIn;
  // Owner console entry stays off the customer-facing page — reach it via /login?ops=1.
  const showPlatformAdmin =
    platformAdminLogin && !lookupSignIn && searchParams.get("ops") === "1";
  const showAnyMethod = showEntra || showPassword || showDemo || showPlatformAdmin;

  return (
    <div className="min-h-screen bg-card text-[#D6D8D8] flex flex-col">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="relative inline-flex h-7 w-7 items-center justify-center">
              <span className="absolute inset-0 rounded-full border-[3px] border-[#D6D8D8]" />
              <span className="absolute left-1/2 top-1/2 h-[3px] w-2.5 -translate-x-1/2 -translate-y-1/2 bg-card" />
            </span>
            <span className="text-base font-semibold tracking-[0.04em] text-[#D6D8D8]">{BRAND_WORDMARK}</span>
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-16">
        <div className="w-full max-w-md space-y-6">
          {forceReauth && status === "authenticated" && session?.user?.email && (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-[14px] text-[#D6D8D8]/75">
              Signed in as <span className="font-medium text-[#D6D8D8]">{session.user.email}</span>.
              {" "}
              <button
                type="button"
                className="underline hover:text-[#D6D8D8]"
                onClick={() => void signOut({ callbackUrl: window.location.href })}
              >
                Sign out
              </button>{" "}
              to use a different account.
            </div>
          )}

          {passwordResetSuccess && (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] px-4 py-3 text-[14px] text-emerald-100/90">
              Your password was updated. Sign in with your new password.
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex gap-3 rounded-xl border border-red-500/30 bg-red-500/[0.08] px-4 py-3 text-[14px] text-red-100/90"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{errorMessage}</p>
            </div>
          )}

          {(showEntra || showPassword) && (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 md:p-8">
              <h1 className="text-[28px] font-medium tracking-[-0.02em] text-[#D6D8D8]">
                {lookupSignIn ? "Sign in to Lookup" : "Sign in"}
              </h1>
              <p className="mt-2 text-[15px] text-[#D6D8D8]/70">
                {lookupSignIn
                  ? "Use the email and password for your Lookup account."
                  : showEntra && showPassword
                    ? "Use your organization Microsoft account, or sign in with email and password."
                    : showEntra
                      ? "Use your work account via Microsoft Entra ID. Your email must match a provisioned platform user."
                      : "Use the email and password for your account."}
              </p>

              {showEntra && (
                <>
                  {!entraReady && (
                    <p className="mt-3 rounded-md border border-amber-500/25 bg-amber-500/[0.08] px-3 py-2 text-[13px] text-amber-100/90">
                      Entra credentials are set, but this deployment still needs{" "}
                      <code className="font-mono text-[12px]">DATABASE_URL</code> so we can map your
                      Microsoft email to a tenant user.
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={busy || !entraReady}
                    onClick={() => void signInWithEntra()}
                    className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#D6D8D8] px-4 py-2.5 text-[15px] font-medium text-[#0F1523] hover:bg-white disabled:opacity-70"
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Continue with Microsoft
                  </button>
                </>
              )}

              {showEntra && passwordLoginEnabled && (
                <div className="my-6 flex items-center gap-3">
                  <span className="h-px flex-1 bg-white/10" />
                  <span className="text-[13px] text-[#D6D8D8]/55">or</span>
                  <span className="h-px flex-1 bg-white/10" />
                </div>
              )}

              {showPassword && (
                <form className="space-y-3" onSubmit={signInWithPassword}>
                  <div>
                    <label
                      htmlFor="login-email"
                      className="mb-1 block text-[13px] text-[#D6D8D8]/70"
                    >
                      Email
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="username"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-md border border-white/10 bg-card px-3 py-2.5 text-[15px] text-[#D6D8D8] outline-none focus:border-white/30"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label
                        htmlFor="login-password"
                        className="block text-[13px] text-[#D6D8D8]/70"
                      >
                        Password
                      </label>
                      <Link
                        href="/login/forgot-password"
                        className="text-[13px] text-[#D6D8D8]/70 underline hover:text-[#D6D8D8]"
                      >
                        Forgot password?
                      </Link>
                    </div>
                    <PasswordInput
                      id="login-password"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={setPassword}
                    />
                  </div>
                  {passwordError && (
                    <p className="text-[13px] text-red-100/90">{passwordError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#D6D8D8] px-4 py-2.5 text-[15px] font-medium text-[#0F1523] hover:bg-white disabled:opacity-70"
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    Sign in
                  </button>
                </form>
              )}

              {signupEnabled && (
                <p className="mt-4 text-[14px] text-[#D6D8D8]/70">
                  New here?{" "}
                  <Link href="/signup" className="underline hover:text-[#D6D8D8]">
                    {lookupSignIn ? "Create a Lookup account" : "Create an account"}
                  </Link>
                </p>
              )}
            </div>
          )}

          {showPlatformAdmin && (
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-6 md:p-8">
              <div className="flex items-center gap-2 text-[13px] uppercase tracking-[0.18em] text-amber-200/80">
                <Shield className="h-3 w-3" />
                {THREATGRID_PLATFORM_ADMIN_TITLE}
              </div>
              <h2 className="mt-3 text-[22px] font-medium tracking-[-0.02em] text-[#D6D8D8]">
                Platform owner sign-in
              </h2>
              <p className="mt-2 text-[15px] text-[#D6D8D8]/70">
                Application owner console — customer enrollment and enrichment health.
                Not visible to customer tenant admins.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => signInAs(platformAdminLogin.id)}
                className="group mt-6 flex w-full items-center gap-3 rounded-md border border-amber-500/20 bg-card px-3 py-3 text-left hover:border-amber-500/35 hover:shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all disabled:opacity-70"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-500/15 text-[13px] font-semibold text-amber-100/90">
                  {initials(platformAdminLogin.fullName)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-medium text-[#D6D8D8]">
                    {platformAdminLogin.fullName}
                  </div>
                  <div className="text-[13px] text-[#D6D8D8]/70">
                    {platformAdminLogin.email} · Application owner
                  </div>
                </div>
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#D6D8D8]/55" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5 text-[#D6D8D8]/55 group-hover:text-[#D6D8D8]" />
                )}
              </button>
            </div>
          )}

          {showDemo && (
            <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-6 md:p-8">
              <div className="flex items-center gap-2 text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
                <KeyRound className="h-3 w-3" />
                Demo access
              </div>
              <h2 className="mt-3 text-[22px] font-medium tracking-[-0.02em] text-[#D6D8D8]">
                {showEntra ? "Or choose a demo persona" : "Choose a persona"}
              </h2>
              <p className="mt-2 text-[15px] text-[#D6D8D8]/70">
                {showEntra
                  ? "Local preview without Entra — seeded users only."
                  : "Skip auth and explore the platform as a seeded user."}
              </p>

              <div className="mt-6 space-y-2">
                {demoUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    disabled={busy}
                    onClick={() => signInAs(u.id)}
                    className="group flex w-full items-center gap-3 rounded-md border border-transparent bg-card px-3 py-3 text-left hover:border-white/10 hover:shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all disabled:opacity-70"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-[13px] font-semibold text-[#D6D8D8]/80">
                      {initials(u.fullName)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-medium text-[#D6D8D8]">{u.fullName}</div>
                      <div className="text-[13px] text-[#D6D8D8]/70">
                        {u.team} · {ROLE_LABEL[u.role]}
                        {u.id.startsWith("u_globex") ? " · Globex" : " · Acme"}
                      </div>
                    </div>
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[#D6D8D8]/55" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5 text-[#D6D8D8]/55 group-hover:text-[#D6D8D8]" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!showAnyMethod && (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 text-center text-[15px] text-[#D6D8D8]/70">
              No sign-in methods are configured for this deployment.
            </div>
          )}

          <p className="text-center text-[13px] leading-relaxed text-[#D6D8D8]/55">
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
          </p>
        </div>
      </main>
      <div className="px-6 pb-8 md:px-10">
        <AppFooter />
      </div>
    </div>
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
