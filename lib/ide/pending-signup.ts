/**
 * Lookup signup intents — stored until the user verifies email or phone.
 * No User/Tenant row exists until verification completes.
 */

import { randomBytes, randomInt } from "node:crypto";
import { prisma } from "@/lib/db/client";
import { getDb } from "@/lib/db/transaction-context";
import { withAuthEmailContext, withAuthLookupContext, withAuthPhoneContext } from "@/lib/db/tenant-context";
import { hashPassword, passwordStrengthError } from "@/lib/auth/password";
import { setUserPasswordHash } from "@/lib/auth/password-repository";
import { markTenantIdeAccount } from "@/lib/auth/email-verification";
import { normalizePhoneNumber } from "@/lib/auth/phone";
import { sendVerificationSms } from "@/lib/sms/send-verification-sms";
import { BRAND_APP_URL } from "@/lib/brand-constants";
import { sendVerificationEmailMessage } from "@/lib/email/transactional";
import { enrollCustomer } from "@/lib/ops/customer-enrollment";
import { slugifyCustomerName, tenantIdFromSlug } from "@/lib/ops/customer-slug";
import { userAcceptanceDocuments } from "@/lib/legal/catalog";
import { recordUserLegalAcceptance } from "@/lib/persistence/repositories/legal-acceptance";
import { assertSignupEmailAllowed } from "@/lib/ide/signup-email-policy";
import { normalizeIdePlan, type IdePlan } from "@/lib/ide/plans";
import { generateVerificationToken, hashVerificationToken } from "@/lib/ide/usage";
import { lookupBillingPayPath } from "@/lib/lookup-product";
import { requiresStripeCheckout } from "@/lib/stripe/config";
import type { BillingInterval } from "@/lib/stripe/pricing";
import { notifyLookupSignupVerified } from "@/lib/ide/lookup-ops-alerts";
import { sendLookupWelcomeEmail } from "@/lib/ide/lookup-welcome";

export const SIGNUP_VERIFY_PATH = "/signup/verify";
/** Email link + SMS code validity — each resend rotates credentials and resets this window. */
const VERIFICATION_LINK_TTL_MINUTES = 10;
/** How long the unsigned signup intent remains resendable before the user must start over. */
const PENDING_SIGNUP_TTL_HOURS = 24;
const MAX_PHONE_OTP_ATTEMPTS = 5;

function verificationLinkExpiresAt(from = Date.now()): Date {
  return new Date(from + VERIFICATION_LINK_TTL_MINUTES * 60 * 1000);
}

export type SignupVerifyChannel = "email" | "phone";

export interface CreatePendingSignupInput {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  acceptedTerms: boolean;
  plan?: IdePlan;
  billingInterval?: BillingInterval;
}

export interface CreatePendingSignupResult {
  publicToken: string;
  email: string;
  phone: string;
  verificationSent: boolean;
  phoneVerificationSent: boolean;
  devVerificationLink?: string;
  devPhoneCode?: string;
  selectedPlan: IdePlan;
}

export interface CompletePendingSignupResult {
  tenantId: string;
  userId: string;
  email: string;
  /**
   * One-time login handoff for the verify page — never the password.
   * Exchange via the `signup-login` credentials provider; single use, short TTL.
   */
  loginToken: string;
  /** On-site Payment Element path when a paid plan was selected. */
  checkoutPath?: string;
  /** @deprecated Hosted Checkout URL — prefer checkoutPath. */
  checkoutUrl?: string;
  selectedPlan: IdePlan;
}

const LOGIN_TOKEN_TTL_MINUTES = 10;

function signupVerifyUrl(publicToken: string): string {
  return `${BRAND_APP_URL.replace(/\/$/, "")}${SIGNUP_VERIFY_PATH}?pending=${encodeURIComponent(publicToken)}`;
}

function signupEmailVerifyUrl(emailToken: string): string {
  return `${BRAND_APP_URL.replace(/\/$/, "")}${SIGNUP_VERIFY_PATH}?emailToken=${encodeURIComponent(emailToken)}`;
}

function generatePhoneOtp(): string {
  return String(randomInt(100_000, 999_999));
}

async function isUserEmailTaken(email: string): Promise<boolean> {
  return withAuthEmailContext(email, async () => {
    const row = await getDb().user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    });
    return Boolean(row);
  });
}

async function isUserPhoneTaken(phone: string): Promise<boolean> {
  return withAuthPhoneContext(phone, async () => {
    const row = await getDb().user.findFirst({
      where: { phone },
      select: { id: true },
    });
    return Boolean(row);
  });
}

