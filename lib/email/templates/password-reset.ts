import { BRAND_NAME } from "@/lib/brand-constants";
import { escapeHtml } from "../escape-html";
import { emailLayout, primaryButton } from "./layout";

export function passwordResetTemplate(input: {
  fullName: string;
  resetUrl: string;
  expiresMinutes: number;
}): { subject: string; html: string } {
  const subject = `Reset your ${BRAND_NAME} password`;
  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;">Hi ${escapeHtml(input.fullName)},</p>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.5;">We received a request to reset your password. Open the app to choose a new one — you will enter it twice to confirm.</p>
      ${primaryButton(input.resetUrl, "Set new password")}
      <p style="margin:0;font-size:13px;color:#6b7280;">This link expires in ${input.expiresMinutes} minutes. If you did not request a reset, you can ignore this email.</p>
    `,
  });
  return { subject, html };
}
