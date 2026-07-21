/**
 * Lookup product-update emails — mass send to users who opted in via
 * Account → Notifications → Product updates (`product_updates`).
 */

import { prisma } from "@/lib/db/client";
import { isDatabaseConfigured } from "@/lib/db/config";
import { withTenantContext } from "@/lib/db/tenant-context";
import { getDb } from "@/lib/db/transaction-context";
import { defaultReplyToAddress, notificationsFromAddress } from "@/lib/email/addresses";
import { sendEmail } from "@/lib/email/client";
import { appUrl } from "@/lib/email/transactional";
import {
  formatProductUpdateBodyHtml,
  lookupProductUpdateTemplate,
} from "@/lib/email/templates/lookup-product-updates";
import type { SendEmailResult } from "@/lib/email/types";
import { mapWithConcurrency } from "@/lib/ide/bulk-lookup";
import {
  LOOKUP_ACCOUNT_SETTINGS_PATH,
} from "@/lib/lookup-product";
import { PRODUCT_UPDATE_CONFIRM_PHRASE } from "@/lib/ops/product-update-confirm";
import { DOCS_RELEASES_PATH } from "@/lib/docs/releases";
import { isSafeRelativeCallbackPath } from "@/lib/auth/safe-callback-url";
import {
  isLookupEmailEnabledForEvent,
  mergeLookupNotificationPreferences,
  lookupNotificationPrefsFromStored,
} from "./lookup-notification-preferences";

export { PRODUCT_UPDATE_CONFIRM_PHRASE } from "@/lib/ops/product-update-confirm";

const MAX_SUBJECT_CHARS = 120;
const MAX_HEADLINE_CHARS = 160;
const MAX_BODY_CHARS = 8_000;
const MAX_CTA_LABEL_CHARS = 40;
/** How many tenants to scan for recipients concurrently — bounded so one
 *  slow tenant read doesn't serialize the whole recipient scan behind it. */
const TENANT_FANOUT_CONCURRENCY = 4;

export type ProductUpdateRecipient = {
  tenantId: string;
  userId: string;
  email: string;
  fullName: string;
};

export type ProductUpdateContent = {
  subject: string;
  headline: string;
  /** Plain text; converted to escaped HTML paragraphs. */
  bodyPlain: string;
  /** Site-relative path (preferred) or https URL. */
  ctaUrl?: string;
  ctaLabel?: string;
  /** Opaque id for EmailDelivery metadata / ops tracking. */
  campaignId?: string;
};

export type ProductUpdateSendResult = {
  recipientCount: number;
  attempted: number;
  sent: number;
  skipped: number;
  failed: number;
  dryRun: boolean;
  campaignId: string | null;
};

function displayName(fullName: string, email: string): string {
  const trimmed = fullName.trim();
  if (trimmed) return trimmed;
  const local = email.split("@")[0]?.trim();
  return local || "there";
}

export function resolveProductUpdateCtaUrl(raw?: string): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return appUrl(DOCS_RELEASES_PATH);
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

export function validateProductUpdateContent(input: ProductUpdateContent): {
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
  const ctaLabel = (input.ctaLabel?.trim() || "See what's new").slice(0, MAX_CTA_LABEL_CHARS);
  const campaignId = input.campaignId?.trim() || null;
  return {
    subject,
    headline,
    bodyPlain,
    bodyHtml: formatProductUpdateBodyHtml(bodyPlain),
    ctaUrl: resolveProductUpdateCtaUrl(input.ctaUrl),
    ctaLabel,
    campaignId,
  };
}

/** Lookup users who explicitly opted into product_updates email. */
export async function listLookupProductUpdateRecipients(): Promise<ProductUpdateRecipient[]> {
  if (!isDatabaseConfigured()) return [];

  const tenants = await prisma.tenant.findMany({
    where: { productKind: "analyst_ide" },
    select: { id: true },
  });

  const perTenant = await mapWithConcurrency(
    tenants,
    TENANT_FANOUT_CONCURRENCY,
    async (tenant): Promise<ProductUpdateRecipient[]> => {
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
        const prefs = mergeLookupNotificationPreferences(
          lookupNotificationPrefsFromStored(
            row.notificationPreferences as Record<string, unknown> | null
          )
        );
        if (!isLookupEmailEnabledForEvent(prefs, "product_updates")) continue;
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

export async function sendLookupProductUpdateToRecipient(input: {
  recipient: ProductUpdateRecipient;
  content: ReturnType<typeof validateProductUpdateContent>;
}): Promise<SendEmailResult[]> {
  const { recipient, content } = input;
  const { subject, html } = lookupProductUpdateTemplate({
    recipientName: displayName(recipient.fullName, recipient.email),
    subject: content.subject,
    headline: content.headline,
    bodyHtml: content.bodyHtml,
    ctaUrl: content.ctaUrl,
    ctaLabel: content.ctaLabel,
    settingsUrl: appUrl(LOOKUP_ACCOUNT_SETTINGS_PATH),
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
    `Manage email preferences: ${appUrl(LOOKUP_ACCOUNT_SETTINGS_PATH)}`,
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
      kind: "lookup_product_update",
    },
  });
}

/**
 * Fan out a product update to every opted-in Lookup user.
 * Pass dryRun: true to count recipients without sending.
 */
export async function sendLookupProductUpdateBlast(input: {
  content: ProductUpdateContent;
  dryRun?: boolean;
  confirmPhrase?: string;
}): Promise<ProductUpdateSendResult> {
  const content = validateProductUpdateContent(input.content);
  const dryRun = Boolean(input.dryRun);

  if (!dryRun) {
    if (input.confirmPhrase?.trim() !== PRODUCT_UPDATE_CONFIRM_PHRASE) {
      throw new Error(
        `Type ${PRODUCT_UPDATE_CONFIRM_PHRASE} to confirm a live send (or use dry run).`
      );
    }
  }

  const recipients = await listLookupProductUpdateRecipients();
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
    const results = await sendLookupProductUpdateToRecipient({ recipient, content });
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
