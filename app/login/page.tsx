"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Eye, EyeOff, FlaskConical, KeyRound, Loader2, Lock } from "lucide-react";
import { useStore } from "@/lib/store";
import { ROLE_LABEL } from "@/lib/rbac";

export default function LoginPage() {
  const router = useRouter();
  const users = useStore((s) => s.users);
  const setCurrentUser = useStore((s) => s.setCurrentUser);
  const tenantName = useStore((s) => s.tenantName);
  const tenantSubscriptionId = useStore((s) => s.tenantSubscriptionId);
  const tenantRegion = useStore((s) => s.tenantRegion);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);

  function signIn(userId?: string) {
    setBusy(true);
    if (userId) setCurrentUser(userId);
    // No real backend — short artificial delay then route to /dashboard.
    setTimeout(() => router.push("/dashboard"), 350);
  }

  return (
    <div className="min-h-screen bg-white text-neutral-900 flex flex-col">
      {/* Minimal top bar */}
      <header className="border-b border-neutral-200">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="relative inline-flex h-7 w-7 items-center justify-center">
              <span className="absolute inset-0 rounded-full border-[3px] border-neutral-900" />
              <span className="absolute left-1/2 top-1/2 h-[3px] w-2.5 -translate-x-1/2 -translate-y-1/2 bg-white" />
            </span>
            <span className="text-base font-semibold tracking-[0.04em] text-neutral-900">THREATGRID</span>
          </Link>
          <div className="ml-auto text-[13px] text-neutral-500">
            Need access?{" "}
            <a href="#" className="font-medium text-neutral-900 hover:underline">
              Contact your admin
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <div className="mx-auto max-w-md px-6 py-16 md:py-24">
          {/* Tenant strip — the "you're entering tenant X" signal, per §2.5 isolation principle */}
          <div className="mb-8 flex items-center gap-2 rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-[11px]">
            <Lock className="h-3 w-3 text-emerald-600" />
            <span className="font-medium text-neutral-900">{tenantName}</span>
            <span className="text-neutral-400">·</span>
            <span className="font-mono text-[10px] text-neutral-500">{tenantSubscriptionId}</span>
            <span className="text-neutral-400">·</span>
            <span className="text-neutral-500">{tenantRegion}</span>
          </div>

          <h1 className="text-[32px] md:text-[40px] leading-[1.05] font-medium tracking-[-0.02em] text-neutral-900">
            Sign in to your tenant.
          </h1>
          <p className="mt-3 text-sm text-neutral-600">
            Per-tenant Azure subscription · customer-managed keys · no cross-tenant data plane.
          </p>

          <form
            className="mt-10 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              signIn();
            }}
          >
            <Field label="Work email">
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@firm.com"
                className="w-full rounded-md border border-neutral-200 bg-white px-3.5 py-2.5 text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900"
              />
            </Field>

            <Field label="Password">
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-md border border-neutral-200 bg-white px-3.5 py-2.5 pr-11 text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded text-neutral-500 hover:text-neutral-900"
                  aria-label={showPw ? "Hide password" : "Show password"}
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>

            <div className="flex items-center justify-between text-[13px]">
              <label className="inline-flex items-center gap-2 text-neutral-600">
                <input type="checkbox" className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900" />
                Remember this device
              </label>
              <a href="#" className="font-medium text-neutral-900 hover:underline">
                Forgot password?
              </a>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-md bg-neutral-900 px-4 py-3 text-[13px] font-semibold uppercase tracking-[0.12em] text-white hover:bg-neutral-800 disabled:opacity-70"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  Sign in <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* SSO */}
          <div className="my-8 flex items-center gap-4">
            <div className="h-px flex-1 bg-neutral-200" />
            <span className="text-[11px] uppercase tracking-[0.18em] text-neutral-400">or</span>
            <div className="h-px flex-1 bg-neutral-200" />
          </div>

          <div className="space-y-2.5">
            <SSOButton label="Continue with Microsoft Entra ID" onClick={() => signIn()} />
            <SSOButton label="Continue with SAML SSO" onClick={() => signIn()} />
          </div>

          {/* Demo access — prototype-only, not part of the real product */}
          <div className="mt-12 rounded-xl border border-dashed border-neutral-300 bg-neutral-50/60 p-5">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-neutral-500">
              <KeyRound className="h-3 w-3" />
              Demo access · prototype
            </div>
            <p className="mt-2 text-[13px] text-neutral-600">
              Skip auth and explore the platform as a seeded user. Role-based capabilities follow §7.
            </p>
            <div className="mt-4 space-y-1.5">
              {users.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => signIn(u.id)}
                  className="group flex w-full items-center gap-3 rounded-md border border-transparent bg-white px-3 py-2.5 text-left hover:border-neutral-200 hover:shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-100 text-[11px] font-semibold text-neutral-700">
                    {initials(u.fullName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium text-neutral-900">{u.fullName}</div>
                    <div className="text-[11px] text-neutral-500">
                      {u.team} · {ROLE_LABEL[u.role]}
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-neutral-300 group-hover:text-neutral-900" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-neutral-200">
        <div className="mx-auto max-w-7xl px-6 py-6 text-[11px] text-neutral-500">
          Authentication is enforced at the tenant boundary. All sign-in events are written to the immutable audit log (§7.7).
        </div>
      </footer>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[12px] font-medium text-neutral-700">{label}</span>
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

function SSOButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-neutral-200 bg-white px-4 py-2.5 text-[14px] font-medium text-neutral-900 hover:bg-neutral-50"
    >
      {label}
    </button>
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
