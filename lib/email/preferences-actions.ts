"use server";

import { getSessionAuth, resolvePersistenceContext } from "@/lib/auth/resolve-tenant";
import { withTenantContext } from "@/lib/db/tenant-context";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from "@/lib/persistence/repositories/users";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  mergeNotificationPreferences,
  serializeNotificationPreferences,
  type NotificationPreference,
  type StoredNotificationPreferences,
} from "@/lib/notification-preferences";

export async function loadNotificationPreferencesAction(): Promise<NotificationPreference[]> {
  const session = await getSessionAuth();
  if (!session?.userId) return DEFAULT_NOTIFICATION_PREFERENCES;

  if (!isPersistenceEnabled()) {
    return DEFAULT_NOTIFICATION_PREFERENCES;
  }

  const ctx = await resolvePersistenceContext({ actorId: session.userId });
  const stored = await withTenantContext(ctx.tenantId, () =>
    getNotificationPreferences(ctx, session.userId)
  );
  return mergeNotificationPreferences(stored);
}

export async function saveNotificationPreferencesAction(
  prefs: NotificationPreference[]
): Promise<{ ok: boolean }> {
  const session = await getSessionAuth();
  if (!session?.userId) return { ok: false };

  const serialized = serializeNotificationPreferences(prefs);

  if (!isPersistenceEnabled()) {
    return { ok: true };
  }

  const ctx = await resolvePersistenceContext({ actorId: session.userId });
  const saved = await withTenantContext(ctx.tenantId, () =>
    updateNotificationPreferences(ctx, session.userId, serialized as StoredNotificationPreferences)
  );
  return { ok: saved !== null };
}
