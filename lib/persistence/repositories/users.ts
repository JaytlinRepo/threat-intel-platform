import { getDb } from "@/lib/db/transaction-context";
import type { User } from "@/lib/types";
import type {
  NotificationEventId,
  StoredNotificationPreferences,
} from "@/lib/notification-preferences";
import {
  isEmailEnabledForEvent,
  mergeNotificationPreferences,
} from "@/lib/notification-preferences";
import { toUser, userPermissionsUpdateData, userUpdateData } from "../mappers";
import type { TenantContext } from "../types";

export async function updateUserProfile(
  ctx: TenantContext,
  userId: string,
  patch: Pick<Partial<User>, "fullName" | "positionTitle">
): Promise<User | null> {
  const existing = await getDb().user.findFirst({
    where: { id: userId, tenantId: ctx.tenantId },
  });
  if (!existing) return null;

  const updated = await getDb().user.update({
    where: { id: userId },
    data: userUpdateData({
      fullName: patch.fullName ?? existing.fullName,
      positionTitle: patch.positionTitle ?? existing.positionTitle ?? undefined,
    }),
  });
  return toUser(updated);
}

export async function updateUserPermissions(
  ctx: TenantContext,
  userId: string,
  patch: Partial<Pick<User, "canRead" | "canEdit" | "canSubmitIndicators">>
): Promise<User | null> {
  const existing = await getDb().user.findFirst({
    where: { id: userId, tenantId: ctx.tenantId },
  });
  if (!existing || existing.role === "admin") return null;

  const data = userPermissionsUpdateData(patch);
  if (patch.canRead === false) {
    data.canEdit = false;
    data.canSubmitIndicators = false;
  }
  if (patch.canEdit === false) {
    data.canSubmitIndicators = false;
  }

  const updated = await getDb().user.update({
    where: { id: userId },
    data,
  });
  return toUser(updated);
}

export async function findUserByEmail(
  tenantId: string,
  email: string
): Promise<User | null> {
  const row = await getDb().user.findFirst({
    where: { tenantId, email: { equals: email, mode: "insensitive" } },
  });
  return row ? toUser(row) : null;
}

export async function upsertScimUser(
  tenantId: string,
  input: {
    email: string;
    fullName: string;
    role: User["role"];
    externalId?: string;
  }
): Promise<User> {
  const id = input.externalId ?? `u_${input.email.split("@")[0]!.replace(/\W/g, "_")}`;
  const row = await getDb().user.upsert({
    where: { tenantId_email: { tenantId, email: input.email.toLowerCase() } },
    create: {
      id,
      tenantId,
      email: input.email.toLowerCase(),
      fullName: input.fullName,
      role: input.role,
      canRead: true,
      canEdit: input.role === "admin",
      canSubmitIndicators: input.role === "admin",
    },
    update: {
      fullName: input.fullName,
      role: input.role,
    },
  });
  return toUser(row);
}

export async function getNotificationPreferences(
  ctx: TenantContext,
  userId: string
): Promise<StoredNotificationPreferences | null> {
  const row = await getDb().user.findFirst({
    where: { id: userId, tenantId: ctx.tenantId },
    select: { notificationPreferences: true },
  });
  if (!row) return null;
  return (row.notificationPreferences as StoredNotificationPreferences) ?? {};
}

export async function updateNotificationPreferences(
  ctx: TenantContext,
  userId: string,
  preferences: StoredNotificationPreferences
): Promise<StoredNotificationPreferences | null> {
  const existing = await getDb().user.findFirst({
    where: { id: userId, tenantId: ctx.tenantId },
  });
  if (!existing) return null;

  const updated = await getDb().user.update({
    where: { id: userId },
    data: { notificationPreferences: preferences },
    select: { notificationPreferences: true },
  });
  return (updated.notificationPreferences as StoredNotificationPreferences) ?? {};
}

export async function listUsersWithEmailNotificationEnabled(
  tenantId: string,
  eventId: NotificationEventId
): Promise<Array<{ id: string; email: string; fullName: string }>> {
  const rows = await getDb().user.findMany({
    where: { tenantId },
    select: { id: true, email: true, fullName: true, notificationPreferences: true },
  });
  return rows.filter((row) => {
    const prefs = mergeNotificationPreferences(
      (row.notificationPreferences as StoredNotificationPreferences) ?? {}
    );
    return isEmailEnabledForEvent(prefs, eventId);
  });
}
