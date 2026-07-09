import { escapeHtml } from "../escape-html";
import { emailLayout } from "./layout";

export function opsAlertTemplate(input: {
  title: string;
  body: string;
  details?: Record<string, unknown>;
}): { subject: string; html: string } {
  const subject = `[Ops] ${input.title}`;
  const detailBlock = input.details
    ? `<pre style="margin:12px 0 0;padding:12px;background:#f3f4f6;border-radius:6px;font-size:12px;overflow:auto;">${escapeHtml(JSON.stringify(input.details, null, 2))}</pre>`
    : "";
  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <h1 style="margin:0 0 12px;font-size:18px;">${escapeHtml(input.title)}</h1>
      <p style="margin:0;font-size:14px;line-height:1.6;white-space:pre-wrap;">${escapeHtml(input.body)}</p>
      ${detailBlock}
    `,
    footerHtml: `<p style="margin:24px 0 0;font-size:12px;color:#6b7280;">Internal ops alert — do not forward to customers.</p>`,
  });
  return { subject, html };
}
