import { appUrl } from "./transactional";
import {
  caseAssignedTemplate,
  integrationHealthTemplate,
  irMatchTemplate,
  peerReviewTemplate,
  weeklyDigestTemplate,
} from "./templates/notifications";
import { sendUserNotificationEmail } from "./notifications";
import type { NotificationEventId } from "@/lib/notification-preferences";
import type { SendEmailResult } from "./types";

export async function notifyCaseAssigned(input: {
  tenantId: string;
  userId: string;
  email: string;
  recipientName: string;
  caseId: string;
  caseTitle: string;
}): Promise<SendEmailResult[]> {
  const { subject, html } = caseAssignedTemplate({
    recipientName: input.recipientName,
    caseTitle: input.caseTitle,
    caseUrl: appUrl(`/workbench/cases?selected=${encodeURIComponent(input.caseId)}`),
  });
  return sendUserNotificationEmail({
    tenantId: input.tenantId,
    userId: input.userId,
    email: input.email,
    eventId: "case_assigned",
    subject,
    html,
    metadata: { caseId: input.caseId },
  });
}

export async function notifyPeerReview(input: {
  tenantId: string;
  userId: string;
  email: string;
  recipientName: string;
  indicatorId: string;
  indicatorValue: string;
}): Promise<SendEmailResult[]> {
  const { subject, html } = peerReviewTemplate({
    recipientName: input.recipientName,
    indicatorValue: input.indicatorValue,
    indicatorUrl: appUrl(`/workbench/indicators?selected=${encodeURIComponent(input.indicatorId)}`),
  });
  return sendUserNotificationEmail({
    tenantId: input.tenantId,
    userId: input.userId,
    email: input.email,
    eventId: "peer_review",
    subject,
    html,
    metadata: { indicatorId: input.indicatorId },
  });
}

export async function notifyIrMatch(input: {
  tenantId: string;
  userId: string;
  email: string;
  recipientName: string;
  irTitle: string;
  indicatorId: string;
  indicatorValue: string;
}): Promise<SendEmailResult[]> {
  const { subject, html } = irMatchTemplate({
    recipientName: input.recipientName,
    irTitle: input.irTitle,
    indicatorValue: input.indicatorValue,
    indicatorUrl: appUrl(`/workbench/indicators?selected=${encodeURIComponent(input.indicatorId)}`),
  });
  return sendUserNotificationEmail({
    tenantId: input.tenantId,
    userId: input.userId,
    email: input.email,
    eventId: "ir_match",
    subject,
    html,
    metadata: { indicatorId: input.indicatorId },
  });
}

export async function notifyIntegrationHealth(input: {
  tenantId: string;
  userId: string;
  email: string;
  recipientName: string;
  integrationName: string;
  summary: string;
}): Promise<SendEmailResult[]> {
  const { subject, html } = integrationHealthTemplate({
    recipientName: input.recipientName,
    integrationName: input.integrationName,
    summary: input.summary,
    integrationsUrl: appUrl("/profile/integrations"),
  });
  return sendUserNotificationEmail({
    tenantId: input.tenantId,
    userId: input.userId,
    email: input.email,
    eventId: "integration_health",
    subject,
    html,
    metadata: { integrationName: input.integrationName },
  });
}

export async function notifyWeeklyDigest(input: {
  tenantId: string;
  userId: string;
  email: string;
  recipientName: string;
  summaryHtml: string;
}): Promise<SendEmailResult[]> {
  const { subject, html } = weeklyDigestTemplate({
    recipientName: input.recipientName,
    summaryHtml: input.summaryHtml,
    dashboardsUrl: appUrl("/dashboards"),
  });
  return sendUserNotificationEmail({
    tenantId: input.tenantId,
    userId: input.userId,
    email: input.email,
    eventId: "weekly_digest",
    subject,
    html,
  });
}

export type UserNotificationDispatch =
  | { eventId: "case_assigned"; payload: Parameters<typeof notifyCaseAssigned>[0] }
  | { eventId: "peer_review"; payload: Parameters<typeof notifyPeerReview>[0] }
  | { eventId: "ir_match"; payload: Parameters<typeof notifyIrMatch>[0] }
  | { eventId: "integration_health"; payload: Parameters<typeof notifyIntegrationHealth>[0] }
  | { eventId: "weekly_digest"; payload: Parameters<typeof notifyWeeklyDigest>[0] };

export async function dispatchUserNotification(
  dispatch: UserNotificationDispatch
): Promise<SendEmailResult[]> {
  switch (dispatch.eventId) {
    case "case_assigned":
      return notifyCaseAssigned(dispatch.payload);
    case "peer_review":
      return notifyPeerReview(dispatch.payload);
    case "ir_match":
      return notifyIrMatch(dispatch.payload);
    case "integration_health":
      return notifyIntegrationHealth(dispatch.payload);
    case "weekly_digest":
      return notifyWeeklyDigest(dispatch.payload);
    default: {
      const _exhaustive: never = dispatch;
      return _exhaustive;
    }
  }
}

export function notificationEventIds(): NotificationEventId[] {
  return [
    "case_assigned",
    "peer_review",
    "ir_match",
    "integration_health",
    "weekly_digest",
    "product_updates",
  ];
}
