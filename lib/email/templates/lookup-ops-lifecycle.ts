/**
 * Operator-facing Lookup lifecycle emails — signup unlocked and plan upgrades.
 * Celebratory copy; no raw JSON dumps.
 */

import { LOOKUP_PRODUCT_NAME } from "@/lib/lookup-product";
import { BRAND_NAME } from "@/lib/brand-constants";
import { IDE_PLAN_LABEL, IDE_PLAN_LIMITS, type IdePlan } from "@/lib/ide/plans";
import { escapeHtml } from "../escape-html";
import { emailLayout } from "./layout";

function planBadge(plan: IdePlan): string {
  const label = IDE_PLAN_LABEL[plan];
  const accent =
    plan === "max" ? "#7c3aed" : plan === "pro" ? "#2563eb" : "#059669";
  return `<span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${accent};color:#ffffff;font-size:12px;font-weight:600;letter-spacing:0.02em;">${escapeHtml(label)}</span>`;
}

function planQuotaLine(plan: IdePlan): string {
  const limits = IDE_PLAN_LIMITS[plan];
  const monthly = Number.isFinite(limits.lookupsMonthly)
    ? String(limits.lookupsMonthly)
    : "Unlimited";
  if (Number.isFinite(limits.lookupsDailyMax)) {
    return `${monthly} lookups / mo · ${limits.lookupsDailyMax}/day max`;
  }
  return `${monthly} lookups / mo`;
}

function detailRow(label: string, value: string): string {
  return `<tr>
    <td style="padding:8px 0;font-size:13px;color:#6b7280;width:120px;vertical-align:top;">${escapeHtml(label)}</td>
    <td style="padding:8px 0;font-size:14px;color:#111827;font-weight:500;">${value}</td>
  </tr>`;
}

export function lookupSignupUnlockedOpsTemplate(input: {
  fullName: string;
  email: string;
  plan: IdePlan;
  verifyChannel: "email" | "phone";
  checkoutStarted?: boolean;
}): { subject: string; html: string } {
  const planLabel = IDE_PLAN_LABEL[input.plan];
  const channelLabel = input.verifyChannel === "phone" ? "phone" : "email";
  const subject = `New Lookup user live — ${input.email} · ${planLabel}`;

  const checkoutNote = input.checkoutStarted
    ? `<p style="margin:12px 0 0;font-size:14px;line-height:1.5;color:#4b5563;">
         They selected <strong>${escapeHtml(planLabel)}</strong> and started checkout — watch for a paid-plan alert when Stripe confirms.
       </p>`
    : "";

  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 4px;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#059669;">
        Lookup · new user
      </p>
      <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#111827;">
        They’re in 🎉
      </h1>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#374151;">
        <strong>${escapeHtml(input.fullName)}</strong> verified on our side and can access
        ${escapeHtml(LOOKUP_PRODUCT_NAME)}.
      </p>
      <div style="margin:0 0 16px;padding:16px;border-radius:8px;background:#f0fdf4;border:1px solid #bbf7d0;">
        <p style="margin:0 0 8px;font-size:13px;color:#166534;">Current tier</p>
        <p style="margin:0 0 4px;">${planBadge(input.plan)}</p>
        <p style="margin:8px 0 0;font-size:14px;color:#14532d;">${escapeHtml(planQuotaLine(input.plan))}</p>
      </div>
      <table style="width:100%;border-collapse:collapse;">
        ${detailRow("Name", escapeHtml(input.fullName))}
        ${detailRow("Email", escapeHtml(input.email))}
        ${detailRow("Verified via", escapeHtml(channelLabel))}
        ${detailRow("Plan", escapeHtml(planLabel))}
      </table>
      ${checkoutNote}
    `,
    footerHtml: `<p style="margin:24px 0 0;font-size:12px;color:#6b7280;">Internal ${escapeHtml(BRAND_NAME)} ops alert — do not forward to customers.</p>`,
  });

  return { subject, html };
}

export function lookupPlanUpgradeOpsTemplate(input: {
  email?: string | null;
  tenantId: string;
  previousPlan: IdePlan;
  nextPlan: IdePlan;
  billingStatus: string | null;
  source: string;
}): { subject: string; html: string } {
  const fromLabel = IDE_PLAN_LABEL[input.previousPlan];
  const toLabel = IDE_PLAN_LABEL[input.nextPlan];
  const who = input.email?.trim() || input.tenantId;
  const subject = `Lookup upgrade — ${who} · ${fromLabel} → ${toLabel}`;

  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 4px;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#2563eb;">
        Lookup · upgrade
      </p>
      <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#111827;">
        Plan upgraded 🚀
      </h1>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#374151;">
        A Lookup account moved onto a higher tier.
      </p>
      <div style="margin:0 0 16px;padding:16px;border-radius:8px;background:#eff6ff;border:1px solid #bfdbfe;">
        <p style="margin:0 0 10px;font-size:14px;color:#1e40af;">
          <span style="opacity:0.75;">${escapeHtml(fromLabel)}</span>
          <span style="margin:0 8px;">→</span>
          ${planBadge(input.nextPlan)}
        </p>
        <p style="margin:0;font-size:14px;color:#1e3a8a;">${escapeHtml(planQuotaLine(input.nextPlan))}</p>
      </div>
      <table style="width:100%;border-collapse:collapse;">
        ${detailRow("Account", escapeHtml(who))}
        ${detailRow("From", escapeHtml(fromLabel))}
        ${detailRow("To", escapeHtml(toLabel))}
        ${detailRow("Billing", escapeHtml(input.billingStatus ?? "—"))}
        ${detailRow("Source", escapeHtml(input.source.replace(/_/g, " ")))}
        ${detailRow("Tenant", escapeHtml(input.tenantId))}
      </table>
    `,
    footerHtml: `<p style="margin:24px 0 0;font-size:12px;color:#6b7280;">Internal ${escapeHtml(BRAND_NAME)} ops alert — do not forward to customers.</p>`,
  });

  return { subject, html };
}
