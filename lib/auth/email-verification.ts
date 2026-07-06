import { getDb } from "@/lib/db/transaction-context";
import { prisma } from "@/lib/db/client";
import {
  generateVerificationToken,
  hashVerificationToken,
} from "@/lib/ide/usage";
import { withAuthLookupContext, withTenantContext } from "@/lib/db/tenant-context";
import { BRAND_APP_URL } from "@/lib/brand";
import { LOOKUP_VERIFY_EMAIL_PATH } from "@/lib/lookup-product";

const TOKEN_TTL_HOURS = 48;

export async function createEmailVerificationToken(userId: string): Promise<string> {
  const token = generateVerificationToken();
  const tokenHash = hashVerificationToken(token);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_HOURS * 60 * 60 * 1000);

  await withAuthLookupContext(userId, async () => {
    await getDb().emailVerificationToken.deleteMany({ where: { userId } });
    await getDb().emailVerificationToken.create({
      data: { userId, tokenHash, expiresAt },
    });
  });

  return token;
}

export async function verifyEmailToken(token: string): Promise<{ userId: string; email: string } | null> {
  const tokenHash = hashVerificationToken(token.trim());
  const row = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.auth_email_verify_hash', ${tokenHash}, true)`;
    return tx.emailVerificationToken.findFirst({
      where: { tokenHash },
      include: { user: { select: { id: true, email: true, emailVerifiedAt: true } } },
    });
  });
  if (!row || row.expiresAt < new Date()) return null;

  await withAuthLookupContext(row.userId, async () => {
    await getDb().user.update({
      where: { id: row.userId },
      data: { emailVerifiedAt: new Date() },
    });
    await getDb().emailVerificationToken.deleteMany({ where: { userId: row.userId } });
  });

  return { userId: row.user.id, email: row.user.email };
}

export function verificationLink(token: string): string {
  const base = BRAND_APP_URL.replace(/\/$/, "");
  return `${base}${LOOKUP_VERIFY_EMAIL_PATH}?token=${encodeURIComponent(token)}`;
}

export async function sendVerificationEmail(input: {
  email: string;
  fullName: string;
  token: string;
}): Promise<{ delivered: boolean; devLink?: string }> {
  const link = verificationLink(input.token);
  const apiKey = process.env.RESEND_API_KEY?.trim();

  if (apiKey) {
    const from = process.env.EMAIL_FROM?.trim() || "Intellescope <noreply@intellescope.io>";
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.email],
        subject: `Verify your ${process.env.NEXT_PUBLIC_BRAND_NAME?.trim() || "Intellescope"} account`,
        html: `<p>Hi ${input.fullName},</p><p>Verify your email to start researching indicators:</p><p><a href="${link}">Verify email</a></p><p>This link expires in ${TOKEN_TTL_HOURS} hours.</p>`,
      }),
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Email delivery failed: ${text}`);
    }
    return { delivered: true };
  }

  if (process.env.NODE_ENV === "development" || process.env.EMAIL_VERIFICATION_DEV_MODE === "1") {
    console.info(`[Lookup] Email verification link for ${input.email}: ${link}`);
    return { delivered: false, devLink: link };
  }

  throw new Error("Email delivery is not configured (set RESEND_API_KEY or EMAIL_VERIFICATION_DEV_MODE=1)");
}

export async function markTenantEnterpriseAccount(tenantId: string): Promise<void> {
  await withTenantContext(tenantId, async () => {
    await getDb().tenant.update({
      where: { id: tenantId },
      data: {
        productKind: "enterprise",
        idePlan: null,
        usagePeriodStart: null,
      },
    });
  });
}

export async function markTenantIdeAccount(tenantId: string, plan: "free" | "pro" | "max" = "free"): Promise<void> {
  await withTenantContext(tenantId, async () => {
    await getDb().tenant.update({
      where: { id: tenantId },
      data: {
        productKind: "analyst_ide",
        idePlan: plan,
        usagePeriodStart: new Date(
          Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)
        ),
      },
    });
  });
}
