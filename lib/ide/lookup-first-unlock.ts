/**
 * Shared first-unlock side effects for Lookup verify-account (email or phone).
 */
import { peekLookupOauthCheckoutPath } from "@/lib/auth/lookup-oauth-signup-intent";
import { notifyLookupSignupVerified } from "@/lib/ide/lookup-ops-alerts";
import { sendLookupWelcomeEmail } from "@/lib/ide/lookup-welcome";
import { normalizeIdePlan } from "@/lib/ide/plans";

export async function fireLookupFirstUnlockNotifications(input: {
  userId: string;
  tenantId: string;
  email: string;
  fullName: string;
  idePlan: string | null | undefined;
  verifyChannel: "email" | "phone";
  /** When true, this unlock is for an SSO account (no local password). */
  isOauthAccount: boolean;
}): Promise<void> {
  const plan = normalizeIdePlan(input.idePlan);
  const checkoutPath = input.isOauthAccount
    ? await peekLookupOauthCheckoutPath()
    : null;
  const checkoutStarted = Boolean(checkoutPath);
  const selectedFromCheckout = checkoutPath
    ? normalizeIdePlan(
        new URL(checkoutPath, "https://intellescope.local").searchParams.get("plan")
      )
    : plan;
  const selectedPlan = checkoutStarted ? selectedFromCheckout : plan;

  await notifyLookupSignupVerified({
    email: input.email,
    fullName: input.fullName,
    tenantId: input.tenantId,
    userId: input.userId,
    verifyChannel: input.verifyChannel,
    selectedPlan,
    checkoutStarted,
  }).catch((err) => {
    console.error("[signup] lookup ops alert failed", err);
  });

  await sendLookupWelcomeEmail({
    email: input.email,
    fullName: input.fullName,
    plan: selectedPlan,
    checkoutStarted,
    userId: input.userId,
    tenantId: input.tenantId,
  }).catch((err) => {
    console.error("[signup] lookup welcome email failed", err);
  });
}
