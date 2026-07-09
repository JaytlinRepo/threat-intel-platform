import { BRAND_NAME } from "@/lib/brand-constants";
import { brandSupportEmail } from "../addresses";
import { escapeHtml } from "../escape-html";
import { emailLayout, primaryButton } from "./layout";

export function caseAssignedTemplate(input: {
  recipientName: string;
  caseTitle: string;
  caseUrl: string;
}): { subject: string; html: string } {
  const subject = `Case assigned — ${input.caseTitle}`;
  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;">Hi ${escapeHtml(input.recipientName)},</p>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.5;">You were assigned or added as a collaborator on <strong>${escapeHtml(input.caseTitle)}</strong>.</p>
      ${primaryButton(input.caseUrl, "Open case")}
    `,
    footerHtml: `<p style="margin:24px 0 0;font-size:12px;color:#6b7280;">Manage notification settings in ${escapeHtml(BRAND_NAME)} → My account → Notifications. Questions? ${escapeHtml(brandSupportEmail())}</p>`,
  });
  return { subject, html };
}

export function peerReviewTemplate(input: {
  recipientName: string;
  indicatorValue: string;
  indicatorUrl: string;
}): { subject: string; html: string } {
  const subject = `Peer review requested — ${input.indicatorValue}`;
  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;">Hi ${escapeHtml(input.recipientName)},</p>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.5;">An indicator you submitted needs promotion review: <code style="font-size:13px;">${escapeHtml(input.indicatorValue)}</code></p>
      ${primaryButton(input.indicatorUrl, "Review indicator")}
    `,
  });
  return { subject, html };
}

export function irMatchTemplate(input: {
  recipientName: string;
  irTitle: string;
  indicatorValue: string;
  indicatorUrl: string;
}): { subject: string; html: string } {
  const subject = `IR match — ${input.irTitle}`;
  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;">Hi ${escapeHtml(input.recipientName)},</p>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.5;">A new or updated indicator matches intelligence requirement <strong>${escapeHtml(input.irTitle)}</strong>: <code style="font-size:13px;">${escapeHtml(input.indicatorValue)}</code></p>
      ${primaryButton(input.indicatorUrl, "Open indicator")}
    `,
  });
  return { subject, html };
}

export function integrationHealthTemplate(input: {
  recipientName: string;
  integrationName: string;
  summary: string;
  integrationsUrl: string;
}): { subject: string; html: string } {
  const subject = `Integration alert — ${input.integrationName}`;
  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;">Hi ${escapeHtml(input.recipientName)},</p>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.5;"><strong>${escapeHtml(input.integrationName)}</strong> needs attention:</p>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.5;color:#374151;">${escapeHtml(input.summary)}</p>
      ${primaryButton(input.integrationsUrl, "View connectors")}
    `,
  });
  return { subject, html };
}

export function weeklyDigestTemplate(input: {
  recipientName: string;
  summaryHtml: string;
  dashboardsUrl: string;
}): { subject: string; html: string } {
  const subject = `Your weekly threat intelligence digest`;
  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;">Hi ${escapeHtml(input.recipientName)},</p>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.5;">Here is your weekly summary:</p>
      <div style="font-size:14px;line-height:1.6;color:#374151;">${input.summaryHtml}</div>
      ${primaryButton(input.dashboardsUrl, "Open dashboards")}
      <p style="margin:16px 0 0;font-size:12px;color:#6b7280;">You can turn off the weekly digest in notification settings.</p>
    `,
  });
  return { subject, html };
}
