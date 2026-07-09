import { getDb } from "@/lib/db/transaction-context";
import { isDatabaseConfigured } from "@/lib/db/config";
import { defaultReplyToAddress, notificationsFromAddress } from "./addresses";
import { sendEmail } from "./client";
import {
  type NotificationEventId,
  type StoredNotificationPreferences,
  isEmailEnabledForEvent,
  mergeNotificationPreferences,
} from "@/lib/notification-preferences";
import type { SendEmailResult } from "./types";

export function tenantEmailNotificationsEnabled(features: unknown): boolean {
  if (!features || typeof features !== "object") return true;
  const record = features as Record<string, unknown>;
  return record.emailNotifications !== false;
}

export async function loadUserNotificationPreferences(
  userId: string
): Promise<StoredNotificationPreferences | null> {
  if (!isDatabaseConfigured()) return null;
  const row = await getDb().user.findUnique({
    where: { id: userId },
    select: { notificationPreferences: true },
  });
  if (!row) return null;
  return (row.notificationPreferences as StoredNotificationPreferences) ?? {};
}

export async function shouldSendUserNotificationEmail(input: {
  userId: string;
  tenantId: string;
  eventId: NotificationEventId;
}): Promise<boolean> {
  const tenant = await getDb().tenant.findUnique({
    where: { id: input.tenantId },
    select: { features: true },
  });
  if (tenant && !tenantEmailNotificationsEnabled(tenant.features)) return false;

  const stored = await loadUserNotificationPreferences(input.userId);
  const prefs = mergeNotificationPreferences(stored);
  return isEmailEnabledForEvent(prefs, input.eventId);
}

export async function sendUserNotificationEmail(input: {
  tenantId: string;
  userId: string;
  email: string;
  eventId: NotificationEventId;
  subject: string;
  html: string;
  metadata?: Record<string, unknown>;
  force?: boolean;
}): Promise<SendEmailResult[]> {
  if (!input.force) {
    const allowed = await shouldSendUserNotificationEmail({
      userId: input.userId,
      tenantId: input.tenantId,
      eventId: input.eventId,
    });
    if (!allowed) {
      return [{ status: "skipped", error: "User or tenant disabled email for this event" }];
    }
  }

  return sendEmail({
    purpose: "notification",
    from: notificationsFromAddress(),
    to: input.email,
    subject: input.subject,
    html: input.html,
    replyTo: defaultReplyToAddress(),
    tenantId: input.tenantId,
    userId: input.userId,
    eventType: input.eventId,
    metadata: input.metadata,
  });
}
