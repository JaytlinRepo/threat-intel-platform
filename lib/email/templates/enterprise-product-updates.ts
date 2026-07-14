import { BRAND_NAME } from "@/lib/brand-constants";
import { brandSupportEmail } from "../addresses";
import { escapeHtml } from "../escape-html";
import { emailLayout, primaryButton } from "./layout";
import { formatProductUpdateBodyHtml } from "./lookup-product-updates";

export { formatProductUpdateBodyHtml };

export function enterpriseProductUpdateTemplate(input: {
  recipientName: string;
  subject: string;
  headline: string;
  bodyHtml: string;
  ctaUrl: string;
  ctaLabel: string;
  settingsUrl: string;
}): { subject: string; html: string } {
  const subject = input.subject.trim();
  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;">Hi ${escapeHtml(input.recipientName)},</p>
      <p style="margin:0 0 12px;font-size:17px;font-weight:600;line-height:1.35;color:#111827;">
        ${escapeHtml(input.headline)}
      </p>
      ${input.bodyHtml}
      ${primaryButton(input.ctaUrl, input.ctaLabel)}
      <p style="margin:24px 0 0;font-size:12px;color:#6b7280;">
        You opted in to product update emails.
        Manage this under My account → Notifications
        (<a href="${escapeHtml(input.settingsUrl)}" style="color:#6b7280;text-decoration:underline;">open settings</a>).
        Questions? ${escapeHtml(brandSupportEmail())}
      </p>
    `,
    footerHtml: `<p style="margin:0;font-size:12px;color:#6b7280;">${escapeHtml(BRAND_NAME)}</p>`,
  });
  return { subject, html };
}
