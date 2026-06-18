// Personal notification preferences — client-only until persistence lands in Phase B.

export type NotificationChannel = "email" | "inApp";

export interface NotificationPreference {
  id: string;
  label: string;
  description: string;
  email: boolean;
  inApp: boolean;
}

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
];

const STORAGE_KEY = "tip:notification-preferences";

export function loadNotificationPreferences(): NotificationPreference[] {
  if (typeof window === "undefined") return DEFAULT_NOTIFICATION_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_PREFERENCES;
    const parsed = JSON.parse(raw) as NotificationPreference[];
    const byId = new Map(parsed.map((p) => [p.id, p]));
    return DEFAULT_NOTIFICATION_PREFERENCES.map((def) => {
      const saved = byId.get(def.id);
      return saved
        ? { ...def, email: saved.email, inApp: saved.inApp }
        : def;
    });
  } catch {
    return DEFAULT_NOTIFICATION_PREFERENCES;
  }
}

export function saveNotificationPreferences(prefs: NotificationPreference[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
}
