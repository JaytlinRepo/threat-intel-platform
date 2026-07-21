"use server";

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { verifyEmailToken } from "@/lib/auth/email-verification";
import { verifyPhoneOtp } from "@/lib/auth/phone-verification";
import { maskPhoneNumber } from "@/lib/auth/phone";
import {
  sendEmailWithPhoneBackup,
  sendPhoneOtpWithEmailBackup,
} from "@/lib/auth/send-verification-with-backup";
import { withAuthLookupContext } from "@/lib/db/tenant-context";
import { signUpIdeAccount, type IdeSignupInput } from "./signup";
import { requireIdeSession } from "./actions-session";

/** Mint a short-lived proof so Lookup testers can NextAuth-switch into Acme demo personas. */
export async function ideMintDemoSwitchProofAction(personaId: string): Promise<{ proof: string }> {
  const { session } = await requireIdeSession();
  const { isEnterpriseDemoSwitchPersonaId } = await import("@/lib/auth/resolve-demo-user");
  if (!isEnterpriseDemoSwitchPersonaId(personaId)) {
    throw new Error("Invalid demo persona");
  }
  const liveSession = await getServerSession(authOptions);
  const flagged =
    liveSession?.canAccessDemoLogin === true ||
    (await withAuthLookupContext(session.userId, async () => {
      const { getDb } = await import("@/lib/db/transaction-context");
      const row = await getDb().user.findFirst({
        where: { id: session.userId },
        select: { canAccessDemoLogin: true },
      });
      return row?.canAccessDemoLogin === true;
    }));
  if (!flagged) throw new Error("Enterprise demo is not enabled for this account");

  const { mintDemoSwitchProof } = await import("@/lib/auth/demo-switch-proof");
  return { proof: mintDemoSwitchProof({ actorId: session.userId, personaId }) };
}

export async function ideSignUpAction(input: IdeSignupInput) {
  return signUpIdeAccount(input);
}

export async function ideVerifyEmailAction(token: string) {
  const result = await verifyEmailToken(token);
  if (!result) throw new Error("Invalid or expired verification link");

  // First unlock via email — fire ops + welcome. Skip when phone already unlocked.
  const profile = await withAuthLookupContext(result.userId, async () => {
    const { getDb } = await import("@/lib/db/transaction-context");
    return getDb().user.findFirst({
      where: { id: result.userId },
      select: {
        id: true,
        tenantId: true,
        email: true,
        fullName: true,
        passwordHash: true,
        phoneVerifiedAt: true,
        tenant: { select: { idePlan: true } },
      },
    });
  });

  if (profile && !profile.phoneVerifiedAt) {
    const { fireLookupFirstUnlockNotifications } = await import(
      "@/lib/ide/lookup-first-unlock"
    );
    await fireLookupFirstUnlockNotifications({
      userId: profile.id,
      tenantId: profile.tenantId,
      email: profile.email,
      fullName: profile.fullName,
      idePlan: profile.tenant?.idePlan,
      verifyChannel: "email",
      isOauthAccount: !profile.passwordHash,
    });
  }

  return result;
}

export async function ideVerifyPhoneAction(code: string) {
  const { session, ctx } = await requireIdeSession();
  const wasAlreadyVerified = Boolean(ctx.phoneVerifiedAt);
  const accountAlreadyUnlocked = Boolean(ctx.emailVerifiedAt || ctx.phoneVerifiedAt);
  const result = await verifyPhoneOtp(session.userId, code);
  if (!result) throw new Error("Invalid or expired verification code");

  // Google / SSO-only accounts: treating phone verify as full unlock also marks
  // email verified (Google already asserted the address).
  const profile = await withAuthLookupContext(session.userId, async () => {
    const { getDb } = await import("@/lib/db/transaction-context");
    const row = await getDb().user.findFirst({
      where: { id: session.userId },
      select: {
        passwordHash: true,
        emailVerifiedAt: true,
        email: true,
        fullName: true,
        tenant: { select: { idePlan: true } },
      },
    });
    if (row && !row.passwordHash && !row.emailVerifiedAt) {
      await getDb().user.update({
        where: { id: session.userId },
        data: { emailVerifiedAt: new Date() },
      });
    }
    return row;
  });

  // First unlock via phone — ops + welcome once they can access.
  if (!wasAlreadyVerified && !accountAlreadyUnlocked && profile) {
    const { fireLookupFirstUnlockNotifications } = await import(
      "@/lib/ide/lookup-first-unlock"
    );
    await fireLookupFirstUnlockNotifications({
      userId: session.userId,
      tenantId: ctx.tenantId,
      email: profile.email,
      fullName: profile.fullName,
      idePlan: profile.tenant?.idePlan,
      verifyChannel: "phone",
      isOauthAccount: !profile.passwordHash,
    });
  }

  return result;
}

