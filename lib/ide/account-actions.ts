"use server";

import { normalizeLocale, type SupportedLocale } from "@/lib/i18n/locales";
import type { LookupNotificationPreference } from "./lookup-notification-preferences";
import {
  changeLookupAccountPassword,
  getLookupAccountLocale,
  getLookupAccountProfile,
  getLookupNotificationPreferences,
  updateLookupAccountLocale,
  updateLookupAccountName,
  updateLookupNotificationPreferences,
} from "./account-profile";
import { requireIdeSession } from "./actions-session";
import {
  confirmTotpEnrollment,
  loadMfaFactors,
  startTotpEnrollment,
} from "@/lib/auth/mfa";
import { inAppMfaEnabled } from "@/lib/auth/mfa-required";

export async function ideGetAccountProfileAction() {
  const { session } = await requireIdeSession();
  const profile = await getLookupAccountProfile(session.userId);
  if (!profile) throw new Error("Account not found");
  return profile;
}

export async function ideUpdateAccountProfileAction(fullName: string) {
  const { session, ctx } = await requireIdeSession();
  await updateLookupAccountName(ctx.tenantId, session.userId, fullName);
  return { fullName: fullName.trim() };
}

export async function ideChangePasswordAction(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}) {
  const { session, ctx } = await requireIdeSession();
  await changeLookupAccountPassword({
    tenantId: ctx.tenantId,
    userId: session.userId,
    currentPassword: input.currentPassword,
    newPassword: input.newPassword,
    confirmPassword: input.confirmPassword,
  });
}

export async function ideGetAccountLocaleAction(): Promise<SupportedLocale | null> {
  const { session } = await requireIdeSession();
  return getLookupAccountLocale(session.userId);
}

export async function ideUpdateAccountLocaleAction(locale: string): Promise<{ locale: SupportedLocale }> {
  const { session, ctx } = await requireIdeSession();
  const normalized = normalizeLocale(locale);
  await updateLookupAccountLocale(ctx.tenantId, session.userId, normalized);
  return { locale: normalized };
}

export async function ideGetNotificationPreferencesAction(): Promise<LookupNotificationPreference[]> {
  const { session } = await requireIdeSession();
  return getLookupNotificationPreferences(session.userId);
}

export async function ideUpdateNotificationPreferencesAction(
  prefs: LookupNotificationPreference[]
): Promise<void> {
  const { session, ctx } = await requireIdeSession();
  await updateLookupNotificationPreferences(ctx.tenantId, session.userId, prefs);
}

export async function ideGetMfaStatusAction() {
  if (!inAppMfaEnabled()) {
    return {
      enabled: false as const,
      email: "",
      fullName: "",
      maskedEmail: null,
      phone: null,
      maskedPhone: null,
    };
  }
  const { session, ctx } = await requireIdeSession();
  const factors = await loadMfaFactors(ctx.tenantId, session.userId);
  return { enabled: true as const, ...factors };
}

export async function ideStartTotpEnrollmentAction() {
  if (!inAppMfaEnabled()) throw new Error("Two-step verification is not enabled.");
  const { session, ctx } = await requireIdeSession();
  const profile = await getLookupAccountProfile(session.userId);
  if (!profile) throw new Error("Account not found");
  return startTotpEnrollment({
    userId: session.userId,
    tenantId: ctx.tenantId,
    email: profile.email,
  });
}

export async function ideConfirmTotpEnrollmentAction(code: string) {
  if (!inAppMfaEnabled()) throw new Error("Two-step verification is not enabled.");
  const { session, ctx } = await requireIdeSession();
  return confirmTotpEnrollment({
    userId: session.userId,
    tenantId: ctx.tenantId,
    code,
  });
}
