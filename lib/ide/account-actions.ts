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