/** Status for /lookup/verify-account — drives phone-collect vs OTP vs email UI. */
export async function ideVerificationStatusAction(): Promise<{
  hasPassword: boolean;
  hasPhone: boolean;
  maskedPhone: string | null;
  phoneVerified: boolean;
  emailVerified: boolean;
  accountVerified: boolean;
}> {
  const { session, ctx } = await requireIdeSession();
  const row = await withAuthLookupContext(session.userId, async () => {
    const { getDb } = await import("@/lib/db/transaction-context");
    return getDb().user.findFirst({
      where: { id: session.userId },
      select: {
        passwordHash: true,
        phone: true,
        phoneVerifiedAt: true,
        emailVerifiedAt: true,
      },
    });
  });
  return {
    hasPassword: Boolean(row?.passwordHash),
    hasPhone: Boolean(row?.phone),
    maskedPhone: row?.phone ? maskPhoneNumber(row.phone) : null,
    phoneVerified: Boolean(row?.phoneVerifiedAt ?? ctx.phoneVerifiedAt),
    emailVerified: Boolean(row?.emailVerifiedAt ?? ctx.emailVerifiedAt),
    accountVerified: ctx.accountVerified,
  };
}

/** Collect phone, text OTP; on SMS failure email a verification link as backup. */
export async function ideSetPhoneAndSendOtpAction(phoneRaw: string): Promise<{
  maskedPhone: string;
  message: string;
  smsDelivered: boolean;
  emailBackupSent: boolean;
  devCode?: string;
  devLink?: string;
}> {
  const { session, ctx } = await requireIdeSession();
  if (ctx.phoneVerifiedAt) {
    throw new Error("Phone is already verified");
  }
  const { normalizePhoneNumber } = await import("@/lib/auth/phone");
  const phone = normalizePhoneNumber(phoneRaw);

  const { withAuthPhoneContext } = await import("@/lib/db/tenant-context");
  const { getDb } = await import("@/lib/db/transaction-context");
  const taken = await withAuthPhoneContext(phone, async () => {
    const existing = await getDb().user.findFirst({
      where: { phone, NOT: { id: session.userId } },
      select: { id: true },
    });
    return Boolean(existing);
  });
  if (taken) {
    throw new Error("An account with this phone number already exists. Try signing in.");
  }

  await withAuthLookupContext(session.userId, async () => {
    await getDb().user.update({
      where: { id: session.userId },
      data: { phone, phoneVerifiedAt: null },
    });
  });

  const dual = await sendPhoneOtpWithEmailBackup({
    userId: session.userId,
    phone,
    tenantId: ctx.tenantId,
  });
  return {
    maskedPhone: maskPhoneNumber(phone),
    message: dual.message,
    smsDelivered: dual.smsDelivered,
    emailBackupSent: dual.emailBackupSent,
    devCode: dual.devCode,
    devLink: dual.devLink,
  };
}

export async function ideConsumeOauthCheckoutAction(): Promise<{ path: string | null }> {
  await requireIdeSession();
  const { consumeLookupOauthCheckoutPath } = await import(
    "@/lib/auth/lookup-oauth-signup-intent"
  );
  return { path: await consumeLookupOauthCheckoutPath() };
}

export async function ideResendVerificationAction(): Promise<{
  message: string;
  emailDelivered: boolean;
  smsBackupSent: boolean;
  devLink?: string;
  devCode?: string;
  maskedPhone?: string;
}> {
  const { session, ctx } = await requireIdeSession();
  if (ctx.emailVerifiedAt) {
    return {
      message: "Email is already verified.",
      emailDelivered: true,
      smsBackupSent: false,
    };
  }
  const dual = await sendEmailWithPhoneBackup({
    userId: session.userId,
    tenantId: ctx.tenantId,
  });
  return {
    message: dual.message,
    emailDelivered: dual.emailDelivered,
    smsBackupSent: dual.smsBackupSent,
    devLink: dual.devLink,
    devCode: dual.devCode,
    maskedPhone: dual.maskedPhone,
  };
}

export async function ideResendPhoneVerificationAction(): Promise<{
  message: string;
  smsDelivered: boolean;
  emailBackupSent: boolean;
  devCode?: string;
  devLink?: string;
  maskedPhone?: string;
}> {
  const { session, ctx } = await requireIdeSession();
  if (ctx.phoneVerifiedAt) {
    return {
      message: "Phone is already verified.",
      smsDelivered: true,
      emailBackupSent: false,
    };
  }
  const { getDb } = await import("@/lib/db/transaction-context");
  const user = await withAuthLookupContext(session.userId, async () =>
    getDb().user.findFirst({
      where: { id: session.userId },
      select: { phone: true },
    })
  );
  if (!user?.phone) throw new Error("No phone number on this account");

  const dual = await sendPhoneOtpWithEmailBackup({
    userId: session.userId,
    phone: user.phone,
    tenantId: ctx.tenantId,
  });
  return {
    message: dual.message,
    smsDelivered: dual.smsDelivered,
    emailBackupSent: dual.emailBackupSent,
    devCode: dual.devCode,
    devLink: dual.devLink,
    maskedPhone: maskPhoneNumber(user.phone),
  };
}
