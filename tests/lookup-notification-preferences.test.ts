import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOOKUP_NOTIFICATION_PREFERENCES,
  isLookupEmailEnabledForEvent,
  lookupNotificationPrefsFromStored,
  mergeLookupNotificationPreferences,
  mergeStoredWithLookupNotificationPrefs,
  serializeLookupNotificationPreferences,
} from "@/lib/ide/lookup-notification-preferences";

describe("lookup notification preferences", () => {
  it("defaults billing and usage alerts to email on", () => {
    const prefs = mergeLookupNotificationPreferences(null);
    expect(isLookupEmailEnabledForEvent(prefs, "billing_alerts")).toBe(true);
    expect(isLookupEmailEnabledForEvent(prefs, "usage_warnings")).toBe(true);
    expect(isLookupEmailEnabledForEvent(prefs, "product_updates")).toBe(false);
  });

  it("round-trips stored preferences", () => {
    const merged = mergeLookupNotificationPreferences({
      product_updates: { email: true },
    });
    const serialized = serializeLookupNotificationPreferences(merged);
    expect(serialized.product_updates?.email).toBe(true);
    expect(merged).toHaveLength(DEFAULT_LOOKUP_NOTIFICATION_PREFERENCES.length);
  });

  it("extracts lookup keys without dropping unrelated stored keys on merge", () => {
    const extracted = lookupNotificationPrefsFromStored({
      case_assigned: { email: true, inApp: true },
      usage_warnings: { email: false },
    });
    expect(extracted.usage_warnings?.email).toBe(false);
    expect("case_assigned" in extracted).toBe(false);

    const merged = mergeStoredWithLookupNotificationPrefs(
      { case_assigned: { email: true, inApp: true } },
      { usage_warnings: { email: false } }
    );
    expect(merged.case_assigned).toEqual({ email: true, inApp: true });
    expect(merged.usage_warnings).toEqual({ email: false });
  });
});
