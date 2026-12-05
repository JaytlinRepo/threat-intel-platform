/**
 * Required in-app MFA for Lookup accounts (password and social).
 * Entra/enterprise stays on the IdP. The user picks text or email. Existing
 * accounts without a phone must add one at MFA before a code is sent.
 */

import { randomBytes, randomInt } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { getDb } from "@/lib/db/transaction-context";
import {
  withAuthLookupContext,
  withAuthPhoneContext,
  withTenantContext,
} from "@/lib/db/tenant-context";
import { decryptSecret, encryptSecret } from "@/lib/secrets/crypto";
import { hashVerificationToken } from "@/lib/ide/usage";
import { maskPhoneNumber } from "@/lib/auth/phone";
import { sendMfaSms } from "@/lib/sms/send-verification-sms";
import { sendMfaEmailMessage } from "@/lib/email/transactional";
import {
  decodeBase32,
  formatTotpSecret,
  generateTotpSecret,
  totpOtpauthUrl,
  verifyTotpCode,
} from "@/lib/auth/totp";
import {
  MFA_PATH,
  MFA_PHONE_IN_USE_MESSAGE,
  MFA_PHONE_REQUIRED_MESSAGE,
  maskEmailAddress,
  mfaNeedsPhoneCapture,
  pickMfaChannel,
  resolveMfaSmsPhone,
  type MfaChannel,
  type MfaDeliveryChannel,
  type MfaFactors,
} from "@/lib/auth/mfa-required";

export { MFA_PATH };
export const MFA_CHALLENGE_TTL_MINUTES = 10;
export const MAX_MFA_ATTEMPTS = 5;
const RECOVERY_CODE_COUNT = 8;

export type { MfaChannel, MfaFactors };
export { pickMfaChannel };

export interface MfaChallengeView {
  publicToken: string;
  channel: MfaChannel;
  maskedPhone: string | null;
  maskedEmail: string | null;
  hasPhone: boolean;
  delivered: boolean;
  devCode?: string;
}

export interface MfaLoginUser {
  id: string;
  email: string;
  name: string;
  tenantId: string;
  role: "user" | "admin" | "developer";
  productKind: string | null;
  idePlan: string | null;
  emailVerified: boolean;
}

function challengeExpiresAt(from = Date.now()): Date {
  return new Date(from + MFA_CHALLENGE_TTL_MINUTES * 60 * 1000);
}

function generatePhoneOtp(): string {
  return String(randomInt(100_000, 999_999));
}

function generateRecoveryCodes(): string[] {
  return Array.from({ length: RECOVERY_CODE_COUNT }, () => {
    const raw = randomBytes(4).toString("hex");
    return `${raw.slice(0, 4)}-${raw.slice(4)}`;
  });
}

function normalizeRecoveryCode(code: string): string {
  return code.trim().toLowerCase().replace(/[^a-f0-9]/g, "");
}

export async function loadMfaFactors(tenantId: string, userId: string): Promise<MfaFactors> {
  return withTenantContext(tenantId, async () => {
    const user = await getDb().user.findFirst({
      where: { id: userId },
      select: { phone: true, email: true, fullName: true },
    });
    if (!user?.email) throw new Error("Account not found");
    const phone = user.phone ?? null;
    return {
      email: user.email,
      fullName: user.fullName,
      maskedEmail: maskEmailAddress(user.email),
      phone,
      maskedPhone: phone ? maskPhoneNumber(phone) : null,
    };
  });
}

function challengeView(
  publicToken: string,
  channel: MfaChannel,
  factors: MfaFactors,
  delivered: boolean,
  devCode?: string
): MfaChallengeView {
  return {
    publicToken,
    channel,
    maskedPhone: factors.maskedPhone,
    maskedEmail: factors.maskedEmail,
    hasPhone: Boolean(factors.phone),
    delivered,
    devCode,
  };
}

