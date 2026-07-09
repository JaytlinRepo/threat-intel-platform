import { platformOperatorEmails } from "./addresses";
import { sendEmail } from "./client";
import { opsAlertTemplate } from "./templates/ops-alert";
import type { SendEmailResult } from "./types";
import { fromAddressForPurpose } from "./config";

export async function sendOpsAlert(input: {
  title: string;
  body: string;
  details?: Record<string, unknown>;
  eventType?: string;
}): Promise<SendEmailResult[]> {
  const recipients = platformOperatorEmails();
  if (recipients.length === 0) {
    console.warn("[email] ops alert skipped — no PLATFORM_OPERATOR_EMAILS configured");
    return [{ status: "skipped", error: "No operator emails configured" }];
  }

  const { subject, html } = opsAlertTemplate(input);
  return sendEmail({
    purpose: "ops_alert",
    from: fromAddressForPurpose("ops_alert"),
    to: recipients,
    subject,
    html,
    eventType: input.eventType ?? "ops_alert",
    metadata: input.details,
  });
}
