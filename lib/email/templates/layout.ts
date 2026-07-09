import { escapeHtml } from "../escape-html";

export function emailLayout(input: {
  title: string;
  bodyHtml: string;
  footerHtml?: string;
}): string {
  const footer =
    input.footerHtml ??
    `<p style="margin:24px 0 0;font-size:12px;color:#6b7280;">You received this message from ${escapeHtml(process.env.NEXT_PUBLIC_BRAND_NAME?.trim() || "Intellescope")}.</p>`;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>${escapeHtml(input.title)}</title></head>
<body style="margin:0;padding:24px;font-family:system-ui,-apple-system,sans-serif;background:#f4f5f7;color:#111827;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;padding:28px;border:1px solid #e5e7eb;">
    ${input.bodyHtml}
    ${footer}
  </div>
</body>
</html>`;
}

export function primaryButton(href: string, label: string): string {
  return `<p style="margin:20px 0;">
  <a href="${escapeHtml(href)}" style="display:inline-block;padding:10px 18px;background:#0f1523;color:#ffffff;text-decoration:none;border-radius:6px;font-size:14px;font-weight:500;">${escapeHtml(label)}</a>
</p>`;
}
