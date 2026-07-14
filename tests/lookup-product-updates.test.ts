import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  formatProductUpdateBodyHtml,
  lookupProductUpdateTemplate,
} from "@/lib/email/templates/lookup-product-updates";
import {
  PRODUCT_UPDATE_CONFIRM_PHRASE,
  resolveProductUpdateCtaUrl,
  sendLookupProductUpdateBlast,
  validateProductUpdateContent,
} from "@/lib/ide/lookup-product-update-notifications";
import * as emailClient from "@/lib/email/client";
import {
  isLookupEmailEnabledForEvent,
  mergeLookupNotificationPreferences,
} from "@/lib/ide/lookup-notification-preferences";

describe("lookup product update templates", () => {
  it("escapes body plain text and supports bullet lists", () => {
    const html = formatProductUpdateBodyHtml(
      "Hello <script>x</script>\n\n- One\n- Two"
    );
    expect(html).toContain("Hello &lt;script&gt;x&lt;/script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("<ul");
    expect(html).toContain("<li");
    expect(html).toContain("One");
  });

  it("builds a product update email with opt-out path", () => {
    const { subject, html } = lookupProductUpdateTemplate({
      recipientName: "Colton",
      subject: "What's new in Lookup",
      headline: "Feed library",
      bodyHtml: "<p>Ship note</p>",
      ctaUrl: "https://intellescope.io/lookup",
      ctaLabel: "Open Lookup",
      settingsUrl: "https://intellescope.io/lookup/account/settings",
    });
    expect(subject).toBe("What's new in Lookup");
    expect(html).toContain("Colton");
    expect(html).toContain("Feed library");
    expect(html).toContain("Open Lookup");
    expect(html).toContain("Notifications");
    expect(html).toContain("/lookup/account/settings");
  });
});

describe("lookup product update validation", () => {
  it("accepts relative CTA paths and https URLs", () => {
    expect(resolveProductUpdateCtaUrl("/lookup")).toMatch(/\/lookup$/);
    expect(resolveProductUpdateCtaUrl(undefined)).toMatch(/\/docs\/releases$/);
    expect(resolveProductUpdateCtaUrl("")).toMatch(/\/docs\/releases$/);
    expect(resolveProductUpdateCtaUrl("https://example.com/x")).toBe("https://example.com/x");
  });

  it("rejects unsafe CTA targets", () => {
    expect(() => resolveProductUpdateCtaUrl("http://insecure.example")).toThrow(/https/i);
    expect(() => resolveProductUpdateCtaUrl("//evil.example")).toThrow();
  });

  it("requires subject, headline, and body", () => {
    expect(() =>
      validateProductUpdateContent({ subject: "", headline: "H", bodyPlain: "B" })
    ).toThrow(/Subject/);
    expect(() =>
      validateProductUpdateContent({ subject: "S", headline: "", bodyPlain: "B" })
    ).toThrow(/Headline/);
    expect(() =>
      validateProductUpdateContent({ subject: "S", headline: "H", bodyPlain: "" })
    ).toThrow(/Body/);
  });
});

describe("product_updates preference gate", () => {
  it("defaults product_updates email to off", () => {
    const prefs = mergeLookupNotificationPreferences(null);
    expect(isLookupEmailEnabledForEvent(prefs, "product_updates")).toBe(false);
  });

  it("honors explicit opt-in", () => {
    const prefs = mergeLookupNotificationPreferences({
      product_updates: { email: true },
    });
    expect(isLookupEmailEnabledForEvent(prefs, "product_updates")).toBe(true);
  });
});

describe("sendLookupProductUpdateBlast safety", () => {
  beforeEach(() => {
    vi.spyOn(emailClient, "sendEmail").mockResolvedValue([{ status: "sent" }]);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("refuses live send without confirm phrase", async () => {
    await expect(
      sendLookupProductUpdateBlast({
        content: {
          subject: "Subject",
          headline: "Headline",
          bodyPlain: "Body text for the update.",
        },
        dryRun: false,
        confirmPhrase: "nope",
      })
    ).rejects.toThrow(PRODUCT_UPDATE_CONFIRM_PHRASE);
    expect(emailClient.sendEmail).not.toHaveBeenCalled();
  });

  it("dry run does not require confirm phrase and does not send", async () => {
    const result = await sendLookupProductUpdateBlast({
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
