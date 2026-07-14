import { describe, expect, it } from "vitest";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  isEmailEnabledForEvent,
  mergeNotificationPreferences,
  serializeNotificationPreferences,
} from "@/lib/notification-preferences";
import { verifyEmailTemplate } from "@/lib/email/templates/verify-email";
import { caseAssignedTemplate } from "@/lib/email/templates/notifications";

describe("notification preferences", () => {
  it("merges stored toggles with default labels", () => {
    const merged = mergeNotificationPreferences({
      weekly_digest: { email: false },
    });
    const digest = merged.find((p) => p.id === "weekly_digest");
    expect(digest?.email).toBe(false);
    expect(digest?.label).toBe("Weekly digest");
  });

  it("serializes toggles only", () => {
    const serialized = serializeNotificationPreferences(DEFAULT_NOTIFICATION_PREFERENCES);
    expect(serialized.case_assigned).toEqual({ email: true, inApp: true });
    expect(serialized.weekly_digest).toEqual({ email: true, inApp: false });
    expect(serialized.product_updates).toEqual({ email: false, inApp: false });
  });

  it("checks email channel per event", () => {
    const prefs = mergeNotificationPreferences({ ir_match: { email: true } });
    expect(isEmailEnabledForEvent(prefs, "ir_match")).toBe(true);
    expect(isEmailEnabledForEvent(prefs, "case_assigned")).toBe(true);
  });
});

describe("email templates", () => {
  it("builds verification email with escaped name", () => {
    const { subject, html } = verifyEmailTemplate({
      fullName: "Jay <script>",
      verifyUrl: "https://example.com/verify",
      expiresMinutes: 10,
    });
    expect(subject).toContain("Verify");
    expect(html).toContain("Jay &lt;script&gt;");
    expect(html).toContain("https://example.com/verify");
    expect(html).toContain("10 minutes");
  });

  it("builds case assigned notification", () => {
    const { subject, html } = caseAssignedTemplate({
      recipientName: "Analyst",
      caseTitle: "Phishing investigation",
      caseUrl: "https://app.example/cases/1",
    });
    expect(subject).toContain("Phishing investigation");
    expect(html).toContain("Open case");
  });
});
