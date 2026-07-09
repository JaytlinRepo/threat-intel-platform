import { BRAND_APP_URL } from "@/lib/brand-constants";
import { defaultReplyToAddress, transactionalFromAddress } from "./addresses";
import { sendEmail } from "./client";
import { verifyEmailTemplate } from "./templates/verify-email";
import type { SendEmailResult } from "./types";

export async function sendVerificationEmailMessage(input: {
  email: string;
  fullName: string;
  verifyUrl: string;
  expiresHours: number;
  userId?: string;
  tenantId?: string;
}): Promise<{ delivered: boolean; results: SendEmailResult[]; devLogged?: boolean }> {
  const { subject, html } = verifyEmailTemplate({
    fullName: input.fullName,
    verifyUrl: input.verifyUrl,
    expiresHours: input.expiresHours,
  });

  const results = await sendEmail({
    purpose: "transactional",
    from: transactionalFromAddress(),
    to: input.email,
    subject,
    html,
    replyTo: defaultReplyToAddress(),
    userId: input.userId,
    tenantId: input.tenantId,
    eventType: "email_verify",
  });

  const delivered = results.some((r) => r.status === "sent");
  const devLogged = results.some((r) => r.status === "dev_logged");
  return { delivered, results, devLogged };
}

export function appUrl(path: string): string {
  return `${BRAND_APP_URL.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}
