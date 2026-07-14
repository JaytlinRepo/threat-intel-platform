import { LOOKUP_PRODUCT_NAME } from "@/lib/lookup-product";
import { BRAND_NAME } from "@/lib/brand-constants";
import { brandSupportEmail } from "../addresses";
import { escapeHtml } from "../escape-html";
import { emailLayout, primaryButton } from "./layout";

/** Turn ops plain text into safe HTML paragraphs (escaped). */
export function formatProductUpdateBodyHtml(plain: string): string {
  const trimmed = plain.trim();
  if (!trimmed) return "";
  return trimmed
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      if (lines.length === 0) return "";
      const isList = lines.every((line) => /^[-*•]\s+/.test(line));
      if (isList) {
        const items = lines
          .map((line) => line.replace(/^[-*•]\s+/, ""))
          .map((item) => `<li style="margin:0 0 6px;">${escapeHtml(item)}</li>`)
          .join("");
        return `<ul style="margin:0 0 12px;padding-left:20px;font-size:15px;line-height:1.5;color:#374151;">${items}</ul>`;
      }
      return `<p style="margin:0 0 12px;font-size:15px;line-height:1.5;">${escapeHtml(block).replace(/\n/g, "<br/>")}</p>`;
    })
    .filter(Boolean)
    .join("");
}

export function lookupProductUpdateTemplate(input: {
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
        Manage this under ${escapeHtml(LOOKUP_PRODUCT_NAME)} → Account → Settings → Notifications
        (<a href="${escapeHtml(input.settingsUrl)}" style="color:#6b7280;text-decoration:underline;">open settings</a>).
        Questions? ${escapeHtml(brandSupportEmail())}
      </p>
    `,
    footerHtml: `<p style="margin:0;font-size:12px;color:#6b7280;">${escapeHtml(BRAND_NAME)} ${escapeHtml(LOOKUP_PRODUCT_NAME)}</p>`,
  });
  return { subject, html };
}
