import { getDb } from "@/lib/db/transaction-context";
import { withAuthLookupContext, withTenantContext } from "@/lib/db/tenant-context";
import type { Prisma } from "@prisma/client";
import {
  confirmPasswordError,
  passwordStrengthError,
  verifyPassword,
} from "@/lib/auth/password";
import { setUserPassword } from "@/lib/auth/password-repository";
import { maskPhoneNumber } from "@/lib/auth/phone";
import { normalizeLocale, type SupportedLocale } from "@/lib/i18n/locales";
import {
  lookupNotificationPrefsFromStored,
  mergeLookupNotificationPreferences,
  mergeStoredWithLookupNotificationPrefs,
  serializeLookupNotificationPreferences,
  type LookupNotificationPreference,
} from "./lookup-notification-preferences";

export interface LookupAccountProfile {
  fullName: string;
  email: string;
  phone: string | null;
  maskedPhone: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  hasPassword: boolean;
  preferredLocale: SupportedLocale | null;
}

export async function getLookupAccountProfile(userId: string): Promise<LookupAccountProfile | null> {
  return withAuthLookupContext(userId, async () => {
    const row = await getDb().user.findFirst({
      where: { id: userId },
      select: {
        fullName: true,
        email: true,
        phone: true,
        passwordHash: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
        preferredLocale: true,
      },
    });
    if (!row) return null;
    return {
      fullName: row.fullName,
      email: row.email,
      phone: row.phone,
      maskedPhone: row.phone ? maskPhoneNumber(row.phone) : null,
      emailVerified: Boolean(row.emailVerifiedAt),
      phoneVerified: Boolean(row.phoneVerifiedAt),
      hasPassword: Boolean(row.passwordHash),
      preferredLocale: row.preferredLocale
        ? normalizeLocale(row.preferredLocale)
        : null,
    };
  });
}

export async function updateLookupAccountName(
  tenantId: string,
  userId: string,
  fullName: string
): Promise<void> {
  const trimmed = fullName.trim();
  if (!trimmed) throw new Error("Your name is required");

  await withTenantContext(tenantId, async () => {
    const existing = await getDb().user.findFirst({
      where: { id: userId, tenantId },
      select: { id: true },
    });
    if (!existing) throw new Error("Account not found");

    await getDb().user.update({
      where: { id: userId },
      data: { fullName: trimmed },
    });
  });
}

export async function changeLookupAccountPassword(input: {
  tenantId: string;
  userId: string;
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<void> {
  const strengthError = passwordStrengthError(input.newPassword);
  if (strengthError) throw new Error(strengthError);
  const matchError = confirmPasswordError(input.newPassword, input.confirmPassword);
  if (matchError) throw new Error(matchError);

  await withTenantContext(input.tenantId, async () => {
    const row = await getDb().user.findFirst({
      where: { id: input.userId, tenantId: input.tenantId },
      select: { passwordHash: true },
    });
    if (!row?.passwordHash) {
      throw new Error("Password sign-in is not configured for this account");
    }
    if (!verifyPassword(input.currentPassword, row.passwordHash)) {
      throw new Error("Current password is incorrect");
    }
    if (verifyPassword(input.newPassword, row.passwordHash)) {
      throw new Error("Choose a password different from your current one");
    }
  });

  await setUserPassword(input.tenantId, input.userId, input.newPassword);
}

export async function getLookupAccountLocale(userId: string): Promise<SupportedLocale | null> {
  const profile = await getLookupAccountProfile(userId);
  return profile?.preferredLocale ?? null;
}

export async function updateLookupAccountLocale(
  tenantId: string,
  userId: string,
  locale: SupportedLocale
): Promise<void> {
  await withTenantContext(tenantId, async () => {
    const existing = await getDb().user.findFirst({
      where: { id: userId, tenantId },
      select: { id: true },
    });
    if (!existing) throw new Error("Account not found");

    await getDb().user.update({
      where: { id: userId },
      data: { preferredLocale: locale },
    });
  });
}

export async function getLookupNotificationPreferences(
  userId: string
): Promise<LookupNotificationPreference[]> {
  return withAuthLookupContext(userId, async () => {
    const row = await getDb().user.findFirst({
      where: { id: userId },
      select: { notificationPreferences: true },
    });
    if (!row) return mergeLookupNotificationPreferences(null);
    const stored = lookupNotificationPrefsFromStored(
      row.notificationPreferences as Record<string, unknown>
    );
    return mergeLookupNotificationPreferences(stored);
  });
}

export async function updateLookupNotificationPreferences(
  tenantId: string,
  userId: string,
  prefs: LookupNotificationPreference[]
): Promise<void> {
  const serialized = serializeLookupNotificationPreferences(prefs);

  await withTenantContext(tenantId, async () => {
    const row = await getDb().user.findFirst({
      where: { id: userId, tenantId },
      select: { notificationPreferences: true },
    });
    if (!row) throw new Error("Account not found");

    const merged = mergeStoredWithLookupNotificationPrefs(
      row.notificationPreferences as Record<string, unknown>,
      serialized
    );

    await getDb().user.update({
      where: { id: userId },
      data: { notificationPreferences: merged as Prisma.InputJsonValue },
    });
  });
}
