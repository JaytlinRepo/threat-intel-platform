"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { ArrowRight, KeyRound, Loader2, Shield } from "lucide-react";
import { AppFooter } from "@/components/shell/app-footer";
import { useStore } from "@/lib/store";
import { ROLE_LABEL } from "@/lib/rbac";
import { DEFAULT_DEMO_ADMIN_ID, DEFAULT_DEMO_USER_ID, GLOBEX_DEMO_ADMIN_ID, GLOBEX_DEMO_USER_ID } from "@/lib/demo-session";
import { THREATGRID_PLATFORM_ADMIN_TITLE } from "@/lib/copy/admin-terminology";
import type { User } from "@/lib/types";

const DEMO_USER_IDS = new Set([
  DEFAULT_DEMO_USER_ID,
  DEFAULT_DEMO_ADMIN_ID,
  GLOBEX_DEMO_USER_ID,
  GLOBEX_DEMO_ADMIN_ID,
]);

export function LoginForm({
  entraEnabled,
  demoLoginEnabled,
  platformAdminLogin,
}: {
  entraEnabled: boolean;
  demoLoginEnabled: boolean;
  platformAdminLogin: User | null;
}) {
  const router = useRouter();
  const users = useStore((s) => s.users);
  const setCurrentUser = useStore((s) => s.setCurrentUser);
  const [busy, setBusy] = useState(false);
  const demoUsers = useMemo(
    () => users.filter((u) => DEMO_USER_IDS.has(u.id)),
    [users]
  );

  async function signInAs(userId: string) {
    setBusy(true);
    setCurrentUser(userId);
    try {
      const result = await signIn("demo", { userId, redirect: false });
      if (result?.ok) {
        router.push("/home");
        return;
      }
    } catch {
      // Demo credentials unavailable without AUTH_SECRET — Zustand + DB actor lookup still works.
    }
    setTimeout(() => router.push("/home"), 350);
  }

  async function signInWithEntra() {
    setBusy(true);
    await signIn("azure-ad", { callbackUrl: "/home" });
  }

  return (
    <div className="min-h-screen bg-card text-[#D6D8D8] flex flex-col">
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="relative inline-flex h-7 w-7 items-center justify-center">
              <span className="absolute inset-0 rounded-full border-[3px] border-[#D6D8D8]" />
              <span className="absolute left-1/2 top-1/2 h-[3px] w-2.5 -translate-x-1/2 -translate-y-1/2 bg-card" />
            </span>
            <span className="text-base font-semibold tracking-[0.04em] text-[#D6D8D8]">THREATGRID</span>
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-16">
        <div className="w-full max-w-md space-y-6">
          {entraEnabled && (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 md:p-8">
              <div className="flex items-center gap-2 text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
                <Shield className="h-3 w-3" />
                Organization sign-in
              </div>
              <h1 className="mt-3 text-[28px] font-medium tracking-[-0.02em] text-[#D6D8D8]">
                Sign in with Microsoft
              </h1>
              <p className="mt-2 text-[15px] text-[#D6D8D8]/70">
                Use your work account via Microsoft Entra ID. Your email must match a provisioned
                platform user.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void signInWithEntra()}
                className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#D6D8D8] px-4 py-2.5 text-[15px] font-medium text-[#0F1523] hover:bg-white disabled:opacity-70"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Continue with Microsoft
              </button>
            </div>
          )}

          {platformAdminLogin && (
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

          {demoLoginEnabled && (
          <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-6 md:p-8">
            <div className="flex items-center gap-2 text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              <KeyRound className="h-3 w-3" />
              {entraEnabled ? "Demo access" : "Demo access"}
            </div>
            <h2 className="mt-3 text-[22px] font-medium tracking-[-0.02em] text-[#D6D8D8]">
              {entraEnabled ? "Or choose a demo persona" : "Choose a persona"}
            </h2>
            <p className="mt-2 text-[15px] text-[#D6D8D8]/70">
              {entraEnabled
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

          {entraEnabled && !demoLoginEnabled && (
            <p className="text-center text-[13px] text-[#D6D8D8]/55">
              Demo persona login is disabled for this deployment.
            </p>
          )}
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