async function deliverMfaCode(
  channel: MfaDeliveryChannel,
  factors: MfaFactors,
  code: string,
  userId: string,
  tenantId: string
): Promise<{ delivered: boolean; devCode?: string }> {
  if (channel === "sms") {
    if (!factors.phone) return { delivered: false };
    const delivery = await sendMfaSms({ phone: factors.phone, code }).catch(
      (error: unknown) => {
        console.error("[Auth] MFA SMS failed:", error);
        return { delivered: false as const, devCode: undefined };
      }
    );
    return {
      delivered: delivery.delivered || Boolean(delivery.devCode),
      devCode: delivery.devCode,
    };
  }

  const delivery = await sendMfaEmailMessage({
    email: factors.email,
    fullName: factors.fullName,
    code,
    expiresMinutes: MFA_CHALLENGE_TTL_MINUTES,
    userId,
    tenantId,
  }).catch((error: unknown) => {
    console.error("[Auth] MFA email failed:", error);
    return { delivered: false, results: [], devLogged: false };
  });
  if (delivery.devLogged) {
    console.info(`[Auth] MFA email code for ${factors.email}: ${code}`);
  }
  return {
    delivered: delivery.delivered || Boolean(delivery.devLogged),
    devCode: delivery.devLogged ? code : undefined,
  };
}

async function replaceChallenge(input: {
  userId: string;
  tenantId: string;
  channel: MfaChannel;
  phoneTokenHash?: string | null;
  phoneTokenExpiresAt?: Date | null;
}): Promise<{ publicToken: string }> {
  const publicToken = randomBytes(24).toString("hex");
  await prisma.mfaLoginChallenge.deleteMany({ where: { userId: input.userId } });
  await prisma.mfaLoginChallenge.create({
    data: {
      userId: input.userId,
      tenantId: input.tenantId,
      publicToken,
      channel: input.channel,
      phoneTokenHash: input.phoneTokenHash ?? null,
      phoneTokenExpiresAt: input.phoneTokenExpiresAt ?? null,
      expiresAt: challengeExpiresAt(),
    },
  });
  return { publicToken };
}

async function phoneHeldByOtherUser(phone: string, userId: string): Promise<boolean> {
  return withAuthPhoneContext(phone, async () => {
    const row = await getDb().user.findFirst({
      where: { phone },
      select: { id: true },
    });
    return Boolean(row && row.id !== userId);
  });
}

