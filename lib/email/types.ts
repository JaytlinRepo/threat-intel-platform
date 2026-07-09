/** Outbound email categories — each maps to a From address and delivery policy. */

export type EmailPurpose = "transactional" | "notification" | "ops_alert";

export type EmailDeliveryStatus = "sent" | "failed" | "skipped" | "dev_logged";

export interface SendEmailInput {
  purpose: EmailPurpose;
  from: string;
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  tenantId?: string;
  userId?: string;
  eventType?: string;
  metadata?: Record<string, unknown>;
}

export interface SendEmailResult {
  status: EmailDeliveryStatus;
  providerId?: string;
  error?: string;
  devLogged?: boolean;
}
