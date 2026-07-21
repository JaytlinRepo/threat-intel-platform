/**
 * Enterprise product-update emails — mass send to users who opted in via
 * My account → Notifications → Product updates (`product_updates`).
 */

import { prisma } from "@/lib/db/client";
import { isDatabaseConfigured } from "@/lib/db/config";
import { withTenantContext } from "@/lib/db/tenant-context";
import { getDb } from "@/lib/db/transaction-context";
import { defaultReplyToAddress, notificationsFromAddress } from "@/lib/email/addresses";
import { sendEmail } from "@/lib/email/client";
import { tenantEmailNotificationsEnabled } from "@/lib/email/notifications";
import { appUrl } from "@/lib/email/transactional";
import {
  enterpriseProductUpdateTemplate,
  formatProductUpdateBodyHtml,
} from "@/lib/email/templates/enterprise-product-updates";
import type { SendEmailResult } from "@/lib/email/types";
import { mapWithConcurrency } from "@/lib/ide/bulk-lookup";
import { isSafeRelativeCallbackPath } from "@/lib/auth/safe-callback-url";
import { BRAND_NAME } from "@/lib/brand-constants";
import {
  isEmailEnabledForEvent,
  mergeNotificationPreferences,
  type StoredNotificationPreferences,
} from "@/lib/notification-preferences";
import type {
  ProductUpdateContent,
  ProductUpdateRecipient,
  ProductUpdateSendResult,
} from "@/lib/ide/lookup-product-update-notifications";
import { ENTERPRISE_PRODUCT_UPDATE_CONFIRM_PHRASE } from "@/lib/ops/product-update-confirm";

export { ENTERPRISE_PRODUCT_UPDATE_CONFIRM_PHRASE } from "@/lib/ops/product-update-confirm";

const MAX_SUBJECT_CHARS = 120;
const MAX_HEADLINE_CHARS = 160;
const MAX_BODY_CHARS = 8_000;
const MAX_CTA_LABEL_CHARS = 40;
const DEFAULT_CTA_PATH = "/home";
/** How many tenants to scan for recipients concurrently — bounded so one
 *  slow tenant read doesn't serialize the whole recipient scan behind it. */
const TENANT_FANOUT_CONCURRENCY = 4;
const SETTINGS_PATH = "/profile/notifications";

function displayName(fullName: string, email: string): string {
  const trimmed = fullName.trim();
  if (trimmed) return trimmed;
  const local = email.split("@")[0]?.trim();
  return local || "there";
}

export function resolveEnterpriseProductUpdateCtaUrl(raw?: string): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return appUrl(DEFAULT_CTA_PATH);
  if (isSafeRelativeCallbackPath(trimmed)) return appUrl(trimmed);
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:") {
      throw new Error("CTA URL must use https.");
    }
    return url.toString();
  } catch (err) {
    if (err instanceof Error && err.message.includes("https")) throw err;
    throw new Error("CTA must be a site-relative path or https URL.");
  }
}

export function validateEnterpriseProductUpdateContent(input: ProductUpdateContent): {
  subject: string;
  headline: string;
  bodyPlain: string;
  bodyHtml: string;
  ctaUrl: string;
  ctaLabel: string;
  campaignId: string | null;
} {
  const subject = input.subject.trim();
  const headline = input.headline.trim();
  const bodyPlain = input.bodyPlain.trim();
  if (!subject) throw new Error("Subject is required.");
  if (!headline) throw new Error("Headline is required.");
  if (!bodyPlain) throw new Error("Body is required.");
  if (subject.length > MAX_SUBJECT_CHARS) {
    throw new Error(`Subject must be ${MAX_SUBJECT_CHARS} characters or fewer.`);
  }
  if (headline.length > MAX_HEADLINE_CHARS) {
    throw new Error(`Headline must be ${MAX_HEADLINE_CHARS} characters or fewer.`);
  }
  if (bodyPlain.length > MAX_BODY_CHARS) {
    throw new Error(`Body must be ${MAX_BODY_CHARS} characters or fewer.`);
  }
  const ctaLabel = (input.ctaLabel?.trim() || `Open ${BRAND_NAME}`).slice(0, MAX_CTA_LABEL_CHARS);
  const campaignId = input.campaignId?.trim() || null;
  return {
    subject,
    headline,
    bodyPlain,
    bodyHtml: formatProductUpdateBodyHtml(bodyPlain),
    ctaUrl: resolveEnterpriseProductUpdateCtaUrl(input.ctaUrl),
    ctaLabel,
    campaignId,
  };
}

