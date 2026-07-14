import { randomInt } from "node:crypto";
import { getDb } from "@/lib/db/transaction-context";
import { withAuthLookupContext } from "@/lib/db/tenant-context";
import { hashVerificationToken } from "@/lib/ide/usage";
import { sendVerificationSms } from "@/lib/sms/send-verification-sms";

const OTP_TTL_MINUTES = 10;
const MAX_VERIFY_ATTEMPTS = 5;

function generatePhoneOtp(): string {
  return String(randomInt(100_000, 999_999));
}

export async function createPhoneVerificationOtp(userId: string): Promise<string> {
  const code = generatePhoneOtp();
  const tokenHash = hashVerificationToken(code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  await withAuthLookupContext(userId, async () => {
    await getDb().phoneVerificationToken.deleteMany({ where: { userId } });
    await getDb().phoneVerificationToken.create({
      data: { userId, tokenHash, expiresAt, attempts: 0 },
    });
  });

  return code;
}

export async function verifyPhoneOtp(
  userId: string,
  code: string
): Promise<{ userId: string; phone: string } | null> {
  const trimmed = code.trim().replace(/\D/g, "");
  if (trimmed.length !== 6) return null;

  const tokenHash = hashVerificationToken(trimmed);
  const row = await withAuthLookupContext(userId, async () =>
    getDb().phoneVerificationToken.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: { user: { select: { id: true, phone: true, phoneVerifiedAt: true } } },
    })
  );

  if (!row || row.expiresAt < new Date() || !row.user.phone) {
    return null;
  }

  if (row.attempts >= MAX_VERIFY_ATTEMPTS) {
    throw new Error("Too many incorrect codes. Request a new verification code.");
  }

  if (row.tokenHash !== tokenHash) {
    await withAuthLookupContext(userId, async () => {
      await getDb().phoneVerificationToken.update({
        where: { id: row.id },
        data: { attempts: { increment: 1 } },
      });
    });
    return null;
  }

  await withAuthLookupContext(userId, async () => {
    await getDb().user.update({
      where: { id: userId },
      data: { phoneVerifiedAt: new Date() },
    });
    await getDb().phoneVerificationToken.deleteMany({ where: { userId } });
  });

  return { userId: row.user.id, phone: row.user.phone };
}

export async function sendPhoneVerificationOtp(input: {
  userId: string;
  phone: string;
}): Promise<{ delivered: boolean; devCode?: string; error?: string }> {
  const code = await createPhoneVerificationOtp(input.userId);
  const delivery = await sendVerificationSms({ phone: input.phone, code });
  return {
    delivered: delivery.delivered,
    devCode: delivery.devCode,
    error: delivery.error,
  };
}
