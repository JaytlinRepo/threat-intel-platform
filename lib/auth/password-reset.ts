/**
 * Password reset — email link or SMS code, then set a new password (entered twice).
 */

import { randomBytes, randomInt } from "node:crypto";
import { prisma } from "@/lib/db/client";
import { getDb } from "@/lib/db/transaction-context";
import {
  withAuthLookupContext,
  withAuthPhoneContext,
} from "@/lib/db/tenant-context";
import {
  confirmPasswordError,
  hashPassword,
  passwordStrengthError,
} from "@/lib/auth/password";
import { parseContactInput, type ContactInputKind } from "@/lib/auth/identify-contact";
import { getUserWithPasswordByEmail } from "@/lib/auth/password-repository";
import { setUserPasswordHash } from "@/lib/auth/password-repository";
import { generateVerificationToken, hashVerificationToken } from "@/lib/ide/usage";
import { sendPasswordResetSms } from "@/lib/sms/send-verification-sms";
import { BRAND_APP_URL } from "@/lib/brand-constants";
import { appUrl, sendPasswordResetEmailMessage } from "@/lib/email/transactional";

export const PASSWORD_RESET_PATH = "/login/reset-password";
export const RESET_LINK_TTL_MINUTES = 10;
const RESET_REQUEST_TTL_HOURS = 24;
const MAX_PHONE_OTP_ATTEMPTS = 5;

export type PasswordResetChannel = ContactInputKind;

export interface RequestPasswordResetResult {
  channel: PasswordResetChannel;
  publicToken?: string;
  devResetLink?: string;
  devPhoneCode?: string;
}

function resetLinkExpiresAt(from = Date.now()): Date {
  return new Date(from + RESET_LINK_TTL_MINUTES * 60 * 1000);
}

function resetRequestExpiresAt(from = Date.now()): Date {
  return new Date(from + RESET_REQUEST_TTL_HOURS * 60 * 60 * 1000);
}

function passwordResetEmailUrl(emailToken: string): string {
  return `${BRAND_APP_URL.replace(/\/$/, "")}${PASSWORD_RESET_PATH}?token=${encodeURIComponent(emailToken)}`;
}

function generatePhoneOtp(): string {
  return String(randomInt(100_000, 999_999));
}

function assertNewPasswordValid(password: string, confirmPassword: string): void {
  const strengthError = passwordStrengthError(password);
  if (strengthError) throw new Error(strengthError);
  const matchError = confirmPasswordError(password, confirmPassword);
  if (matchError) throw new Error(matchError);
}

async function getUserWithPasswordByPhone(phone: string) {
  return withAuthPhoneContext(phone, async () => {
    const row = await getDb().user.findFirst({
      where: { phone, phoneVerifiedAt: { not: null } },
      select: {
        id: true,
        tenantId: true,
        email: true,
        phone: true,
        fullName: true,
        passwordHash: true,
      },
    });
    if (!row) return null;
    return row;
  });
}

async function findUserForReset(kind: ContactInputKind, value: string) {
  if (kind === "email") {
    const match = await getUserWithPasswordByEmail(value);
    if (!match?.passwordHash) return null;
    return {
      id: match.user.id,
      tenantId: match.tenantId,
      email: match.user.email,
      phone: null,
      fullName: match.user.fullName,
      passwordHash: match.passwordHash,
    };
  }

  const row = await getUserWithPasswordByPhone(value);
  if (!row?.passwordHash) return null;
  return row;
}

async function sendResetEmail(input: {
  email: string;
  fullName: string;
  userId: string;
  tenantId: string;
  emailToken: string;
}): Promise<{ delivered: boolean; devLink?: string }> {
  const link = passwordResetEmailUrl(input.emailToken);
  const result = await sendPasswordResetEmailMessage({
    email: input.email,
    fullName: input.fullName,
    resetUrl: link,
    expiresMinutes: RESET_LINK_TTL_MINUTES,
    userId: input.userId,
    tenantId: input.tenantId,
  });

  if (result.delivered) return { delivered: true };
  if (result.devLogged) {
    console.info(`[Auth] Password reset link for ${input.email}: ${link}`);
    return { delivered: false, devLink: link };
  }
  const error = result.results.find((r) => r.error)?.error;
  throw new Error(error ?? "Email delivery failed");
}

