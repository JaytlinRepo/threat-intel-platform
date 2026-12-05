"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { BillingIntervalToggle } from "@/components/ide/billing-interval-toggle";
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
import { BRAND_NAME, brandDemoEmail } from "@/lib/brand";
import {
  LOOKUP_VERIFY_ACCOUNT_PATH,
  LOOKUP_WORDMARK,
  buildLookupLoginUrl,
} from "@/lib/lookup-product";
import { IDE_PLAN_LABEL, IDE_PLAN_SUMMARY, type IdePlan } from "@/lib/ide/plans";
import { formatPlanPrice, type BillingInterval } from "@/lib/stripe/pricing";
import { loginErrorMessage } from "@/lib/auth/login-errors";
import { DEFAULT_CALLING_ISO } from "@/lib/auth/calling-codes";
import { composeE164 } from "@/lib/auth/phone";
import { PhoneNumberFields } from "@/components/auth/phone-number-fields";
import {
  signInWithOAuthRedirect,
  type LookupOAuthProvider,
} from "@/lib/auth/google-popup-signin";
import { cn } from "@/lib/utils";
import { signUpAction } from "./actions";
import { beginLookupOauthSignupAction } from "./google-actions";

const PLAN_OPTIONS: IdePlan[] = ["free", "pro"];

