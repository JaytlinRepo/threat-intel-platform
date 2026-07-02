"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { AlertCircle, Loader2, UserPlus } from "lucide-react";
import { AppFooter } from "@/components/shell/app-footer";
import { BRAND_WORDMARK } from "@/lib/brand";
import { signUpAction } from "./actions";

export function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/home";

  const [fullName, setFullName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await signUpAction({
        fullName: fullName.trim(),
        email: email.trim(),
        companyName: companyName.trim() || undefined,
        password,
      });
      const result = await signIn("credentials", {
        email: email.trim(),
        password,
        redirect: false,
      });
      if (result?.ok) {
        router.push(callbackUrl);
        return;
      }
      setError("Account created, but automatic sign-in failed. Try signing in.");
      setBusy(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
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
            <span className="text-base font-semibold tracking-[0.04em] text-[#D6D8D8]">
              {BRAND_WORDMARK}
            </span>
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-16">
        <div className="w-full max-w-md space-y-6">
          {error && (
            <div
              role="alert"
              className="flex gap-3 rounded-xl border border-red-500/30 bg-red-500/[0.08] px-4 py-3 text-[14px] text-red-100/90"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{error}</p>
            </div>
          )}

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 md:p-8">
            <div className="flex items-center gap-2 text-[13px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              <UserPlus className="h-3 w-3" />
              Create account
            </div>
            <h1 className="mt-3 text-[28px] font-medium tracking-[-0.02em] text-[#D6D8D8]">
              Set up your workspace
            </h1>
            <p className="mt-2 text-[15px] text-[#D6D8D8]/70">
              Create an account with email and password. You&apos;ll get your own
              isolated workspace to explore the platform.
            </p>

            <form className="mt-6 space-y-3" onSubmit={onSubmit}>
              <Field label="Full name" htmlFor="signup-name">
                <input
                  id="signup-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field label="Company (optional)" htmlFor="signup-company">
                <input
                  id="signup-company"
                  type="text"
                  autoComplete="organization"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field label="Work email" htmlFor="signup-email">
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field label="Password" htmlFor="signup-password" hint="At least 12 characters, with a letter and a number.">
                <input
                  id="signup-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={12}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={INPUT_CLASS}
                />
              </Field>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#D6D8D8] px-4 py-2.5 text-[15px] font-medium text-[#0F1523] hover:bg-white disabled:opacity-70"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Create account
              </button>
            </form>
          </div>

          <p className="text-center text-[14px] text-[#D6D8D8]/70">
            Already have an account?{" "}
            <Link href="/login" className="underline hover:text-[#D6D8D8]">
              Sign in
            </Link>
          </p>
        </div>
      </main>
      <div className="px-6 pb-8 md:px-10">
        <AppFooter />
      </div>
    </div>
  );
}

const INPUT_CLASS =
  "w-full rounded-md border border-white/10 bg-card px-3 py-2.5 text-[15px] text-[#D6D8D8] outline-none focus:border-white/30";

function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-[13px] text-[#D6D8D8]/70">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-[12px] text-[#D6D8D8]/55">{hint}</p>}
    </div>
  );
}