async function attachMfaPhone(
  tenantId: string,
  userId: string,
  phone: string
): Promise<MfaFactors> {
  if (await phoneHeldByOtherUser(phone, userId)) {
    throw new Error(MFA_PHONE_IN_USE_MESSAGE);
  }
  try {
    await withTenantContext(tenantId, async () => {
      await getDb().user.update({
        where: { id: userId },
        data: { phone, phoneVerifiedAt: null },
      });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new Error(MFA_PHONE_IN_USE_MESSAGE);
    }
    throw error;
  }
  return loadMfaFactors(tenantId, userId);
}

async function issueOtpChallenge(
  input: { userId: string; tenantId: string },
  factors: MfaFactors,
  requested: MfaDeliveryChannel
): Promise<MfaChallengeView> {
  if (mfaNeedsPhoneCapture(factors)) {
    throw new Error(MFA_PHONE_REQUIRED_MESSAGE);
  }
  let channel: MfaDeliveryChannel = requested;
  const code = generatePhoneOtp();
  let delivery = await deliverMfaCode(
    channel,
    factors,
    code,
    input.userId,
    input.tenantId
  );
  if (!delivery.delivered && channel === "sms") {
    channel = "email";
    delivery = await deliverMfaCode(
      channel,
      factors,
      code,
      input.userId,
      input.tenantId
    );
  }
  if (!delivery.delivered) {
    throw new Error("We couldn't send a sign-in code. Try again in a few minutes.");
  }
  const created = await replaceChallenge({
    userId: input.userId,
    tenantId: input.tenantId,
    channel,
    phoneTokenHash: hashVerificationToken(code),
    phoneTokenExpiresAt: challengeExpiresAt(),
  });
  return challengeView(
    created.publicToken,
    channel,
    factors,
    true,
    delivery.devCode
  );
}

export async function startMfaChallenge(input: {
  userId: string;
  tenantId: string;
}): Promise<MfaChallengeView> {
  const factors = await loadMfaFactors(input.tenantId, input.userId);
  const channel = pickMfaChannel(factors);
  if (channel === "email") {
    return issueOtpChallenge(input, factors, "email");
  }
  const created = await replaceChallenge({
    userId: input.userId,
    tenantId: input.tenantId,
    channel: "choose",
  });
  return challengeView(created.publicToken, "choose", factors, false);
}

export async function saveMfaPhone(
  publicToken: string,
  phoneRaw: string
): Promise<MfaChallengeView> {
  const challenge = await loadChallengeOrThrow(publicToken);
  const phone = resolveMfaSmsPhone(null, phoneRaw);
  const factors = await attachMfaPhone(challenge.tenantId, challenge.userId, phone);
  return challengeView(challenge.publicToken, "choose", factors, false);
}

export async function getMfaChallenge(publicToken: string) {
  const token = publicToken.trim();
  if (!token) return null;
  return prisma.mfaLoginChallenge.findFirst({
    where: {
      publicToken: token,
      completedAt: null,
      expiresAt: { gt: new Date() },
    },
  });
}

async function loadChallengeOrThrow(publicToken: string) {
  const challenge = await getMfaChallenge(publicToken);
  if (!challenge) throw new Error("Invalid or expired verification code");
  if (challenge.attempts >= MAX_MFA_ATTEMPTS) {
    throw new Error("Too many incorrect codes. Request a new verification code.");
  }
  return challenge;
}

async function bumpAttempts(id: string): Promise<void> {
  await prisma.mfaLoginChallenge.update({
    where: { id },
    data: { attempts: { increment: 1 } },
  });
}

async function issueLoginTicket(challengeId: string): Promise<string> {
  const loginToken = randomBytes(32).toString("hex");
  await prisma.mfaLoginChallenge.update({
    where: { id: challengeId },
    data: {
      loginTokenHash: hashVerificationToken(loginToken),
      loginTokenExpiresAt: challengeExpiresAt(),
    },
  });
  return loginToken;
}

export async function completeMfaWithTotp(
  publicToken: string,
  code: string
): Promise<{ loginToken: string }> {
  const challenge = await loadChallengeOrThrow(publicToken);
  const secret = await withTenantContext(challenge.tenantId, async () => {
    const row = await getDb().totpCredential.findFirst({
      where: { userId: challenge.userId, enrolledAt: { not: null } },
    });
    if (!row) return null;
    const base32 = decryptSecret(row.secretCiphertext);
    const verified = verifyTotpCode(decodeBase32(base32), code, Date.now(), row.lastUsedStep);
    if (!verified.ok) return null;
    await getDb().totpCredential.update({
      where: { id: row.id },
      data: { lastUsedStep: verified.step },
    });
    return row;
  });
  if (!secret) {
    await bumpAttempts(challenge.id);
    throw new Error("Invalid or expired verification code");
  }
  return { loginToken: await issueLoginTicket(challenge.id) };
}

export async function completeMfaWithOtp(
  publicToken: string,
  code: string
): Promise<{ loginToken: string }> {
  const challenge = await loadChallengeOrThrow(publicToken);
  const trimmed = code.trim().replace(/\D/g, "");
  if (trimmed.length !== 6) throw new Error("Invalid or expired verification code");
  if (
    !challenge.phoneTokenHash ||
    !challenge.phoneTokenExpiresAt ||
    challenge.phoneTokenExpiresAt < new Date()
  ) {
    throw new Error("Verification code expired. Request a new code.");
  }
  if (challenge.phoneTokenHash !== hashVerificationToken(trimmed)) {
    await bumpAttempts(challenge.id);
    throw new Error("Invalid or expired verification code");
  }
  const factors = await loadMfaFactors(challenge.tenantId, challenge.userId);
  if (mfaNeedsPhoneCapture(factors)) {
    throw new Error(MFA_PHONE_REQUIRED_MESSAGE);
  }
  if (challenge.channel === "sms" && factors.phone) {
    await withTenantContext(challenge.tenantId, async () => {
      await getDb().user.updateMany({
        where: { id: challenge.userId, phoneVerifiedAt: null },
        data: { phoneVerifiedAt: new Date() },
      });
    });
  }
  return { loginToken: await issueLoginTicket(challenge.id) };
}

export async function completeMfaWithRecoveryCode(
  publicToken: string,
  code: string
): Promise<{ loginToken: string }> {
  const challenge = await loadChallengeOrThrow(publicToken);
  const normalized = normalizeRecoveryCode(code);
  if (normalized.length < 8) throw new Error("Invalid or expired verification code");
  const codeHash = hashVerificationToken(normalized);
  const used = await withTenantContext(challenge.tenantId, async () => {
    const row = await getDb().totpRecoveryCode.findFirst({
      where: { userId: challenge.userId, codeHash, usedAt: null },
    });
    if (!row) return false;
    await getDb().totpRecoveryCode.update({
      where: { id: row.id },
      data: { usedAt: new Date() },
    });
    return true;
  });
  if (!used) {
    await bumpAttempts(challenge.id);
    throw new Error("Invalid or expired verification code");
  }
  return { loginToken: await issueLoginTicket(challenge.id) };
}

export async function resendMfaCode(
  publicToken: string,
  channel?: MfaDeliveryChannel
): Promise<MfaChallengeView> {
  const challenge = await loadChallengeOrThrow(publicToken);
  const factors = await loadMfaFactors(challenge.tenantId, challenge.userId);
  if (mfaNeedsPhoneCapture(factors)) {
    throw new Error(MFA_PHONE_REQUIRED_MESSAGE);
  }
  let nextChannel: MfaDeliveryChannel =
    channel ?? (challenge.channel === "sms" ? "sms" : "email");
  const code = generatePhoneOtp();
  let delivery = await deliverMfaCode(
    nextChannel,
    factors,
    code,
    challenge.userId,
    challenge.tenantId
  );
  if (!delivery.delivered && nextChannel === "sms") {
    nextChannel = "email";
    delivery = await deliverMfaCode(
      nextChannel,
      factors,
      code,
      challenge.userId,
      challenge.tenantId
    );
  }
  if (!delivery.delivered) {
    throw new Error("We couldn't send a sign-in code. Try again in a few minutes.");
  }
  await prisma.mfaLoginChallenge.update({
    where: { id: challenge.id },
    data: {
      channel: nextChannel,
      phoneTokenHash: hashVerificationToken(code),
      phoneTokenExpiresAt: challengeExpiresAt(),
      attempts: 0,
    },
  });
  return challengeView(
    challenge.publicToken,
    nextChannel,
    factors,
    true,
    delivery.devCode
  );
}

export async function startTotpEnrollment(input: {
  userId: string;
  tenantId: string;
  email: string;
}): Promise<{ secretFormatted: string; otpauthUrl: string }> {
  const secret = generateTotpSecret();
  await withTenantContext(input.tenantId, async () => {
    const enrolled = await getDb().totpCredential.findFirst({
      where: { userId: input.userId, enrolledAt: { not: null } },
      select: { id: true },
    });
    if (enrolled) throw new Error("Authenticator is already on.");
    await getDb().totpCredential.deleteMany({
      where: { userId: input.userId, enrolledAt: null },
    });
    await getDb().totpCredential.create({
      data: {
        userId: input.userId,
        tenantId: input.tenantId,
        secretCiphertext: encryptSecret(secret.base32),
      },
    });
  });
  return {
    secretFormatted: formatTotpSecret(secret.base32),
    otpauthUrl: totpOtpauthUrl({ email: input.email, secretBase32: secret.base32 }),
  };
}

export async function confirmTotpEnrollment(input: {
  userId: string;
  tenantId: string;
  code: string;
}): Promise<{ recoveryCodes: string[] }> {
  const recoveryCodes = generateRecoveryCodes();
  await withTenantContext(input.tenantId, async () => {
    const pending = await getDb().totpCredential.findFirst({
      where: { userId: input.userId, enrolledAt: null },
    });
    if (!pending) throw new Error("Authenticator setup expired. Start again.");
    const verified = verifyTotpCode(
      decodeBase32(decryptSecret(pending.secretCiphertext)),
      input.code
    );
    if (!verified.ok) throw new Error("Invalid or expired verification code");
    await getDb().totpCredential.update({
      where: { id: pending.id },
      data: { enrolledAt: new Date(), lastUsedStep: verified.step },
    });
    await getDb().totpRecoveryCode.deleteMany({ where: { userId: input.userId } });
    await getDb().totpRecoveryCode.createMany({
      data: recoveryCodes.map((code) => ({
        userId: input.userId,
        tenantId: input.tenantId,
        codeHash: hashVerificationToken(normalizeRecoveryCode(code)),
      })),
    });
  });
  return { recoveryCodes };
}

export async function startTotpEnrollmentForChallenge(publicToken: string): Promise<{
  publicToken: string;
  secretFormatted: string;
  otpauthUrl: string;
}> {
  const challenge = await loadChallengeOrThrow(publicToken);
  const email = await withAuthLookupContext(challenge.userId, async () => {
    const row = await getDb().user.findFirst({
      where: { id: challenge.userId },
      select: { email: true },
    });
    return row?.email ?? null;
  });
  if (!email) throw new Error("Account not found");
  const setup = await startTotpEnrollment({
    userId: challenge.userId,
    tenantId: challenge.tenantId,
    email,
  });
  await prisma.mfaLoginChallenge.update({
    where: { id: challenge.id },
    data: { channel: "email" },
  });
  return { publicToken: challenge.publicToken, ...setup };
}

export async function confirmTotpEnrollmentForChallenge(
  publicToken: string,
  code: string
): Promise<{ loginToken: string; recoveryCodes: string[] }> {
  const challenge = await loadChallengeOrThrow(publicToken);
  const { recoveryCodes } = await confirmTotpEnrollment({
    userId: challenge.userId,
    tenantId: challenge.tenantId,
    code,
  });
  return { loginToken: await issueLoginTicket(challenge.id), recoveryCodes };
}

export async function consumeMfaLoginToken(rawToken: string): Promise<MfaLoginUser | null> {
  const token = rawToken.trim();
  if (!token) return null;
  const tokenHash = hashVerificationToken(token);
  const challenge = await prisma.mfaLoginChallenge.findFirst({
    where: {
      loginTokenHash: tokenHash,
      completedAt: null,
      loginTokenExpiresAt: { gt: new Date() },
    },
  });
  if (!challenge) return null;
  const claimed = await prisma.mfaLoginChallenge.updateMany({
    where: {
      id: challenge.id,
      loginTokenHash: tokenHash,
      loginTokenExpiresAt: { gt: new Date() },
    },
    data: {
      completedAt: new Date(),
      loginTokenHash: null,
      loginTokenExpiresAt: null,
    },
  });
  if (claimed.count !== 1) return null;

  return withTenantContext(challenge.tenantId, async () => {
    const row = await getDb().user.findFirst({
      where: { id: challenge.userId },
      include: { tenant: { select: { productKind: true, idePlan: true } } },
    });
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      name: row.fullName,
      tenantId: row.tenantId,
      role: row.role as MfaLoginUser["role"],
      productKind: row.tenant.productKind,
      idePlan: row.tenant.idePlan,
      emailVerified: Boolean(row.emailVerifiedAt || row.phoneVerifiedAt),
    };
  });
}
