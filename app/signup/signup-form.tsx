"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { AlertCircle, Loader2, UserPlus } from "lucide-react";
import { AppFooter } from "@/components/shell/app-footer";
import { BillingIntervalToggle } from "@/components/ide/billing-interval-toggle";
import { BRAND_NAME, brandDemoEmail } from "@/lib/brand";
import { LOOKUP_WORDMARK } from "@/lib/lookup-product";
import { IDE_PLAN_LABEL, IDE_PLAN_LIMITS, type IdePlan } from "@/lib/ide/plans";
import { formatPlanPrice, type BillingInterval } from "@/lib/stripe/pricing";
import { LOOKUP_VERIFY_EMAIL_PATH } from "@/lib/lookup-product";
import { cn } from "@/lib/utils";
import { signUpAction } from "./actions";

const PLAN_OPTIONS: {
  id: IdePlan;
  summary: string;
}[] = [
  {
    id: "free",
    summary: `${IDE_PLAN_LIMITS.free.lookups} lookups/day · compare · 7-day history`,
  },
  {
    id: "pro",
    summary: `${IDE_PLAN_LIMITS.pro.lookups} lookups/mo · bulk · 90-day history`,
  },
  {
    id: "max",
    summary: `${IDE_PLAN_LIMITS.max.lookups.toLocaleString()} lookups/mo · unlimited briefs & reports`,
  },
];

export function SignupForm() {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [plan, setPlan] = useState<IdePlan>("free");
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("monthly");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const result = await signUpAction({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        plan,
        billingInterval: plan === "free" ? undefined : billingInterval,
      });
      if (result.devVerificationLink) setDevLink(result.devVerificationLink);
      if (result.checkoutUrl) {
        window.location.href = result.checkoutUrl;
        return;
      }
      const signInResult = await signIn("credentials", {
        email: email.trim(),
        password,
        redirect: false,
      });
      if (signInResult?.ok) {
        router.push(LOOKUP_VERIFY_EMAIL_PATH);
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
            <span className="text-base font-semibold tracking-[0.14em] text-[#D6D8D8]">
              {LOOKUP_WORDMARK}
            </span>
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 py-16">
        <div className="w-full max-w-lg space-y-6">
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
              Choose your plan
            </h1>
            <p className="mt-2 text-[15px] text-[#D6D8D8]/70">
              All plans include full multi-vendor enrichment. Verify your email before your first
              lookup.
            </p>

            <fieldset className="mt-6 space-y-2">
              <legend className="sr-only">Plan</legend>
              {plan !== "free" && (
                <div className="mb-3 flex items-center justify-between gap-3">
                  <span className="text-[13px] text-[#D6D8D8]/65">Billing</span>
                  <BillingIntervalToggle
                    value={billingInterval}
                    onChange={setBillingInterval}
                  />
                </div>
              )}
              {PLAN_OPTIONS.map((option) => {
                const priceLabel =
                  option.id !== "free" ? formatPlanPrice(option.id, billingInterval) : "Free";
                return (
                <label
                  key={option.id}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 transition-colors",
                    plan === option.id
                      ? "border-[#D6D8D8]/40 bg-white/[0.06]"
                      : "border-white/10 hover:border-white/20"
                  )}
                >
                  <input
                    type="radio"
                    name="plan"
                    value={option.id}
                    checked={plan === option.id}
                    onChange={() => setPlan(option.id)}
                    className="mt-1"
                  />
                  <span className="flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-[15px] font-medium text-[#D6D8D8]">
                        {IDE_PLAN_LABEL[option.id]}
                      </span>
                      {priceLabel && (
                        <span className="text-[13px] text-[#D6D8D8]/65">{priceLabel}</span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-[#D6D8D8]/65">
                      {option.summary}
                    </span>
                  </span>
                </label>
              );
              })}
            </fieldset>

            {plan !== "free" && (
              <p className="mt-3 text-[12px] text-[#D6D8D8]/55">
                You&apos;ll complete payment securely through Stripe after creating your account.
                Your workspace starts on Free until checkout succeeds.
              </p>
            )}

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
              <Field label="Email" htmlFor="signup-email">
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
              <Field
                label="Password"
                htmlFor="signup-password"
                hint="At least 12 characters, with a letter and a number."
              >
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
              {devLink && (
                <p className="rounded-md border border-amber-500/25 bg-amber-500/10 p-3 text-[12px] break-all text-amber-100/90">
                  Dev verification link: {devLink}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#D6D8D8] px-4 py-2.5 text-[15px] font-medium text-[#0F1523] hover:bg-white disabled:opacity-70"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Create {IDE_PLAN_LABEL[plan]} account
              </button>
            </form>
          </div>

          <p className="text-center text-[14px] text-[#D6D8D8]/70">
            Already have an account?{" "}
            <Link href="/login" className="underline hover:text-[#D6D8D8]">
              Sign in
            </Link>
          </p>
          <p className="text-center text-[13px] text-[#D6D8D8]/55">
            Need {BRAND_NAME} for your security team — cases, integrations, and tenant isolation?{" "}
            <a href={`mailto:${brandDemoEmail()}`} className="underline hover:text-[#D6D8D8]/70">
              Contact sales
            </a>
            .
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