async function isEmailTaken(email: string): Promise<boolean> {
  const pending = await prisma.pendingLookupSignup.findFirst({
    where: { email, completedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true },
  });
  if (pending) return true;

  return withAuthEmailContext(email, async () => {
    const row = await getDb().user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    });
    return Boolean(row);
  });
}

async function isPhoneTaken(phone: string): Promise<boolean> {
  const pending = await prisma.pendingLookupSignup.findFirst({
    where: { phone, completedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true },
  });
  if (pending) return true;

  return withAuthPhoneContext(phone, async () => {
    const row = await getDb().user.findFirst({
      where: { phone },
      select: { id: true },
    });
    return Boolean(row);
  });
}

async function uniqueSlug(base: string): Promise<string> {
  const root = slugifyCustomerName(base) || "analyst";
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const suffix = randomBytes(3).toString("hex");
    const candidate = `ide_${root}_${suffix}`.slice(0, 32);
    const existing = await prisma.tenant.findUnique({
      where: { id: tenantIdFromSlug(candidate) },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  throw new Error("Could not allocate a workspace. Try again.");
}

async function sendPendingSignupEmail(input: {
  email: string;
  fullName: string;
  emailToken: string;
}): Promise<{ delivered: boolean; devLink?: string }> {
  const link = signupEmailVerifyUrl(input.emailToken);
  const result = await sendVerificationEmailMessage({
    email: input.email,
    fullName: input.fullName,
    verifyUrl: link,
    expiresMinutes: VERIFICATION_LINK_TTL_MINUTES,
  });

  if (result.delivered) return { delivered: true };
  if (result.devLogged) {
    console.info(`[Lookup] Signup verification link for ${input.email}: ${link}`);
    return { delivered: false, devLink: link };
  }
  const error = result.results.find((r) => r.error)?.error;
  throw new Error(error ?? "Email delivery failed");
}

export async function createPendingLookupSignup(
  input: CreatePendingSignupInput
): Promise<CreatePendingSignupResult> {
  const plan = normalizeIdePlan(input.plan);
  const fullName = input.fullName.trim();
  const email = input.email.trim().toLowerCase();
  const phone = normalizePhoneNumber(input.phone);

  if (!fullName) throw new Error("Your name is required");
  if (!email) throw new Error("Email is required");
  assertSignupEmailAllowed(email, "password");

  const strengthError = passwordStrengthError(input.password);
  if (strengthError) throw new Error(strengthError);
  if (!input.acceptedTerms) {
    throw new Error("You must accept the Terms of Service and Privacy Policy to create an account.");
  }

  // Clear incomplete attempts for this email/phone before uniqueness checks so
  // a restart (same phone, new email, etc.) is not blocked by our own pending row.
  await prisma.pendingLookupSignup.deleteMany({
    where: {
      OR: [{ email }, { phone }],
      completedAt: null,
    },
  });

  if (await isEmailTaken(email) || await isPhoneTaken(phone)) {
    // Anti-enumeration: identical success shape; token cannot complete verify.
    return {
      publicToken: randomBytes(24).toString("hex"),
      email,
      phone,
      verificationSent: true,
      phoneVerificationSent: true,
      selectedPlan: plan,
    };
  }

  const emailToken = generateVerificationToken();
  const phoneCode = generatePhoneOtp();
  const now = Date.now();
  const pendingExpiresAt = new Date(now + PENDING_SIGNUP_TTL_HOURS * 60 * 60 * 1000);
  const linkExpiresAt = verificationLinkExpiresAt(now);
  const publicToken = randomBytes(24).toString("hex");

  const pending = await prisma.pendingLookupSignup.create({
    data: {
      publicToken,
      fullName,
      email,
      phone,
      passwordHash: hashPassword(input.password),
      selectedPlan: plan,
      billingInterval: input.billingInterval ?? null,
      emailTokenHash: hashVerificationToken(emailToken),
      emailTokenExpiresAt: linkExpiresAt,
      phoneTokenHash: hashVerificationToken(phoneCode),
      phoneTokenExpiresAt: linkExpiresAt,
      expiresAt: pendingExpiresAt,
    },
  });

  // Soft-fail each channel independently so SMS↔email can back each other up.
  const emailDelivery = await sendPendingSignupEmail({
    email,
    fullName,
    emailToken,
  }).catch((error: unknown) => {
    console.error("[Lookup] signup email verification failed:", error);
    return {
      delivered: false as const,
      devLink: undefined as string | undefined,
      error: error instanceof Error ? error.message : String(error),
    };
  });

  const phoneDelivery = await sendVerificationSms({ phone, code: phoneCode }).catch(
    (error: unknown) => {
      console.error("[Lookup] signup phone verification SMS failed:", error);
      return {
        delivered: false as const,
        devCode: undefined as string | undefined,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  );

  if (!emailDelivery.delivered && !emailDelivery.devLink && !phoneDelivery.delivered && !phoneDelivery.devCode) {
    const emailError = "error" in emailDelivery ? emailDelivery.error : undefined;
    const phoneError = phoneDelivery.error;
    throw new Error(
      [
        "Could not deliver verification by email or text.",
        emailError,
        phoneError,
      ]
        .filter(Boolean)
        .join(" ")
    );
  }

  return {
    publicToken: pending.publicToken,
    email,
    phone,
    verificationSent: Boolean(emailDelivery.delivered || emailDelivery.devLink),
    phoneVerificationSent: Boolean(phoneDelivery.delivered || phoneDelivery.devCode),
    devVerificationLink: emailDelivery.devLink,
    devPhoneCode: phoneDelivery.devCode,
    selectedPlan: plan,
  };
}

export async function getPendingSignupByPublicToken(publicToken: string) {
  return prisma.pendingLookupSignup.findFirst({
    where: {
      publicToken: publicToken.trim(),
      completedAt: null,
      expiresAt: { gt: new Date() },
    },
  });
}

async function refreshPendingPhoneOtp(pendingId: string, phone: string) {
  const code = generatePhoneOtp();
  const expiresAt = verificationLinkExpiresAt();
  // Rotate OTP hash — previous text codes stop working immediately.
  await prisma.pendingLookupSignup.update({
    where: { id: pendingId },
    data: {
      phoneTokenHash: hashVerificationToken(code),
      phoneTokenExpiresAt: expiresAt,
      phoneOtpAttempts: 0,
    },
  });
  return sendVerificationSms({ phone, code });
}

export async function resendPendingSignupEmail(
  publicToken: string
): Promise<{
  message: string;
  emailDelivered: boolean;
  smsBackupSent: boolean;
  devLink?: string;
  devCode?: string;
}> {
  const pending = await getPendingSignupByPublicToken(publicToken);
  if (!pending) throw new Error("Signup request not found or expired");

  const emailToken = generateVerificationToken();
  const linkExpiresAt = verificationLinkExpiresAt();

  // Rotate the email token hash — any previous link stops working immediately.
  await prisma.pendingLookupSignup.update({
    where: { id: pending.id },
    data: {
      emailTokenHash: hashVerificationToken(emailToken),
      emailTokenExpiresAt: linkExpiresAt,
    },
  });

  const emailDelivery = await sendPendingSignupEmail({
    email: pending.email,
    fullName: pending.fullName,
    emailToken,
  }).catch((error: unknown) => {
    console.error("[Lookup] signup email resend failed:", error);
    return {
      delivered: false as const,
      devLink: undefined as string | undefined,
      error: error instanceof Error ? error.message : String(error),
    };
  });

  if (emailDelivery.delivered || emailDelivery.devLink) {
    return {
      message: "New verification email sent — your previous link no longer works.",
      emailDelivered: true,
      smsBackupSent: false,
      devLink: emailDelivery.devLink,
    };
  }

  const phoneDelivery = await refreshPendingPhoneOtp(pending.id, pending.phone).catch(
    (error: unknown) => {
      console.error("[Lookup] signup phone backup after email failure:", error);
      return {
        delivered: false as const,
        devCode: undefined as string | undefined,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  );

  if (phoneDelivery.delivered || phoneDelivery.devCode) {
    return {
      message: "Email delivery failed — we texted a verification code instead.",
      emailDelivered: false,
      smsBackupSent: true,
      devCode: phoneDelivery.devCode,
    };
  }

  throw new Error(
    [
      "Could not deliver verification by email or text.",
      "error" in emailDelivery ? emailDelivery.error : undefined,
      phoneDelivery.error,
    ]
      .filter(Boolean)
      .join(" ")
  );
}

export async function resendPendingSignupPhone(
  publicToken: string
): Promise<{
  message: string;
  smsDelivered: boolean;
  emailBackupSent: boolean;
  devCode?: string;
  devLink?: string;
}> {
  const pending = await getPendingSignupByPublicToken(publicToken);
  if (!pending) throw new Error("Signup request not found or expired");

  const phoneDelivery = await refreshPendingPhoneOtp(pending.id, pending.phone).catch(
    (error: unknown) => {
      console.error("[Lookup] signup phone resend failed:", error);
      return {
        delivered: false as const,
        devCode: undefined as string | undefined,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  );

  if (phoneDelivery.delivered || phoneDelivery.devCode) {
    return {
      message: "New verification code sent — your previous code no longer works.",
      smsDelivered: true,
      emailBackupSent: false,
      devCode: phoneDelivery.devCode,
    };
  }

  const emailToken = generateVerificationToken();
  const linkExpiresAt = verificationLinkExpiresAt();
  await prisma.pendingLookupSignup.update({
    where: { id: pending.id },
    data: {
      emailTokenHash: hashVerificationToken(emailToken),
      emailTokenExpiresAt: linkExpiresAt,
    },
  });

  const emailDelivery = await sendPendingSignupEmail({
    email: pending.email,
    fullName: pending.fullName,
    emailToken,
  }).catch((error: unknown) => {
    console.error("[Lookup] signup email backup after SMS failure:", error);
    return {
      delivered: false as const,
      devLink: undefined as string | undefined,
      error: error instanceof Error ? error.message : String(error),
    };
  });

  if (emailDelivery.delivered || emailDelivery.devLink) {
    return {
      message: "Text delivery failed — we emailed a verification link instead.",
      smsDelivered: false,
      emailBackupSent: true,
      devLink: emailDelivery.devLink,
    };
  }

  throw new Error(
    [
      "Could not deliver verification by text or email.",
      phoneDelivery.error,
      "error" in emailDelivery ? emailDelivery.error : undefined,
    ]
      .filter(Boolean)
      .join(" ")
  );
}

async function recordSignupLegalAcceptances(tenantId: string, userId: string): Promise<void> {
  for (const document of userAcceptanceDocuments()) {
    await recordUserLegalAcceptance({
      tenantId,
      userId,
      documentId: document.id,
      documentVersion: document.version,
    });
  }
}

async function provisionPendingSignup(
  pending: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    passwordHash: string;
    selectedPlan: string;
    billingInterval: string | null;
  },
  channel: SignupVerifyChannel
): Promise<CompletePendingSignupResult> {
  if (await isUserEmailTaken(pending.email)) {
    throw new Error("An account with this email already exists. Try signing in.");
  }
  if (await isUserPhoneTaken(pending.phone)) {
    throw new Error("An account with this phone number already exists. Try signing in.");
  }

  const plan = normalizeIdePlan(pending.selectedPlan);
  const provisionPlan: IdePlan = requiresStripeCheckout(plan) ? "free" : plan;
  const slug = await uniqueSlug(pending.email.split("@")[0] || pending.fullName);

  const enrolled = await enrollCustomer({
    companyName: `${pending.fullName.split(" ")[0] ?? "Analyst"}'s workspace`,
    slug,
    region: "East US 2",
    adminFullName: pending.fullName,
    adminEmail: pending.email,
    seedMode: "empty",
    adminPassword: randomBytes(32).toString("hex"),
  });

  await markTenantIdeAccount(enrolled.tenantId, provisionPlan);

  const user = await prisma.user.findFirst({
    where: { tenantId: enrolled.tenantId, email: pending.email },
    select: { id: true },
  });
  if (!user) throw new Error("Account provisioning failed");

  await setUserPasswordHash(enrolled.tenantId, user.id, pending.passwordHash);

  const verifiedAt = new Date();
  await withAuthLookupContext(user.id, async () => {
    await getDb().user.update({
      where: { id: user.id },
      data: {
        phone: pending.phone,
        emailVerifiedAt: channel === "email" ? verifiedAt : null,
        phoneVerifiedAt: channel === "phone" ? verifiedAt : null,
      },
    });
  });

  await recordSignupLegalAcceptances(enrolled.tenantId, user.id);

  const loginToken = generateVerificationToken();
  await prisma.pendingLookupSignup.update({
    where: { id: pending.id },
    data: {
      completedAt: verifiedAt,
      createdTenantId: enrolled.tenantId,
      loginTokenHash: hashVerificationToken(loginToken),
      loginTokenExpiresAt: new Date(
        verifiedAt.getTime() + LOGIN_TOKEN_TTL_MINUTES * 60 * 1000
      ),
    },
  });

  let checkoutPath: string | undefined;
  if (requiresStripeCheckout(plan)) {
    const billingInterval =
      (pending.billingInterval as BillingInterval | null) ?? "monthly";
    checkoutPath = lookupBillingPayPath(plan, billingInterval);
  }

  await notifyLookupSignupVerified({
    email: pending.email,
    fullName: pending.fullName,
    tenantId: enrolled.tenantId,
    userId: user.id,
    verifyChannel: channel,
    selectedPlan: plan,
    checkoutStarted: Boolean(checkoutPath),
  }).catch((err) => {
    console.error("[signup] lookup signup ops alert failed", err);
  });

  await sendLookupWelcomeEmail({
    email: pending.email,
    fullName: pending.fullName,
    plan,
    checkoutStarted: Boolean(checkoutPath),
    userId: user.id,
    tenantId: enrolled.tenantId,
  }).catch((err) => {
    console.error("[signup] lookup welcome email failed", err);
  });

  return {
    tenantId: enrolled.tenantId,
    userId: user.id,
    email: pending.email,
    loginToken,
    checkoutPath,
    selectedPlan: plan,
  };
}

export type SignupLoginUser = {
  id: string;
  email: string;
  name: string;
  tenantId: string;
  role: "user" | "admin";
  productKind: string | null;
  idePlan: string | null;
};

/**
 * Consume a one-time post-verify login token. Returns the provisioned user once;
 * concurrent or replayed uses return null.
 */
export async function consumeSignupLoginToken(
  rawToken: string
): Promise<SignupLoginUser | null> {
  const token = rawToken.trim();
  if (!token) return null;

  const tokenHash = hashVerificationToken(token);
  const pending = await prisma.pendingLookupSignup.findFirst({
    where: {
      loginTokenHash: tokenHash,
      completedAt: { not: null },
      createdTenantId: { not: null },
      loginTokenExpiresAt: { gt: new Date() },
    },
    select: {
      id: true,
      email: true,
      createdTenantId: true,
    },
  });
  if (!pending?.createdTenantId) return null;

  // Optimistic lock — only one concurrent consumer wins.
  const claimed = await prisma.pendingLookupSignup.updateMany({
    where: {
      id: pending.id,
      loginTokenHash: tokenHash,
      loginTokenExpiresAt: { gt: new Date() },
    },
    data: {
      loginTokenHash: null,
      loginTokenExpiresAt: null,
    },
  });
  if (claimed.count !== 1) return null;

  const user = await withAuthEmailContext(pending.email, async () =>
    getDb().user.findFirst({
      where: {
        email: { equals: pending.email, mode: "insensitive" },
        tenantId: pending.createdTenantId!,
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        tenantId: true,
        tenant: { select: { productKind: true, idePlan: true } },
      },
    })
  );
  if (!user) return null;

  return {
    id: user.id,
    email: user.email,
    name: user.fullName,
    tenantId: user.tenantId,
    role: user.role as "user" | "admin",
    productKind: user.tenant.productKind,
    idePlan: user.tenant.idePlan,
  };
}

export async function completePendingSignupByEmailToken(
  emailToken: string
): Promise<CompletePendingSignupResult> {
  const tokenHash = hashVerificationToken(emailToken.trim());
  const pending = await prisma.pendingLookupSignup.findFirst({
    where: {
      emailTokenHash: tokenHash,
      completedAt: null,
      emailTokenExpiresAt: { gt: new Date() },
      expiresAt: { gt: new Date() },
    },
  });
  if (!pending) throw new Error("Invalid or expired verification link");

  return provisionPendingSignup(pending, "email");
}

export async function completePendingSignupByPhoneCode(
  publicToken: string,
  code: string
): Promise<CompletePendingSignupResult> {
  const trimmed = code.trim().replace(/\D/g, "");
  if (trimmed.length !== 6) throw new Error("Invalid or expired verification code");

  const pending = await getPendingSignupByPublicToken(publicToken);
  if (!pending) throw new Error("Signup request not found or expired");

  if (pending.phoneOtpAttempts >= MAX_PHONE_OTP_ATTEMPTS) {
    throw new Error("Too many incorrect codes. Request a new verification code.");
  }

  if (
    !pending.phoneTokenHash ||
    !pending.phoneTokenExpiresAt ||
    pending.phoneTokenExpiresAt < new Date()
  ) {
    throw new Error("Verification code expired. Request a new code.");
  }

  const tokenHash = hashVerificationToken(trimmed);
  if (pending.phoneTokenHash !== tokenHash) {
    await prisma.pendingLookupSignup.update({
      where: { id: pending.id },
      data: { phoneOtpAttempts: { increment: 1 } },
    });
    throw new Error("Invalid or expired verification code");
  }

  return provisionPendingSignup(pending, "phone");
}

export function buildSignupVerifyPageUrl(publicToken: string): string {
  return signupVerifyUrl(publicToken);
}
