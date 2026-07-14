// Personal notification preferences — defaults, merge helpers, and persistence shape.

export type NotificationChannel = "email" | "inApp";

export type NotificationEventId =
  | "case_assigned"
  | "peer_review"
  | "ir_match"
  | "integration_health"
  | "weekly_digest"
  | "product_updates";

export interface NotificationPreference {
  id: NotificationEventId;
  label: string;
  description: string;
  email: boolean;
  inApp: boolean;
}

/** Persisted per user — toggles only; labels come from defaults. */
export type StoredNotificationPreferences = Partial<
  Record<NotificationEventId, { email?: boolean; inApp?: boolean }>
>;

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreference[] = [
  {
    id: "case_assigned",
    label: "Case assignments",
    description: "When a case is assigned to you or you are added as a collaborator.",
    email: true,
    inApp: true,
  },
  {
    id: "peer_review",
    label: "Peer review requests",
    description: "When an indicator you submitted needs promotion review or override.",
    email: true,
    inApp: true,
  },
  {
    id: "ir_match",
    label: "Intelligence requirement matches",
    description: "When a new or updated indicator matches an active IR you own.",
    email: false,
    inApp: true,
  },
  {
    id: "integration_health",
    label: "Integration health",
    description: "Connector auth failures, sync errors, or paused integrations.",
    email: true,
    inApp: true,
  },
  {
    id: "weekly_digest",
    label: "Weekly digest",
    description: "Summary of queue movement, new high-confidence indicators, and IR coverage.",
    email: true,
    inApp: false,
  },
  {
    id: "product_updates",
    label: "Product updates",
    description:
      "Off by default. Opt in for occasional email about new platform features — product blasts only go to this toggle.",
    email: false,
    inApp: false,
  },
];

const STORAGE_KEY = "tip:notification-preferences";

export function mergeNotificationPreferences(
  stored?: StoredNotificationPreferences | null
): NotificationPreference[] {
  return DEFAULT_NOTIFICATION_PREFERENCES.map((def) => {
    const saved = stored?.[def.id];
    return saved
      ? {
          ...def,
          email: saved.email ?? def.email,
          inApp: saved.inApp ?? def.inApp,
        }
      : def;
  });
}

export function serializeNotificationPreferences(
  prefs: NotificationPreference[]
): StoredNotificationPreferences {
  return Object.fromEntries(
    prefs.map((pref) => [pref.id, { email: pref.email, inApp: pref.inApp }])
  ) as StoredNotificationPreferences;
}

export function isEmailEnabledForEvent(
  prefs: NotificationPreference[],
  eventId: NotificationEventId
): boolean {
  const pref = prefs.find((p) => p.id === eventId);
  return pref?.email ?? false;
}

export function isInAppEnabledForEvent(
  prefs: NotificationPreference[],
  eventId: NotificationEventId
): boolean {
  const pref = prefs.find((p) => p.id === eventId);
  return pref?.inApp ?? false;
}

export function loadNotificationPreferences(): NotificationPreference[] {
  if (typeof window === "undefined") return DEFAULT_NOTIFICATION_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_PREFERENCES;
    const parsed = JSON.parse(raw) as StoredNotificationPreferences;
    return mergeNotificationPreferences(parsed);
  } catch {
    return DEFAULT_NOTIFICATION_PREFERENCES;
  }
}

export function saveNotificationPreferences(prefs: NotificationPreference[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeNotificationPreferences(prefs)));
}