export async function requestPasswordReset(
  contact: string
): Promise<RequestPasswordResetResult> {
  const { kind, value } = parseContactInput(contact);
  const user = await findUserForReset(kind, value);

  if (!user) {
    // Anti-enumeration: phone path always returns a pending token so the UI
    // matches a real reset. Decoy tokens never verify.
    if (kind === "phone") {
      return {
        channel: "phone",
        publicToken: randomBytes(24).toString("hex"),
      };
    }
    return { channel: kind };
  }

  await prisma.passwordResetRequest.deleteMany({
    where: { userId: user.id, completedAt: null },
  });

  const publicToken = randomBytes(24).toString("hex");
  const now = Date.now();
  const linkExpiresAt = resetLinkExpiresAt(now);
  const requestExpiresAt = resetRequestExpiresAt(now);

  if (kind === "email") {
    const emailToken = generateVerificationToken();
    await prisma.passwordResetRequest.create({
      data: {
        userId: user.id,
        publicToken,
        channel: "email",
        emailTokenHash: hashVerificationToken(emailToken),
        emailTokenExpiresAt: linkExpiresAt,
        expiresAt: requestExpiresAt,
      },
    });

    const delivery = await sendResetEmail({
      email: user.email,
      fullName: user.fullName,
      userId: user.id,
      tenantId: user.tenantId,
      emailToken,
    });

    return {
      channel: "email",
      devResetLink: delivery.devLink,
    };
  }

  if (!user.phone) {
    return {
      channel: "phone",
      publicToken: randomBytes(24).toString("hex"),
    };
  }

  const phoneCode = generatePhoneOtp();
  await prisma.passwordResetRequest.create({
    data: {
      userId: user.id,
      publicToken,
      channel: "phone",
      phoneTokenHash: hashVerificationToken(phoneCode),
      phoneTokenExpiresAt: linkExpiresAt,
      expiresAt: requestExpiresAt,
    },
  });

  const phoneDelivery = await sendPasswordResetSms({ phone: user.phone, code: phoneCode }).catch(
    (error: unknown) => {
      console.error("[Auth] password reset SMS failed:", error);
      return { delivered: false as const, devCode: undefined };
    }
  );

  return {
    channel: "phone",
    publicToken,
    devPhoneCode: phoneDelivery.devCode,
  };
}

export async function getPasswordResetByPublicToken(publicToken: string) {
  return prisma.passwordResetRequest.findFirst({
    where: {
      publicToken: publicToken.trim(),
      completedAt: null,
      expiresAt: { gt: new Date() },
    },
  });
}

export async function getPasswordResetByEmailToken(emailToken: string) {
  const tokenHash = hashVerificationToken(emailToken.trim());
  return prisma.passwordResetRequest.findFirst({
    where: {
      emailTokenHash: tokenHash,
      completedAt: null,
      emailTokenExpiresAt: { gt: new Date() },
      expiresAt: { gt: new Date() },
    },
  });
}

async function completeReset(
  reset: { id: string; userId: string },
  tenantId: string,
  password: string,
  confirmPassword: string
): Promise<void> {
  assertNewPasswordValid(password, confirmPassword);

  await setUserPasswordHash(tenantId, reset.userId, hashPassword(password));

  await prisma.passwordResetRequest.update({
    where: { id: reset.id },
    data: { completedAt: new Date() },
  });
}

export async function completePasswordResetByEmailToken(
  emailToken: string,
  password: string,
  confirmPassword: string
): Promise<{ email: string }> {
  const reset = await getPasswordResetByEmailToken(emailToken);
  if (!reset) throw new Error("Invalid or expired reset link");

  const user = await withAuthLookupContext(reset.userId, () =>
    getDb().user.findFirst({
      where: { id: reset.userId },
      select: { id: true, tenantId: true, email: true },
    })
  );
  if (!user) throw new Error("Account not found");

  await completeReset(reset, user.tenantId, password, confirmPassword);
  return { email: user.email };
}

