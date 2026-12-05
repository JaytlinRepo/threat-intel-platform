import { BRAND_APP_URL } from "@/lib/brand-constants";
import { defaultReplyToAddress, transactionalFromAddress } from "./addresses";
import { sendEmail } from "./client";
import { verifyEmailTemplate } from "./templates/verify-email";
import { passwordResetTemplate } from "./templates/password-reset";
import { signInCodeTemplate } from "./templates/sign-in-code";
import type { SendEmailResult } from "./types";

export async function sendVerificationEmailMessage(input: {
  email: string;
  fullName: string;
  verifyUrl: string;
  expiresHours?: number;
  expiresMinutes?: number;
  userId?: string;
  tenantId?: string;
}): Promise<{ delivered: boolean; results: SendEmailResult[]; devLogged?: boolean }> {
  const { subject, html } = verifyEmailTemplate({
    fullName: input.fullName,
    verifyUrl: input.verifyUrl,
    expiresHours: input.expiresHours,
    expiresMinutes: input.expiresMinutes,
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

export async function sendPasswordResetEmailMessage(input: {
  email: string;
  fullName: string;
  resetUrl: string;
  expiresMinutes?: number;
  userId?: string;
  tenantId?: string;
}): Promise<{ delivered: boolean; results: SendEmailResult[]; devLogged?: boolean }> {
  const { subject, html } = passwordResetTemplate({
    fullName: input.fullName,
    resetUrl: input.resetUrl,
    expiresMinutes: input.expiresMinutes ?? 10,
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
    eventType: "password_reset",
  });

  const delivered = results.some((r) => r.status === "sent");
  const devLogged = results.some((r) => r.status === "dev_logged");
  return { delivered, results, devLogged };
}

export async function sendMfaEmailMessage(input: {
  email: string;
  fullName: string;
  code: string;
  expiresMinutes?: number;
  userId?: string;
  tenantId?: string;
}): Promise<{ delivered: boolean; results: SendEmailResult[]; devLogged?: boolean }> {
  const expiresMinutes = input.expiresMinutes ?? 10;
  const { subject, html } = signInCodeTemplate({
    fullName: input.fullName,
    code: input.code,
    expiresMinutes,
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
    eventType: "mfa_sign_in",
  });

  const delivered = results.some((r) => r.status === "sent");
  const devLogged = results.some((r) => r.status === "dev_logged");
  return { delivered, results, devLogged };
}

export function appUrl(path: string): string {
  return `${BRAND_APP_URL.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}
