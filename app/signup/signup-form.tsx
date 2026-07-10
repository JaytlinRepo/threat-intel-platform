"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, UserPlus } from "lucide-react";
import { AppFooter } from "@/components/shell/app-footer";
import { BillingIntervalToggle } from "@/components/ide/billing-interval-toggle";
import { BRAND_NAME, brandDemoEmail } from "@/lib/brand";
import { LOOKUP_WORDMARK } from "@/lib/lookup-product";
import { IDE_PLAN_LABEL, IDE_PLAN_LIMITS, type IdePlan } from "@/lib/ide/plans";
import { formatPlanPrice, type BillingInterval } from "@/lib/stripe/pricing";
import { cn } from "@/lib/utils";
import { signUpAction } from "./actions";
import { SIGNUP_PASSWORD_KEY } from "@/components/signup/signup-verify-form";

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
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [plan, setPlan] = useState<IdePlan>("free");
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("monthly");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const result = await signUpAction({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        acceptedTerms,
        plan,
        billingInterval: plan === "free" ? undefined : billingInterval,
      });

      sessionStorage.setItem(SIGNUP_PASSWORD_KEY, password);
      sessionStorage.setItem("lookup_pending_signup_email", result.email);
      if (result.devVerificationLink) {
        sessionStorage.setItem("lookup_pending_dev_email", result.devVerificationLink);
      }
      if (result.devPhoneCode) {
        sessionStorage.setItem("lookup_pending_dev_phone", result.devPhoneCode);
      }

      const verifyUrl = new URL("/signup/verify", window.location.origin);
      verifyUrl.searchParams.set("pending", result.publicToken);
      router.push(`${verifyUrl.pathname}${verifyUrl.search}`);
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
              We&apos;ll email and text you a verification link and code. Your account is created
              only after you confirm one of them.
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
                After verification, you&apos;ll complete payment through Stripe. Your workspace
                starts on Free until checkout succeeds.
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
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={INPUT_CLASS}
                />
              </Field>
              <Field
                label="Phone"
                htmlFor="signup-phone"
                hint="Include country code, e.g. +1 555 123 4567. Used for verification and duplicate prevention."
              >
                <input
                  id="signup-phone"
                  type="tel"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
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
              <label className="flex items-start gap-3 text-[13px] leading-relaxed text-[#D6D8D8]/75">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={acceptedTerms}
                  onChange={(event) => setAcceptedTerms(event.target.checked)}
                  required
                />
                <span>
                  I agree to the{" "}
                  <Link href="/legal/terms" target="_blank" className="underline hover:text-[#D6D8D8]">
                    Terms of Service
                  </Link>{" "}
                  and{" "}
                  <Link href="/legal/privacy" target="_blank" className="underline hover:text-[#D6D8D8]">
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>
              <button
                type="submit"
                disabled={busy || !acceptedTerms}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#D6D8D8] px-4 py-2.5 text-[15px] font-medium text-[#0F1523] hover:bg-white disabled:opacity-70"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Continue to verification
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
