/**
 * Application email addresses — public contact inboxes and outbound From identities.
 *
 * Inbound mailboxes (support@, demo@, …) are configured at your mail provider;
 * these env vars control what the app displays and where replies should go.
 */

import { BRAND_NAME, BRAND_DOMAIN } from "@/lib/brand-constants";
import { isNonDeliverableEmailAddress } from "./non-deliverable";

export { BRAND_NAME, BRAND_DOMAIN };

function domainEmail(local: string): string {
  return `${local}@${BRAND_DOMAIN}`;
}

export function brandSupportEmail(): string {
  return process.env.BRAND_SUPPORT_EMAIL?.trim() || domainEmail("support");
}

export function brandDemoEmail(): string {
  return process.env.BRAND_DEMO_EMAIL?.trim() || domainEmail("demo");
}

export function brandPrivacyEmail(): string {
  return process.env.LEGAL_PRIVACY_EMAIL?.trim() || domainEmail("privacy");
}

export function brandLegalEmail(): string {
  return process.env.LEGAL_CONTACT_EMAIL?.trim() || domainEmail("legal");
}

export function brandAlertsEmail(): string {
  return process.env.BRAND_ALERTS_EMAIL?.trim() || domainEmail("alerts");
}

/** Transactional only — verification, password reset. No human inbox. */
export function transactionalFromAddress(): string {
  return (
    process.env.EMAIL_FROM?.trim() ||
    process.env.EMAIL_TRANSACTIONAL_FROM?.trim() ||
    `${BRAND_NAME} <noreply@${BRAND_DOMAIN}>`
  );
}

/** Product notifications users opted into — case assigned, digest, etc. */
export function notificationsFromAddress(): string {
  return (
    process.env.EMAIL_NOTIFICATIONS_FROM?.trim() ||
    `${BRAND_NAME} <notifications@${BRAND_DOMAIN}>`
  );
}

/** Internal ops / cron failures — not customer-facing. */
export function opsAlertsFromAddress(): string {
  return (
    process.env.EMAIL_OPS_FROM?.trim() ||
    `${BRAND_NAME} Ops <${brandAlertsEmail()}>`
  );
}

export function defaultReplyToAddress(): string {
  return process.env.EMAIL_REPLY_TO?.trim() || brandSupportEmail();
}

export function platformOperatorEmails(): string[] {
  const raw =
    process.env.PLATFORM_OPERATOR_EMAILS?.trim() ||
    process.env.ADMIN_EMAILS?.trim() ||
    "";
  return raw
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean)
    .filter((email) => !isNonDeliverableEmailAddress(email));
}
