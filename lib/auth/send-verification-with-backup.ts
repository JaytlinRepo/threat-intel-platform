/**
 * Account verification send helpers with SMS↔email backup.
 */
import { maskPhoneNumber } from "@/lib/auth/phone";
import {
  createEmailVerificationToken,
  sendVerificationEmail,
} from "@/lib/auth/email-verification";
import { sendPhoneVerificationOtp } from "@/lib/auth/phone-verification";
import {
  describeDualChannelResult,
  sendWithChannelBackup,
} from "@/lib/auth/verification-channel-fallback";
import { getDb } from "@/lib/db/transaction-context";
import { withAuthLookupContext } from "@/lib/db/tenant-context";

export async function sendPhoneOtpWithEmailBackup(input: {
  userId: string;
  phone: string;
  tenantId: string;
}): Promise<{
  message: string;
  smsDelivered: boolean;
  emailBackupSent: boolean;
  devCode?: string;
  devLink?: string;
}> {
  const user = await withAuthLookupContext(input.userId, async () =>
    getDb().user.findFirst({
      where: { id: input.userId },
      select: { email: true, fullName: true, emailVerifiedAt: true },
    })
  );
  if (!user) throw new Error("Account not found");

  const dual = await sendWithChannelBackup({
    primary: async () => {
      const sms = await sendPhoneVerificationOtp({
        userId: input.userId,
        phone: input.phone,
      });
      return {
        delivered: sms.delivered,
        error: sms.error,
        devCode: sms.devCode,
      };
    },
    backup: async () => {
      if (user.emailVerifiedAt) {
        return { delivered: false, error: "Email already verified" };
      }
      const token = await createEmailVerificationToken(input.userId);
      const email = await sendVerificationEmail({
        email: user.email,
        fullName: user.fullName,
        token,
        userId: input.userId,
        tenantId: input.tenantId,
      });
      return {
        delivered: email.delivered,
        devLink: email.devLink,
      };
    },
  });

  if (
    !dual.primary.delivered &&
    !dual.primary.devCode &&
    !dual.backup?.delivered &&
    !dual.backup?.devLink
  ) {
    throw new Error(
      describeDualChannelResult(dual, { primary: "sms", backup: "email" })
    );
  }

  return {
    message: describeDualChannelResult(dual, { primary: "sms", backup: "email" }),
    smsDelivered: Boolean(dual.primary.delivered || dual.primary.devCode),
    emailBackupSent: Boolean(dual.usedBackup && (dual.backup?.delivered || dual.backup?.devLink)),
    devCode: dual.primary.devCode,
    devLink: dual.backup?.devLink,
  };
}

export async function sendEmailWithPhoneBackup(input: {
  userId: string;
  tenantId: string;
}): Promise<{
  message: string;
  emailDelivered: boolean;
  smsBackupSent: boolean;
  devLink?: string;
  devCode?: string;
  maskedPhone?: string;
}> {
  const user = await withAuthLookupContext(input.userId, async () =>
    getDb().user.findFirst({
      where: { id: input.userId },
      select: {
        email: true,
        fullName: true,
        phone: true,
        phoneVerifiedAt: true,
      },
    })
  );
  if (!user) throw new Error("Account not found");

  const dual = await sendWithChannelBackup({
    primary: async () => {
      const token = await createEmailVerificationToken(input.userId);
      const email = await sendVerificationEmail({
        email: user.email,
        fullName: user.fullName,
        token,
        userId: input.userId,
        tenantId: input.tenantId,
      });
      return {
        delivered: email.delivered,
        devLink: email.devLink,
      };
    },
    backup: async () => {
      if (!user.phone || user.phoneVerifiedAt) {
        return {
          delivered: false,
          error: user.phone
            ? "Phone already verified"
            : "No phone number on this account for SMS backup",
        };
      }
      const sms = await sendPhoneVerificationOtp({
        userId: input.userId,
        phone: user.phone,
      });
      return {
        delivered: sms.delivered,
        error: sms.error,
        devCode: sms.devCode,
      };
    },
  });

  if (
    !dual.primary.delivered &&
    !dual.primary.devLink &&
    !dual.backup?.delivered &&
    !dual.backup?.devCode
  ) {
    throw new Error(
      describeDualChannelResult(dual, { primary: "email", backup: "sms" })
    );
  }

  return {
    message: describeDualChannelResult(dual, { primary: "email", backup: "sms" }),
    emailDelivered: Boolean(dual.primary.delivered || dual.primary.devLink),
    smsBackupSent: Boolean(dual.usedBackup && (dual.backup?.delivered || dual.backup?.devCode)),
    devLink: dual.primary.devLink,
    devCode: dual.backup?.devCode,
    maskedPhone: user.phone ? maskPhoneNumber(user.phone) : undefined,
  };
}