export async function completePasswordResetByPhoneCode(
  publicToken: string,
  code: string,
  password: string,
  confirmPassword: string
): Promise<{ email: string }> {
  const trimmed = code.trim().replace(/\D/g, "");
  if (trimmed.length !== 6) throw new Error("Invalid or expired verification code");

  const reset = await getPasswordResetByPublicToken(publicToken);
  if (!reset || reset.channel !== "phone") {
    throw new Error("Reset request not found or expired");
  }

  if (reset.phoneOtpAttempts >= MAX_PHONE_OTP_ATTEMPTS) {
    throw new Error("Too many incorrect codes. Request a new verification code.");
  }

  if (
    !reset.phoneTokenHash ||
    !reset.phoneTokenExpiresAt ||
    reset.phoneTokenExpiresAt < new Date()
  ) {
    throw new Error("Verification code expired. Request a new code.");
  }

  const tokenHash = hashVerificationToken(trimmed);
  if (reset.phoneTokenHash !== tokenHash) {
    await prisma.passwordResetRequest.update({
      where: { id: reset.id },
      data: { phoneOtpAttempts: { increment: 1 } },
    });
    throw new Error("Invalid or expired verification code");
  }

  const user = await withAuthLookupContext(reset.userId, () =>
    getDb().user.findFirst({
      where: { id: reset.userId },
      select: { id: true, tenantId: true, email: true },
    })
  );
  if (!user) throw new Error("Account not found");

  await completeReset(reset, user.tenantId, password, confirmPassword);
  return { email: user.email };
}

export async function resendPasswordResetEmail(publicToken: string): Promise<{ devLink?: string }> {
  const reset = await getPasswordResetByPublicToken(publicToken);
  if (!reset) throw new Error("Reset request not found or expired");

  const user = await withAuthLookupContext(reset.userId, () =>
    getDb().user.findFirst({
      where: { id: reset.userId },
      select: { email: true, fullName: true, tenantId: true },
    })
  );
  if (!user) throw new Error("Account not found");

  const emailToken = generateVerificationToken();
  const linkExpiresAt = resetLinkExpiresAt();

  await prisma.passwordResetRequest.update({
    where: { id: reset.id },
    data: {
      emailTokenHash: hashVerificationToken(emailToken),
      emailTokenExpiresAt: linkExpiresAt,
      channel: "email",
      phoneTokenHash: null,
      phoneTokenExpiresAt: null,
      phoneOtpAttempts: 0,
    },
  });

  const delivery = await sendResetEmail({
    email: user.email,
    fullName: user.fullName,
    userId: reset.userId,
    tenantId: user.tenantId,
    emailToken,
  });
  return { devLink: delivery.devLink };
}

export async function resendPasswordResetPhone(publicToken: string): Promise<{ devCode?: string }> {
  const reset = await getPasswordResetByPublicToken(publicToken);
  if (!reset) throw new Error("Reset request not found or expired");

  const user = await withAuthLookupContext(reset.userId, () =>
    getDb().user.findFirst({
      where: { id: reset.userId },
      select: { phone: true },
    })
  );
  if (!user?.phone) throw new Error("No phone number on file for this account");

  const code = generatePhoneOtp();
  const expiresAt = resetLinkExpiresAt();

  await prisma.passwordResetRequest.update({
    where: { id: reset.id },
    data: {
      phoneTokenHash: hashVerificationToken(code),
      phoneTokenExpiresAt: expiresAt,
      phoneOtpAttempts: 0,
    },
  });

  const delivery = await sendPasswordResetSms({ phone: user.phone, code });
  return { devCode: delivery.devCode };
}

export function buildPasswordResetPageUrl(publicToken: string): string {
  return appUrl(`${PASSWORD_RESET_PATH}?pending=${encodeURIComponent(publicToken)}`);
}
