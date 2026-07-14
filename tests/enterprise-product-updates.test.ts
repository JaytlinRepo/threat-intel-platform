import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { enterpriseProductUpdateTemplate } from "@/lib/email/templates/enterprise-product-updates";
import {
  ENTERPRISE_PRODUCT_UPDATE_CONFIRM_PHRASE,
  resolveEnterpriseProductUpdateCtaUrl,
  sendEnterpriseProductUpdateBlast,
  validateEnterpriseProductUpdateContent,
} from "@/lib/enterprise/product-update-notifications";
import * as emailClient from "@/lib/email/client";
import {
  isEmailEnabledForEvent,
  mergeNotificationPreferences,
} from "@/lib/notification-preferences";

describe("enterprise product update templates", () => {
  it("builds an enterprise product update with settings path", () => {
    const { subject, html } = enterpriseProductUpdateTemplate({
      recipientName: "Priya",
      subject: "Platform update",
      headline: "New connector health view",
      bodyHtml: "<p>Ops note</p>",
      ctaUrl: "https://intellescope.io/home",
      ctaLabel: "Open platform",
      settingsUrl: "https://intellescope.io/profile/notifications",
    });
    expect(subject).toBe("Platform update");
    expect(html).toContain("Priya");
    expect(html).toContain("New connector health view");
    expect(html).toContain("/profile/notifications");
    expect(html).toContain("Notifications");
  });
});

describe("enterprise product update validation", () => {
  it("defaults CTA to /home and accepts https", () => {
    expect(resolveEnterpriseProductUpdateCtaUrl()).toMatch(/\/home$/);
    expect(resolveEnterpriseProductUpdateCtaUrl("https://example.com/x")).toBe(
      "https://example.com/x"
    );
  });

  it("requires subject, headline, and body", () => {
    expect(() =>
      validateEnterpriseProductUpdateContent({
        subject: "",
        headline: "H",
        bodyPlain: "B",
      })
    ).toThrow(/Subject/);
  });
});

describe("enterprise product_updates preference gate", () => {
  it("defaults product_updates email to off", () => {
    const prefs = mergeNotificationPreferences(null);
    expect(isEmailEnabledForEvent(prefs, "product_updates")).toBe(false);
  });

  it("honors explicit opt-in", () => {
    const prefs = mergeNotificationPreferences({
      product_updates: { email: true },
    });
    expect(isEmailEnabledForEvent(prefs, "product_updates")).toBe(true);
  });
});

describe("sendEnterpriseProductUpdateBlast safety", () => {
  beforeEach(() => {
    vi.spyOn(emailClient, "sendEmail").mockResolvedValue([{ status: "sent" }]);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("refuses live send without confirm phrase", async () => {
    await expect(
      sendEnterpriseProductUpdateBlast({
        content: {
          subject: "Subject",
          headline: "Headline",
          bodyPlain: "Body text for the update.",
        },
        dryRun: false,
        confirmPhrase: "SEND PRODUCT UPDATE",
      })
    ).rejects.toThrow(ENTERPRISE_PRODUCT_UPDATE_CONFIRM_PHRASE);
    expect(emailClient.sendEmail).not.toHaveBeenCalled();
  });

  it("dry run does not require confirm phrase and does not send", async () => {
    const result = await sendEnterpriseProductUpdateBlast({
      content: {
        subject: "Subject",
        headline: "Headline",
        bodyPlain: "Body text for the update.",
      },
      dryRun: true,
    });
    expect(result.dryRun).toBe(true);
    expect(result.attempted).toBe(0);
    expect(emailClient.sendEmail).not.toHaveBeenCalled();
  });
});
