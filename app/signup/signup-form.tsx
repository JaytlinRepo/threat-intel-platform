"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { BillingIntervalToggle } from "@/components/ide/billing-interval-toggle";
import {
  AUTH_INPUT_CLASS,
  AuthField,
  AuthFormHeader,
  AuthNote,
  AuthPageShell,
  AuthPrimaryButton,
  AuthSwitchPanel,
} from "@/components/auth/auth-page-shell";
import { BRAND_NAME, brandDemoEmail } from "@/lib/brand";
import { LOOKUP_WORDMARK, buildLookupLoginUrl } from "@/lib/lookup-product";
import { IDE_PLAN_LABEL, IDE_PLAN_SUMMARY, type IdePlan } from "@/lib/ide/plans";
import { formatPlanPrice, type BillingInterval } from "@/lib/stripe/pricing";
import { cn } from "@/lib/utils";
import { signUpAction } from "./actions";
import { SIGNUP_PASSWORD_KEY } from "@/components/signup/signup-verify-form";

const PLAN_OPTIONS: IdePlan[] = ["free", "pro", "max"];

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
      const outcome = await signUpAction({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        acceptedTerms,
        plan,
        billingInterval: plan === "free" ? undefined : billingInterval,
      });
      if (!outcome.ok) {
        setError(outcome.error);
        setBusy(false);
        return;
      }
      const result = outcome.data;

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
    <AuthPageShell
      wordmark={LOOKUP_WORDMARK}
      footerNote={
        <>
          Need {BRAND_NAME} for your security team — cases, integrations, and tenant isolation?{" "}
          <a href={`mailto:${brandDemoEmail()}`} className="underline hover:text-[#D6D8D8]/70">
            Contact sales
          </a>
          .
        </>
      }
    >
      <AuthFormHeader
        title="Sign Up"
        description="Choose a plan, then verify by email or text. Your account is created only after you confirm."
      />

      {error && <AuthNote tone="error">{error}</AuthNote>}

      <form className="space-y-5" onSubmit={onSubmit}>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-[13px] text-[#D6D8D8]/65">Plan</legend>
          {plan !== "free" && (
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="text-[13px] text-[#D6D8D8]/55">Billing</span>
              <BillingIntervalToggle value={billingInterval} onChange={setBillingInterval} />
            </div>
          )}
          {PLAN_OPTIONS.map((optionId) => {
            const priceLabel =
              optionId !== "free" ? formatPlanPrice(optionId, billingInterval) : "Free";
            return (
              <label
                key={optionId}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors",
                  plan === optionId
                    ? "border-[hsl(var(--brand-cyan))]/40 bg-[hsl(var(--brand-cyan))]/[0.06]"
                    : "border-white/10 bg-white/[0.02] hover:border-white/20"
                )}
              >
                <input
                  type="radio"
                  name="plan"
                  value={optionId}
                  checked={plan === optionId}
                  onChange={() => setPlan(optionId)}
                  className="mt-1"
                />
                <span className="flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-[15px] font-medium text-[#D6D8D8]">
                      {IDE_PLAN_LABEL[optionId]}
                    </span>
                    {priceLabel && (
                      <span className="text-[13px] text-[#D6D8D8]/60">{priceLabel}</span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-[13px] text-[#D6D8D8]/60">
                    {optionId === "free" ? "Base usage" : IDE_PLAN_SUMMARY[optionId]}
                  </span>
                </span>
              </label>
            );
          })}
        </fieldset>

        {plan !== "free" && (
          <AuthNote tone="warning">
            After verification, you&apos;ll complete payment through Stripe. Your workspace starts on
            Free until checkout succeeds.
          </AuthNote>
        )}

        <AuthField label="Full name" htmlFor="signup-name" required>
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            required
            placeholder="Fill in your name…"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className={AUTH_INPUT_CLASS}
          />
        </AuthField>
        <AuthField label="Email" htmlFor="signup-email" required>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            required
            placeholder="Fill in your email…"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={AUTH_INPUT_CLASS}
          />
        </AuthField>
        <AuthField
          label="Phone"
          htmlFor="signup-phone"
          required
          hint="Include country code, e.g. +1 555 123 4567."
        >
          <input
            id="signup-phone"
            type="tel"
            autoComplete="tel"
            required
            placeholder="Fill in your phone…"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={AUTH_INPUT_CLASS}
          />
        </AuthField>
        <AuthField
          label="Password"
          htmlFor="signup-password"
          required
          hint='At least 12 characters, with a letter and a number.'
        >
          <input
            id="signup-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            placeholder="Fill in your password…"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={AUTH_INPUT_CLASS}
          />
        </AuthField>

        <AuthNote>
          Registration confirmation will be emailed and texted to you. By submitting you agree to the{" "}
          <Link href="/legal/terms" target="_blank" className="underline hover:text-[#D6D8D8]">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/legal/privacy" target="_blank" className="underline hover:text-[#D6D8D8]">
            Privacy Policy
          </Link>
          .
        </AuthNote>

        <label className="flex items-start gap-3 text-[13px] leading-relaxed text-[#D6D8D8]/70">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={acceptedTerms}
            onChange={(event) => setAcceptedTerms(event.target.checked)}
            required
          />
          <span>I agree to the processing of personal data for account verification and billing.</span>
        </label>

        <div className="flex justify-end pt-1">
          <AuthPrimaryButton disabled={busy || !acceptedTerms}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Sign Up
          </AuthPrimaryButton>
        </div>
      </form>

      <AuthSwitchPanel
        title="Already have an account?"
        description="Sign in and continue researching indicators."
        action={
          <Link
            href={buildLookupLoginUrl()}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/14 bg-transparent px-5 text-[15px] font-medium text-[#D6D8D8] transition-colors hover:border-white/30 hover:bg-white/[0.04]"
          >
            Sign In
          </Link>
        }
      />
    </AuthPageShell>
  );
}
