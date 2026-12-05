import { BRAND_NAME } from "@/lib/brand-constants";
import { escapeHtml } from "../escape-html";
import { emailLayout } from "./layout";

export function signInCodeTemplate(input: {
  fullName: string;
  code: string;
  expiresMinutes: number;
}): { subject: string; html: string } {
  const subject = `Your ${BRAND_NAME} sign-in code`;
  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;">Hi ${escapeHtml(input.fullName)},</p>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.5;">Use this code to finish signing in:</p>
      <p style="margin:0 0 16px;font-size:28px;letter-spacing:0.28em;font-weight:600;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(input.code)}</p>
      <p style="margin:0;font-size:13px;color:#6b7280;">This code expires in ${input.expiresMinutes} minutes. If you did not try to sign in, you can ignore this email.</p>
    `,
  });
  return { subject, html };
}
