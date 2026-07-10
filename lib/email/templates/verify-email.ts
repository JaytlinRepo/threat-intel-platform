import { BRAND_NAME } from "@/lib/brand-constants";
import { escapeHtml } from "../escape-html";
import { emailLayout, primaryButton } from "./layout";

export function verifyEmailTemplate(input: {
  fullName: string;
  verifyUrl: string;
  /** @deprecated Prefer expiresMinutes */
  expiresHours?: number;
  expiresMinutes?: number;
}): { subject: string; html: string } {
  const subject = `Verify your ${BRAND_NAME} account`;
  const expiryLabel =
    input.expiresMinutes != null
      ? `${input.expiresMinutes} minute${input.expiresMinutes === 1 ? "" : "s"}`
      : `${input.expiresHours ?? 48} hours`;
  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;">Hi ${escapeHtml(input.fullName)},</p>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.5;">Verify your email to start researching indicators.</p>
      ${primaryButton(input.verifyUrl, "Verify email")}
      <p style="margin:0;font-size:13px;color:#6b7280;">This link expires in ${expiryLabel}.</p>
    `,
  });
  return { subject, html };
}
