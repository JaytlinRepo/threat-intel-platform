/**
 * Lookup billing emails — payment failures and related subscription alerts.
 */

import { prisma } from "@/lib/db/client";
import { withTenantContext } from "@/lib/db/tenant-context";
import { getDb } from "@/lib/db/transaction-context";
import { defaultReplyToAddress, notificationsFromAddress } from "@/lib/email/addresses";
import { sendEmail } from "@/lib/email/client";
import { appUrl } from "@/lib/email/transactional";
import { lookupPaymentFailedTemplate } from "@/lib/email/templates/lookup-billing";
import {
  LOOKUP_ACCOUNT_SETTINGS_PATH,
  LOOKUP_ACCOUNT_USAGE_PATH,
} from "@/lib/lookup-product";
import { createBillingPortalSession } from "@/lib/stripe/portal";
import { getLookupNotificationPreferences } from "./account-profile";
import {
  isLookupEmailEnabledForEvent,
} from "./lookup-notification-preferences";

export type LookupPaymentFailedNotifyInput = {
  invoiceId: string;
  customerId: string | null | undefined;
  hostedInvoiceUrl: string | null | undefined;
  subscriptionId: string | null | undefined;
  tenantIdHint?: string | null;
};

export type LookupPaymentFailedNotifyResult =
  | { status: "sent" }
  | { status: "skipped"; reason: string };

async function lookupBillingContact(tenantId: string) {
  return withTenantContext(tenantId, async () => {
    const admin = await getDb().user.findFirst({
      where: { tenantId, role: "admin" },
      select: { id: true, email: true, fullName: true },
      orderBy: { createdAt: "asc" },
    });
    if (admin) return admin;

    return getDb().user.findFirst({
      where: { tenantId },
      select: { id: true, email: true, fullName: true },
      orderBy: { createdAt: "asc" },
    });
  });
}

async function resolveLookupTenant(input: LookupPaymentFailedNotifyInput) {
  if (input.tenantIdHint) {
    const hinted = await prisma.tenant.findUnique({
      where: { id: input.tenantIdHint },
      select: { id: true, productKind: true, stripeCustomerId: true },
    });
    if (hinted?.productKind === "analyst_ide") {
      return {
        tenantId: hinted.id,
        stripeCustomerId: hinted.stripeCustomerId ?? input.customerId ?? null,
      };
    }
  }

  if (!input.customerId) return null;

  const tenant = await prisma.tenant.findFirst({
    where: { stripeCustomerId: input.customerId, productKind: "analyst_ide" },
    select: { id: true, stripeCustomerId: true },
  });
  if (!tenant) return null;

  return {
    tenantId: tenant.id,
    stripeCustomerId: tenant.stripeCustomerId ?? input.customerId,
  };
}

async function paymentFailedEmailAlreadySent(
  tenantId: string,
  invoiceId: string
): Promise<boolean> {
  return withTenantContext(tenantId, async () => {
    const rows = await getDb().emailDelivery.findMany({
      where: {
        tenantId,
        eventType: "lookup_payment_failed",
        status: { in: ["sent", "dev_logged"] },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: { metadata: true },
    });

    return rows.some((row) => {
      const metadata = row.metadata as { invoiceId?: string } | null;
      return metadata?.invoiceId === invoiceId;
    });
  });
}

export async function notifyLookupPaymentFailed(
  input: LookupPaymentFailedNotifyInput
): Promise<LookupPaymentFailedNotifyResult> {
  const resolved = await resolveLookupTenant(input);
  if (!resolved) {
    return { status: "skipped", reason: "No Lookup tenant matched this Stripe customer" };
  }

  if (!resolved.stripeCustomerId) {
    return { status: "skipped", reason: "Tenant has no Stripe customer id" };
  }

  if (await paymentFailedEmailAlreadySent(resolved.tenantId, input.invoiceId)) {
    return { status: "skipped", reason: "Payment-failed email already sent for this invoice" };
  }

  const contact = await lookupBillingContact(resolved.tenantId);
  if (!contact?.email) {
    return { status: "skipped", reason: "No billing contact email on tenant" };
  }

  const prefs = await getLookupNotificationPreferences(contact.id);
  if (!isLookupEmailEnabledForEvent(prefs, "billing_alerts")) {
    return { status: "skipped", reason: "User disabled billing alert emails" };
  }

  const portal = await createBillingPortalSession({
    stripeCustomerId: resolved.stripeCustomerId,
  });

  const { subject, html } = lookupPaymentFailedTemplate({
    recipientName: contact.fullName,
    billingPortalUrl: portal.url,
    accountUsageUrl: appUrl(LOOKUP_ACCOUNT_USAGE_PATH),
    hostedInvoiceUrl: input.hostedInvoiceUrl,
  });

  const results = await sendEmail({
    purpose: "notification",
    from: notificationsFromAddress(),
    to: contact.email,
    subject,
    html,
    replyTo: defaultReplyToAddress(),
    tenantId: resolved.tenantId,
    userId: contact.id,
    eventType: "lookup_payment_failed",
    metadata: {
      invoiceId: input.invoiceId,
      subscriptionId: input.subscriptionId ?? null,
      settingsPath: LOOKUP_ACCOUNT_SETTINGS_PATH,
    },
  });

  const delivered = results.some((result) => result.status === "sent" || result.status === "dev_logged");
  if (!delivered) {
    const error = results.find((result) => result.error)?.error ?? "Email delivery failed";
    return { status: "skipped", reason: error };
  }

  return { status: "sent" };
}
