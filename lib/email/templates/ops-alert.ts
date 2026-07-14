import { escapeHtml } from "../escape-html";
import { emailLayout } from "./layout";

function formatDetailValue(value: unknown): string {
  if (value == null) return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return escapeHtml(String(value));
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "—";
    if (value.every((item) => typeof item === "string" || typeof item === "number")) {
      return escapeHtml(value.map(String).join(", "));
    }
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).filter(
      ([, v]) => v != null && v !== ""
    );
    if (entries.length === 0) return "—";
    return entries
      .map(([key, v]) => `${escapeHtml(key)}: ${formatDetailValue(v)}`)
      .join("; ");
  }
  return escapeHtml(String(value));
}

/** Human-readable key/value rows — never a raw JSON dump. */
export function formatOpsAlertDetailsHtml(details: Record<string, unknown>): string {
  const rows = Object.entries(details)
    .filter(([, value]) => value != null && value !== "")
    .map(([key, value]) => {
      const label = key
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/_/g, " ")
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
      return `<tr>
        <td style="padding:8px 0;font-size:13px;color:#6b7280;width:140px;vertical-align:top;">${escapeHtml(label)}</td>
        <td style="padding:8px 0;font-size:14px;color:#111827;font-weight:500;">${formatDetailValue(value)}</td>
      </tr>`;
    })
    .join("");
  if (!rows) return "";
  return `<table style="width:100%;border-collapse:collapse;margin-top:12px;">${rows}</table>`;
}

export function opsAlertTemplate(input: {
  title: string;
  body: string;
  details?: Record<string, unknown>;
}): { subject: string; html: string } {
  const subject = `[Ops] ${input.title}`;
  const detailBlock = input.details ? formatOpsAlertDetailsHtml(input.details) : "";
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
