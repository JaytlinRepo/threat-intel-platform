/** Lookup account notification toggles — billing and usage only (no enterprise case events). */

export type LookupNotificationEventId =
  | "billing_alerts"
  | "usage_warnings"
  | "product_updates";

export interface LookupNotificationPreference {
  id: LookupNotificationEventId;
  label: string;
  description: string;
  email: boolean;
}

export type StoredLookupNotificationPreferences = Partial<
  Record<LookupNotificationEventId, { email?: boolean }>
>;

export const DEFAULT_LOOKUP_NOTIFICATION_PREFERENCES: LookupNotificationPreference[] = [
  {
    id: "billing_alerts",
    label: "Billing & subscription",
    description:
      "Payment failures, plan changes, and subscription renewals for your Lookup account.",
    email: true,
  },
  {
    id: "usage_warnings",
    label: "Usage limits",
    description:
      "When you are close to your daily lookup/report limits or Pro/Max monthly agent-token limits.",
    email: true,
  },
  {
    id: "product_updates",
    label: "Product updates",
    description: "Occasional email about new Lookup features and enrichment sources.",
    email: false,
  },
];

export function mergeLookupNotificationPreferences(
  stored?: StoredLookupNotificationPreferences | null
): LookupNotificationPreference[] {
  return DEFAULT_LOOKUP_NOTIFICATION_PREFERENCES.map((def) => {
    const saved = stored?.[def.id];
    return saved ? { ...def, email: saved.email ?? def.email } : def;
  });
}

export function serializeLookupNotificationPreferences(
  prefs: LookupNotificationPreference[]
): StoredLookupNotificationPreferences {
  return Object.fromEntries(prefs.map((pref) => [pref.id, { email: pref.email }])) as StoredLookupNotificationPreferences;
}

export function isLookupEmailEnabledForEvent(
  prefs: LookupNotificationPreference[],
  eventId: LookupNotificationEventId
): boolean {
  const pref = prefs.find((p) => p.id === eventId);
  return pref?.email ?? false;
}

/** Extract Lookup notification keys from the shared user.notificationPreferences JSON. */
export function lookupNotificationPrefsFromStored(
  stored: Record<string, unknown> | null | undefined
): StoredLookupNotificationPreferences {
  if (!stored) return {};
  const ids = new Set(DEFAULT_LOOKUP_NOTIFICATION_PREFERENCES.map((p) => p.id));
  const result: StoredLookupNotificationPreferences = {};
  for (const [key, value] of Object.entries(stored)) {
    if (!ids.has(key as LookupNotificationEventId)) continue;
    if (value && typeof value === "object" && "email" in value) {
      result[key as LookupNotificationEventId] = {
        email: Boolean((value as { email?: boolean }).email),
      };
    }
  }
  return result;
}

/** Merge Lookup prefs into existing notificationPreferences without dropping enterprise keys. */
export function mergeStoredWithLookupNotificationPrefs(
  existing: Record<string, unknown> | null | undefined,
  lookupPrefs: StoredLookupNotificationPreferences
): Record<string, unknown> {
  return { ...(existing ?? {}), ...lookupPrefs };
}
