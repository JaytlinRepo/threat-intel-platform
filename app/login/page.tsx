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
  const [error, setError] = useState<string | null>(null);

  function signInAs(userId: string) {
    setBusy(true);
    setError(null);
    setCurrentUser(userId);
    // No real backend — short artificial delay then route to /home.
    setTimeout(() => router.push("/home"), 350);
  }

  // Email form path — match against seeded users. Password is ignored (prototype).
  function signInWithForm() {
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError("Enter your work email, use SSO, or pick a demo user below.");
      return;
    }
    const match = users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!match) {
      setError(
        `No seeded user matches "${email}". This prototype has no real auth backend — pick a demo user from the list below, or try ${users[0].email}.`
      );
      return;
    }
    signInAs(match.id);
  }

  // SSO path — mocked. Sign in as the user whose email is currently typed, or
  // fall back to the first CTI Lead so the role makes sense.
  function signInWithSSO() {
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    const matched = users.find((u) => u.email.toLowerCase() === cleanEmail);
    const fallback = users.find((u) => u.role === "cti_lead") ?? users[0];
    signInAs((matched ?? fallback).id);
  }

  return (
    <div className="min-h-screen bg-card text-[#D6D8D8] flex flex-col">
      {/* Minimal top bar */}
      <header className="border-b border-white/10">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="relative inline-flex h-7 w-7 items-center justify-center">
              <span className="absolute inset-0 rounded-full border-[3px] border-[#D6D8D8]" />
              <span className="absolute left-1/2 top-1/2 h-[3px] w-2.5 -translate-x-1/2 -translate-y-1/2 bg-card" />
            </span>
            <span className="text-base font-semibold tracking-[0.04em] text-[#D6D8D8]">THREATGRID</span>
          </Link>
          <div className="ml-auto text-[13px] text-[#D6D8D8]/55">
            Need access?{" "}
            <a href="#" className="font-medium text-[#D6D8D8] hover:underline">
              Contact your admin
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <div className="mx-auto max-w-md px-6 py-16 md:py-24">
          {/* Tenant strip — §2.5 isolation principle */}
          <div className="mb-3 flex items-center gap-2 rounded-md border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px]">
            <Lock className="h-3 w-3 text-emerald-600" />
            <span className="font-medium text-[#D6D8D8]">{tenantName}</span>
            <span className="text-[#D6D8D8]/40">·</span>
            <span className="font-mono text-[10px] text-[#D6D8D8]/55">{tenantSubscriptionId}</span>
            <span className="text-[#D6D8D8]/40">·</span>
            <span className="text-[#D6D8D8]/55">{tenantRegion}</span>
          </div>

          {/* Prototype callout — clear that there's no real auth backend */}
          <div className="mb-8 flex items-start gap-2 rounded-md border border-dashed border-white/15 bg-amber-50/40 px-3 py-2 text-[11px] text-[#D6D8D8]/80">
            <FlaskConical className="mt-0.5 h-3 w-3 shrink-0 text-amber-700" />
            <span>
              Prototype — no real authentication backend. The email form looks up against seeded
              users; password is ignored. SSO is mocked. Or pick a demo user below.
            </span>
          </div>

          <h1 className="text-[32px] md:text-[40px] leading-[1.05] font-medium tracking-[-0.02em] text-[#D6D8D8]">
            Sign in to your tenant.
          </h1>
          <p className="mt-3 text-sm text-[#D6D8D8]/65">
            Per-tenant Azure subscription · customer-managed keys · no cross-tenant data plane.
          </p>

          <form
            className="mt-10 space-y-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              signInWithForm();
            }}
          >
            {error && (
              <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-[12px] text-red-800">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Field label="Work email">
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="you@firm.com"
                className="w-full rounded-md border border-white/10 bg-card px-3.5 py-2.5 text-[15px] text-[#D6D8D8] placeholder:text-[#D6D8D8]/40 focus:border-[#D6D8D8] focus:outline-none focus:ring-1 focus:ring-[#D6D8D8]"
              />
            </Field>

            <Field label="Password">
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="ignored — prototype"
                  className="w-full rounded-md border border-white/10 bg-card px-3.5 py-2.5 pr-11 text-[15px] text-[#D6D8D8] placeholder:text-[#D6D8D8]/40 focus:border-[#D6D8D8] focus:outline-none focus:ring-1 focus:ring-[#D6D8D8]"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded text-[#D6D8D8]/55 hover:text-[#D6D8D8]"
                  aria-label={showPw ? "Hide password" : "Show password"}
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>

            <div className="flex items-center justify-between text-[13px]">
              <label className="inline-flex items-center gap-2 text-[#D6D8D8]/65">
                <input type="checkbox" className="rounded border-white/15 text-[#D6D8D8] focus:ring-[#D6D8D8]" />
                Remember this device
              </label>
              <a href="#" className="font-medium text-[#D6D8D8] hover:underline">
                Forgot password?
              </a>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#D6D8D8] px-4 py-3 text-[13px] font-semibold uppercase tracking-[0.12em] text-[#0F1523] hover:bg-white disabled:opacity-70"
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
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-[11px] uppercase tracking-[0.18em] text-[#D6D8D8]/40">or</span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          <div className="space-y-2.5">
            <SSOButton label="Continue with Microsoft Entra ID" onClick={signInWithSSO} />
            <SSOButton label="Continue with SAML SSO" onClick={signInWithSSO} />
          </div>

          {/* Demo access — prototype-only, not part of the real product */}
          <div className="mt-12 rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-5">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
              <KeyRound className="h-3 w-3" />
              Demo access · prototype
            </div>
            <p className="mt-2 text-[13px] text-[#D6D8D8]/65">
              Skip auth and explore the platform as a seeded user. Role-based capabilities follow §7.
            </p>
            <div className="mt-4 space-y-1.5">
              {users.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => signInAs(u.id)}
                  className="group flex w-full items-center gap-3 rounded-md border border-transparent bg-card px-3 py-2.5 text-left hover:border-white/10 hover:shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-[11px] font-semibold text-[#D6D8D8]/80">
                    {initials(u.fullName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium text-[#D6D8D8]">{u.fullName}</div>
                    <div className="text-[11px] text-[#D6D8D8]/55">
                      {u.team} · {ROLE_LABEL[u.role]}
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-[#D6D8D8]/25 group-hover:text-[#D6D8D8]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-white/10">
        <div className="mx-auto max-w-7xl px-6 py-6 text-[11px] text-[#D6D8D8]/55">
          Authentication is enforced at the tenant boundary. All sign-in events are written to the immutable audit log (§7.7).
        </div>
      </footer>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[12px] font-medium text-[#D6D8D8]/80">{label}</span>
      <div className="mt-1.5">{children}</div>
    </label>
  );
}

function SSOButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-white/10 bg-card px-4 py-2.5 text-[14px] font-medium text-[#D6D8D8] hover:bg-white/[0.04]"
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
