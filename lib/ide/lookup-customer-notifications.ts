/**
 * Lookup customer-facing billing + usage notification emails.
 * Ops lifecycle alerts stay in lookup-ops-alerts.ts.
 */

import { withTenantContext } from "@/lib/db/tenant-context";
import { getDb } from "@/lib/db/transaction-context";
import { defaultReplyToAddress, notificationsFromAddress } from "@/lib/email/addresses";
import { sendEmail } from "@/lib/email/client";
import { appUrl } from "@/lib/email/transactional";
import { escapeHtml } from "@/lib/email/escape-html";
import { emailLayout, primaryButton } from "@/lib/email/templates/layout";
import { LOOKUP_ACCOUNT_SETTINGS_PATH, LOOKUP_ACCOUNT_USAGE_PATH, LOOKUP_PRODUCT_NAME } from "@/lib/lookup-product";
import { IDE_PLAN_LABEL, type IdePlan, type UsageKind } from "@/lib/ide/plans";
import { getLookupNotificationPreferences } from "./account-profile";
import { isLookupEmailEnabledForEvent } from "./lookup-notification-preferences";
import {
  usageLimitForPlan,
  usedCountForKind,
} from "./usage-math";
import { isUnlimited } from "./plans";

export function lookupPlanChangedCustomerTemplate(input: {
  recipientName: string;
  previousPlan: IdePlan;
  nextPlan: IdePlan;
  usageUrl: string;
}): { subject: string; html: string; text: string } {
  const fromLabel = IDE_PLAN_LABEL[input.previousPlan];
  const toLabel = IDE_PLAN_LABEL[input.nextPlan];
  const subject = `${LOOKUP_PRODUCT_NAME} plan updated — ${toLabel}`;
  const text = [
    `Hi ${input.recipientName},`,
    "",
    `Your ${LOOKUP_PRODUCT_NAME} plan changed from ${fromLabel} to ${toLabel}.`,
    "",
    `Review Plan & usage: ${input.usageUrl}`,
  ].join("\n");
  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;">Hi ${escapeHtml(input.recipientName)},</p>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.5;">
        Your ${escapeHtml(LOOKUP_PRODUCT_NAME)} plan changed from
        <strong>${escapeHtml(fromLabel)}</strong> to <strong>${escapeHtml(toLabel)}</strong>.
      </p>
      ${primaryButton(input.usageUrl, "Open Plan & usage")}
      <p style="margin:24px 0 0;font-size:12px;color:#6b7280;">
        Manage billing emails in ${escapeHtml(LOOKUP_PRODUCT_NAME)} → Account → Settings → Notifications.
      </p>
    `,
  });
  return { subject, html, text };
}

export function lookupUsageWarningTemplate(input: {
  recipientName: string;
  kindLabel: string;
  used: number;
  limit: number;
  pct: number;
  usageUrl: string;
}): { subject: string; html: string; text: string } {
  const subject =
    input.pct >= 100
      ? `${LOOKUP_PRODUCT_NAME} ${input.kindLabel} limit reached`
      : `${LOOKUP_PRODUCT_NAME} ${input.kindLabel} usage warning (${input.pct}%)`;
  const text = [
    `Hi ${input.recipientName},`,
    "",
    input.pct >= 100
      ? `You have reached your daily ${input.kindLabel} limit (${input.used} / ${input.limit}).`
      : `You have used ${input.used} of ${input.limit} daily ${input.kindLabel} (${input.pct}%).`,
    "",
    `Open Plan & usage: ${input.usageUrl}`,
  ].join("\n");
  const html = emailLayout({
    title: subject,
    bodyHtml: `
      <p style="margin:0 0 12px;font-size:15px;">Hi ${escapeHtml(input.recipientName)},</p>
      <p style="margin:0 0 12px;font-size:15px;line-height:1.5;">
        ${
          input.pct >= 100
            ? `You have reached your daily <strong>${escapeHtml(input.kindLabel)}</strong> limit
               (<strong>${input.used}</strong> / ${input.limit}).`
            : `You have used <strong>${input.used}</strong> of ${input.limit} daily
               <strong>${escapeHtml(input.kindLabel)}</strong> (${input.pct}%).`
        }
      </p>
      ${primaryButton(input.usageUrl, "Open Plan & usage")}
      <p style="margin:24px 0 0;font-size:12px;color:#6b7280;">
        Manage usage emails in ${escapeHtml(LOOKUP_PRODUCT_NAME)} → Account → Settings → Notifications.
      </p>
    `,
  });
  return { subject, html, text };
}

async function lookupUserContact(tenantId: string, userId?: string) {
  return withTenantContext(tenantId, async () => {
    if (userId) {
      const row = await getDb().user.findFirst({
        where: { id: userId, tenantId },
        select: { id: true, email: true, fullName: true },
      });
      if (row?.email) return row;
    }
    const admin = await getDb().user.findFirst({
      where: { tenantId, role: "admin" },
      select: { id: true, email: true, fullName: true },
      orderBy: { createdAt: "asc" },
    });
    if (admin?.email) return admin;
    return getDb().user.findFirst({
      where: { tenantId },
      select: { id: true, email: true, fullName: true },
      orderBy: { createdAt: "asc" },
    });
  });
}

export async function notifyLookupPlanChangedCustomer(input: {
  tenantId: string;
  userId?: string;
  previousPlan: IdePlan;
  nextPlan: IdePlan;
}): Promise<"sent" | "skipped"> {
  if (input.previousPlan === input.nextPlan) return "skipped";
  const contact = await lookupUserContact(input.tenantId, input.userId);
  if (!contact?.email) return "skipped";
  const prefs = await getLookupNotificationPreferences(contact.id);
  if (!isLookupEmailEnabledForEvent(prefs, "billing_alerts")) return "skipped";

  const { subject, html, text } = lookupPlanChangedCustomerTemplate({
    recipientName: contact.fullName?.trim() || contact.email.split("@")[0] || "there",
    previousPlan: input.previousPlan,
    nextPlan: input.nextPlan,
    usageUrl: appUrl(LOOKUP_ACCOUNT_USAGE_PATH),
  });

  const results = await sendEmail({
    purpose: "notification",
    from: notificationsFromAddress(),
    to: contact.email,
    subject,
    html,
    text,
    replyTo: defaultReplyToAddress(),
    tenantId: input.tenantId,
    userId: contact.id,
    eventType: "billing_alerts",
    metadata: {
      kind: "lookup_plan_changed",
      previousPlan: input.previousPlan,
      nextPlan: input.nextPlan,
      settingsPath: LOOKUP_ACCOUNT_SETTINGS_PATH,
    },
  });
  return results.some((r) => r.status === "sent" || r.status === "dev_logged") ? "sent" : "skipped";
}

const USAGE_WARN_THRESHOLDS = [80, 100] as const;

function kindLabel(kind: UsageKind): string {
  if (kind === "lookup" || kind === "bulk_row" || kind === "agent_message") return "Usage";
  if (kind === "manual_refresh") return "Refresh";
  if (kind === "report" || kind === "brief") return "Report";
  return kind.replace(/_/g, " ");
}

async function usageWarningAlreadySent(input: {
  tenantId: string;
  userId: string;
  kind: string;
  threshold: number;
  dayKey: string;
}): Promise<boolean> {
  return withTenantContext(input.tenantId, async () => {
    const rows = await getDb().emailDelivery.findMany({
      where: {
        tenantId: input.tenantId,
        userId: input.userId,
        eventType: "usage_warnings",
        status: { in: ["sent", "dev_logged"] },
      },
      orderBy: { createdAt: "desc" },
      take: 40,
      select: { metadata: true },
    });
    return rows.some((row) => {
      const metadata = row.metadata as {
        kind?: string;
        threshold?: number;
        dayKey?: string;
      } | null;
      return (
        metadata?.kind === input.kind &&
        metadata?.threshold === input.threshold &&
        metadata?.dayKey === input.dayKey
      );
    });
  });
}

/**
 * Email when usage crosses 80% or 100% of the day's allowance (opt-in).
 * Call after recording a usage event.
 */
export async function maybeNotifyLookupUsageWarning(input: {
  tenantId: string;
  userId: string;
  plan: IdePlan;
  kind: UsageKind;
  usedByKind: Partial<Record<UsageKind, number>>;
}): Promise<"sent" | "skipped"> {
  const prefs = await getLookupNotificationPreferences(input.userId);
  if (!isLookupEmailEnabledForEvent(prefs, "usage_warnings")) return "skipped";

  const meterKind: UsageKind =
    input.kind === "bulk_row" || input.kind === "agent_message" ? "lookup" : input.kind;
  const limit = usageLimitForPlan(input.plan, meterKind);
  if (isUnlimited(limit) || limit <= 0) return "skipped";

  const used = usedCountForKind(meterKind, input.usedByKind);
  const pct = Math.floor((used / limit) * 100);
  const threshold = USAGE_WARN_THRESHOLDS.filter((t) => pct >= t).pop();
  if (threshold == null) return "skipped";

  const dayKey = new Date().toISOString().slice(0, 10);
  if (
    await usageWarningAlreadySent({
      tenantId: input.tenantId,
      userId: input.userId,
      kind: meterKind,
      threshold,
      dayKey,
    })
  ) {
    return "skipped";
  }

  const user = await withTenantContext(input.tenantId, () =>
    getDb().user.findFirst({
      where: { id: input.userId, tenantId: input.tenantId },
      select: { email: true, fullName: true },
    })
  );
  if (!user?.email) return "skipped";

  const { subject, html, text } = lookupUsageWarningTemplate({
    recipientName: user.fullName?.trim() || user.email.split("@")[0] || "there",
    kindLabel: kindLabel(meterKind),
    used,
    limit,
    pct: Math.min(pct, 100),
    usageUrl: appUrl(LOOKUP_ACCOUNT_USAGE_PATH),
  });

  const results = await sendEmail({
    purpose: "notification",
    from: notificationsFromAddress(),
    to: user.email,
    subject,
    html,
    text,
    replyTo: defaultReplyToAddress(),
    tenantId: input.tenantId,
    userId: input.userId,
    eventType: "usage_warnings",
    metadata: {
      kind: meterKind,
      threshold,
      dayKey,
      used,
      limit,
      settingsPath: LOOKUP_ACCOUNT_SETTINGS_PATH,
    },
  });
  return results.some((r) => r.status === "sent" || r.status === "dev_logged") ? "sent" : "skipped";
}
