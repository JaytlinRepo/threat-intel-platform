import { sendOpsAlert } from "./ops-alerts";
import type { ResendWebhookEvent, ResendWebhookEventType } from "./resend-webhook-types";
import { updateEmailDeliveryFromWebhook } from "./update-delivery-from-webhook";

const OPS_ALERT_EVENTS = new Set<ResendWebhookEventType>([
  "email.bounced",
  "email.complained",
  "email.failed",
]);

const DELIVERY_STATUS: Record<ResendWebhookEventType, string> = {
  "email.bounced": "bounced",
  "email.complained": "complained",
  "email.delivered": "delivered",
  "email.failed": "failed",
};

function recipientList(data: ResendWebhookEvent["data"]): string {
  return (data.to ?? []).join(", ") || "unknown recipient";
}

/** Avoid bounce → ops alert → bounce loops on internal alerts. */
function shouldSkipOpsAlertForEvent(event: ResendWebhookEvent): boolean {
  const subject = event.data.subject?.trim() ?? "";
  if (subject.startsWith("[Ops]")) return true;
  const from = (event.data.from ?? "").toLowerCase();
  if (from.includes("alerts@") || from.includes("ops <")) return true;
  return false;
}

function webhookErrorMessage(event: ResendWebhookEvent): string | undefined {
  if (event.type === "email.bounced") {
    const bounce = event.data.bounce;
    return [bounce?.type, bounce?.subType, bounce?.message].filter(Boolean).join(" — ");
  }
  if (event.type === "email.failed") {
    return event.data.failed?.reason;
  }
  if (event.type === "email.complained") {
    return "Recipient marked message as spam";
  }
  return undefined;
}

function opsAlertTitle(event: ResendWebhookEvent): string {
  const to = recipientList(event.data);
  switch (event.type) {
    case "email.bounced":
      return `Email bounced: ${to}`;
    case "email.complained":
      return `Spam complaint: ${to}`;
    case "email.failed":
      return `Email send failed: ${to}`;
    default:
      return `Email event: ${event.type}`;
  }
}

export async function handleResendWebhookEvent(event: ResendWebhookEvent): Promise<void> {
  const eventType = event.type as ResendWebhookEventType;
  const deliveryStatus = DELIVERY_STATUS[eventType];
  if (!deliveryStatus) return;

  const emailId = event.data.email_id;
  if (emailId) {
    await updateEmailDeliveryFromWebhook({
      providerId: emailId,
      status: deliveryStatus,
      error: webhookErrorMessage(event),
      webhookType: event.type,
      webhookAt: event.created_at,
    });
  }

  if (!OPS_ALERT_EVENTS.has(eventType)) return;
  if (shouldSkipOpsAlertForEvent(event)) return;

  const errorMessage = webhookErrorMessage(event);
  await sendOpsAlert({
    title: opsAlertTitle(event),
    body: errorMessage ?? `Resend reported ${event.type}.`,
    eventType: event.type.replace(".", "_"),
    details: {
      emailId,
      from: event.data.from,
      to: event.data.to,
      subject: event.data.subject,
      bounce: event.data.bounce,
      failed: event.data.failed,
    },
  });
}
