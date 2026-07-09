/** Resend webhook payloads (Svix-delivered). */

export type ResendWebhookEventType =
  | "email.bounced"
  | "email.complained"
  | "email.delivered"
  | "email.failed";

export interface ResendWebhookEvent {
  type: string;
  created_at: string;
  data: ResendWebhookEmailData;
}

export interface ResendWebhookEmailData {
  email_id?: string;
  from?: string;
  to?: string[];
  subject?: string;
  bounce?: {
    message?: string;
    type?: string;
    subType?: string;
  };
  failed?: {
    reason?: string;
  };
}

export interface ResendWebhookHeaders {
  "svix-id": string;
  "svix-timestamp": string;
  "svix-signature": string;
}
