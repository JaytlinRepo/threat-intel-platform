import { LOOKUP_PRODUCT_NAME } from "@/lib/lookup-product";
import { BRAND_NAME } from "@/lib/brand-constants";
import { IDE_PLAN_LABEL, type IdePlan } from "@/lib/ide/plans";
import { brandSupportEmail } from "../addresses";
import { escapeHtml } from "../escape-html";
import { emailLayout, primaryButton } from "./layout";

export function lookupWelcomeTemplate(input: {
  fullName: string;
  lookupUrl: string;
  plan: IdePlan;
  checkoutStarted?: boolean;
}): { subject: string; html: string } {
  const planLabel = IDE_PLAN_LABEL[input.plan];
  const subject = `Welcome to ${LOOKUP_PRODUCT_NAME}`;

  const planNote =
    input.plan === "free"
      ? `<p style="margin:0 0 12px;font-size:15px;line-height:1.5;">
          You're on the <strong>Free</strong> plan. Paste an IP, domain, URL, hash, or email in Lookup to pull multi-vendor enrichment and a sourced brief.
        </p>`
      : input.checkoutStarted
        ? `<p style="margin:0 0 12px;font-size:15px;line-height:1.5;">
            You selected <strong>${escapeHtml(planLabel)}</strong>. Finish checkout if you haven't already — then open Lookup to start researching.
          </p>`
        : `<p style="margin:0 0 12px;font-size:15px;line-height:1.5;">
            Your account is on the <strong>${escapeHtml(planLabel)}</strong> plan. Open Lookup to research indicators with higher daily limits.
          </p>`;

  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;">Hi ${escapeHtml(input.fullName)},</p>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.5;">
        Your ${escapeHtml(LOOKUP_PRODUCT_NAME)} account is ready. Research any indicator, review what each vendor reports, and ask the agent for help when you need it.
      </p>
      ${planNote}
      ${primaryButton(input.lookupUrl, `Open ${LOOKUP_PRODUCT_NAME}`)}
      <p style="margin:16px 0 0;font-size:14px;line-height:1.5;color:#4b5563;">
        Tips to start: look up one indicator from your queue, open Source resources on the result, then try a short question in the agent rail.
      </p>
      <p style="margin:24px 0 0;font-size:12px;color:#6b7280;">
        Questions? ${escapeHtml(brandSupportEmail())}
      </p>
    `,
    footerHtml: `<p style="margin:0;font-size:12px;color:#6b7280;">${escapeHtml(BRAND_NAME)} ${escapeHtml(LOOKUP_PRODUCT_NAME)}</p>`,
  });

  return { subject, html };
}
