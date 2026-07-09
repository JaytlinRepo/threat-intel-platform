import type { EmailPurpose } from "./types";
import {
  notificationsFromAddress,
  opsAlertsFromAddress,
  transactionalFromAddress,
} from "./addresses";

export function isEmailDeliveryConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function isEmailDevLogMode(): boolean {
  if (process.env.EMAIL_DEV_LOG_MODE === "1") return true;
  // When Resend is configured, send for real — even on dev / with EMAIL_VERIFICATION_DEV_MODE.
  if (isEmailDeliveryConfigured()) return false;
  return (
    process.env.EMAIL_VERIFICATION_DEV_MODE === "1" ||
    process.env.NODE_ENV === "development"
  );
}

export function fromAddressForPurpose(purpose: EmailPurpose): string {
  switch (purpose) {
    case "transactional":
      return transactionalFromAddress();
    case "notification":
      return notificationsFromAddress();
    case "ops_alert":
      return opsAlertsFromAddress();
  }
}