/** Enterprise tenant users who explicitly opted into product_updates email. */
export async function listEnterpriseProductUpdateRecipients(): Promise<ProductUpdateRecipient[]> {
  if (!isDatabaseConfigured()) return [];

  const tenants = await prisma.tenant.findMany({
    where: { productKind: "enterprise" },
    select: { id: true, features: true },
  });

  const perTenant = await mapWithConcurrency(
    tenants,
    TENANT_FANOUT_CONCURRENCY,
    async (tenant): Promise<ProductUpdateRecipient[]> => {
      if (!tenantEmailNotificationsEnabled(tenant.features)) return [];

      const rows = await withTenantContext(tenant.id, () =>
        getDb().user.findMany({
          where: { tenantId: tenant.id },
          select: {
            id: true,
            email: true,
            fullName: true,
            notificationPreferences: true,
          },
        })
      );

      const recipients: ProductUpdateRecipient[] = [];
      for (const row of rows) {
        const email = row.email?.trim();
        if (!email) continue;
        const prefs = mergeNotificationPreferences(
          (row.notificationPreferences as StoredNotificationPreferences) ?? {}
        );
        if (!isEmailEnabledForEvent(prefs, "product_updates")) continue;
        recipients.push({
          tenantId: tenant.id,
          userId: row.id,
          email,
          fullName: row.fullName ?? "",
        });
      }
      return recipients;
    }
  );

  return perTenant.flat();
}

export async function sendEnterpriseProductUpdateToRecipient(input: {
  recipient: ProductUpdateRecipient;
  content: ReturnType<typeof validateEnterpriseProductUpdateContent>;
}): Promise<SendEmailResult[]> {
  const { recipient, content } = input;
  const { subject, html } = enterpriseProductUpdateTemplate({
    recipientName: displayName(recipient.fullName, recipient.email),
    subject: content.subject,
    headline: content.headline,
    bodyHtml: content.bodyHtml,
    ctaUrl: content.ctaUrl,
    ctaLabel: content.ctaLabel,
    settingsUrl: appUrl(SETTINGS_PATH),
  });

  const text = [
    `Hi ${displayName(recipient.fullName, recipient.email)},`,
    "",
    content.headline,
    "",
    content.bodyPlain,
    "",
    `${content.ctaLabel}: ${content.ctaUrl}`,
    "",
    `Manage email preferences: ${appUrl(SETTINGS_PATH)}`,
  ].join("\n");

  return sendEmail({
    purpose: "notification",
    from: notificationsFromAddress(),
    to: recipient.email,
    subject,
    html,
    text,
    replyTo: defaultReplyToAddress(),
    tenantId: recipient.tenantId,
    userId: recipient.userId,
    eventType: "product_updates",
    metadata: {
      campaignId: content.campaignId,
      kind: "enterprise_product_update",
    },
  });
}

export async function sendEnterpriseProductUpdateBlast(input: {
  content: ProductUpdateContent;
  dryRun?: boolean;
  confirmPhrase?: string;
}): Promise<ProductUpdateSendResult> {
  const content = validateEnterpriseProductUpdateContent(input.content);
  const dryRun = Boolean(input.dryRun);

  if (!dryRun) {
    if (input.confirmPhrase?.trim() !== ENTERPRISE_PRODUCT_UPDATE_CONFIRM_PHRASE) {
      throw new Error(
        `Type ${ENTERPRISE_PRODUCT_UPDATE_CONFIRM_PHRASE} to confirm a live enterprise send (or use dry run).`
      );
    }
  }

  const recipients = await listEnterpriseProductUpdateRecipients();
  if (dryRun) {
    return {
      recipientCount: recipients.length,
      attempted: 0,
      sent: 0,
      skipped: 0,
      failed: 0,
      dryRun: true,
      campaignId: content.campaignId,
    };
  }

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const recipient of recipients) {
    const results = await sendEnterpriseProductUpdateToRecipient({ recipient, content });
    for (const result of results) {
      if (result.status === "sent" || result.status === "dev_logged") sent += 1;
      else if (result.status === "skipped") skipped += 1;
      else failed += 1;
    }
  }

  return {
    recipientCount: recipients.length,
    attempted: recipients.length,
    sent,
    skipped,
    failed,
    dryRun: false,
    campaignId: content.campaignId,
  };
}
