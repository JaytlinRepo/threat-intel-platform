"use server";

import {
  buildLookupOauthSignupIntent,
  writeLookupOauthSignupIntent,
} from "@/lib/auth/lookup-oauth-signup-intent";
import { googleAuthConfigured } from "@/lib/auth/google-configured";
import { microsoftAuthConfigured } from "@/lib/auth/microsoft-configured";
import type { LookupOAuthProvider } from "@/lib/auth/google-popup-signin";
import { ideSignupEnabled } from "@/lib/ide/signup";
import { normalizeIdePlan, type IdePlan } from "@/lib/ide/plans";
import {
  normalizeBillingInterval,
  type BillingInterval,
} from "@/lib/stripe/pricing";

function providerConfigured(provider: LookupOAuthProvider): boolean {
  return provider === "google" ? googleAuthConfigured() : microsoftAuthConfigured();
}

function providerLabel(provider: LookupOAuthProvider): string {
  return provider === "google" ? "Google" : "Microsoft";
}

export async function beginLookupOauthSignupAction(input: {
  provider: LookupOAuthProvider;
  plan: IdePlan;
  billingInterval?: BillingInterval;
  acceptedTerms: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const label = providerLabel(input.provider);
  if (!providerConfigured(input.provider)) {
    return { ok: false, error: `${label} sign-in is not configured on this deployment.` };
  }
  if (!ideSignupEnabled()) {
    return { ok: false, error: "Signup is not enabled on this deployment." };
  }
  if (!input.acceptedTerms) {
    return { ok: false, error: `Accept the terms to continue with ${label}.` };
  }

  const intent = buildLookupOauthSignupIntent({
    plan: normalizeIdePlan(input.plan),
    billingInterval: normalizeBillingInterval(input.billingInterval),
  });
  await writeLookupOauthSignupIntent(intent);
  return { ok: true };
}

/** @deprecated Prefer beginLookupOauthSignupAction({ provider: "google", … }) */
export async function beginGoogleLookupSignupAction(input: {
  plan: IdePlan;
  billingInterval?: BillingInterval;
  acceptedTerms: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  return beginLookupOauthSignupAction({ ...input, provider: "google" });
}