export function SignupForm({
  googleEnabled,
  microsoftEnabled,
}: {
  googleEnabled: boolean;
  microsoftEnabled: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneCountryIso, setPhoneCountryIso] = useState(DEFAULT_CALLING_ISO);
  const [password, setPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [plan, setPlan] = useState<IdePlan>("free");
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("monthly");
  const [busy, setBusy] = useState(false);
  const [busyMethod, setBusyMethod] = useState<null | "google" | "microsoft" | "email">(null);
  const [error, setError] = useState<string | null>(
    () => loginErrorMessage(searchParams.get("error"))
  );
  const showSocial = googleEnabled || microsoftEnabled;

  function startBusy(method: NonNullable<typeof busyMethod>) {
    setBusyMethod(method);
    setBusy(true);
  }

  function stopBusy() {
    setBusy(false);
    setBusyMethod(null);
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    startBusy("email");
    try {
      const outcome = await signUpAction({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: composeE164(phoneCountryIso, phone),
        password,
        acceptedTerms,
        plan,
        billingInterval: plan === "free" ? undefined : billingInterval,
      });
      if (!outcome.ok) {
        setError(outcome.error);
        stopBusy();
        return;
      }
      const result = outcome.data;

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
      stopBusy();
    }
  }

  function continueWithSocial(provider: LookupOAuthProvider) {
    if (busy) return;
    if (provider === "google" && !googleEnabled) return;
    if (provider === "microsoft" && !microsoftEnabled) return;
    if (!acceptedTerms) {
      setError(`Accept the terms to continue with ${provider === "google" ? "Google" : "Microsoft"}.`);
      return;
    }
    setError(null);
    startBusy(provider);

    void (async () => {
      let intentError: string | null = null;
      const outcome = await signInWithOAuthRedirect(provider, LOOKUP_VERIFY_ACCOUNT_PATH, {
        beforeNavigate: async () => {
          const prepared = await beginLookupOauthSignupAction({
            provider,
            plan,
            billingInterval: plan === "free" ? undefined : billingInterval,
            acceptedTerms: true,
          });
          if (!prepared.ok) {
            intentError = prepared.error;
            return false;
          }
          return true;
        },
      });

      if (outcome === "redirect") return;
      if (intentError) {
        setError(intentError);
      } else {
        setError(
          `${provider === "google" ? "Google" : "Microsoft"} sign-in failed. Try again.`
        );
      }
      stopBusy();
    })();
  }

  return (
    <AuthPageShell
      wordmark={LOOKUP_WORDMARK}
      footerNote={
        <>
          Need {BRAND_NAME} for your security team — cases, integrations, and tenant isolation?{" "}
          <a href={`mailto:${brandDemoEmail()}`} className="underline hover:text-foreground/70">
            Contact sales
          </a>
          .
        </>
      }
    >
      <AuthFormHeader
        title="Sign Up"
        description={
          showSocial
            ? "Choose a plan, then continue with Google, Microsoft, or a reputable email (Gmail, Outlook, iCloud, …). Company addresses: use work Google or Microsoft."
            : "Choose a plan, then verify with a reputable email (Gmail, Outlook, iCloud, …). Your account is created only after you confirm."
        }
      />

      {error && <AuthNote tone="error">{error}</AuthNote>}

      <fieldset className="space-y-2">
        <legend className="mb-2 text-[13px] text-foreground/65">Plan</legend>
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="text-[13px] text-foreground/55">Billing</span>
          <BillingIntervalToggle value={billingInterval} onChange={setBillingInterval} />
        </div>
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
                  : "border-foreground/10 bg-foreground/[0.02] hover:border-foreground/20"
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
                  <span className="text-[15px] font-medium text-foreground">
                    {IDE_PLAN_LABEL[optionId]}
                  </span>
                  {priceLabel && (
                    <span className="text-[13px] text-foreground/60">{priceLabel}</span>
                  )}
                </span>
                <span className="mt-0.5 block text-[13px] text-foreground/60">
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

      <label className="flex items-start gap-3 text-[13px] leading-relaxed text-foreground/70">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={acceptedTerms}
          onChange={(event) => setAcceptedTerms(event.target.checked)}
          required
        />
        <span>
          I agree to the{" "}
          <Link href="/legal/terms" target="_blank" className="underline hover:text-foreground">
            Terms of Service
          </Link>
          ,{" "}
          <Link href="/legal/privacy" target="_blank" className="underline hover:text-foreground">
            Privacy Policy
          </Link>
          , and processing of personal data for account verification and billing.
        </span>
      </label>

      {showSocial && (
        <>
          {googleEnabled && (
            <AuthSecondaryButton
              type="button"
              disabled={busy || !acceptedTerms}
              onClick={() => continueWithSocial("google")}
            >
              {busyMethod === "google" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Continue with Google
            </AuthSecondaryButton>
          )}
          {microsoftEnabled && (
            <AuthSecondaryButton
              type="button"
              disabled={busy || !acceptedTerms}
              onClick={() => continueWithSocial("microsoft")}
            >
              {busyMethod === "microsoft" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Continue with Microsoft
            </AuthSecondaryButton>
          )}
          <AuthOrDivider />
        </>
      )}

      <form className="space-y-5" onSubmit={onSubmit}>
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
        <PhoneNumberFields
          id="signup-phone"
          countryIso={phoneCountryIso}
          onCountryIsoChange={setPhoneCountryIso}
          nationalNumber={phone}
          onNationalNumberChange={setPhone}
          disabled={busy}
        />
        <AuthField
          label="Password"
          htmlFor="signup-password"
          required
          hint="At least 12 characters, with a letter and a number."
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
          Email signup accepts lasting providers (Gmail, Outlook, iCloud, Yahoo, Proton, …).
          For a company domain, use Google or Microsoft instead.
        </AuthNote>
        <AuthNote>Registration confirmation will be emailed and texted to you.</AuthNote>

        <div className="flex justify-end pt-1">
          <AuthPrimaryButton disabled={busy || !acceptedTerms}>
            {busyMethod === "email" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Sign Up with email
          </AuthPrimaryButton>
        </div>
      </form>

      <AuthSwitchPanel
        title="Already have an account?"
        description="Sign in and continue researching indicators."
        action={
          <Link
            href={buildLookupLoginUrl()}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-foreground/14 bg-transparent px-5 text-[15px] font-medium text-foreground transition-colors hover:border-foreground/30 hover:bg-foreground/[0.04]"
          >
            Sign In
          </Link>
        }
      />
    </AuthPageShell>
  );
}
