import { describe, expect, it, vi, beforeEach } from "vitest";
import * as emailClient from "@/lib/email/client";
import { lookupWelcomeTemplate } from "@/lib/email/templates/lookup-welcome";
import { sendLookupWelcomeEmail } from "@/lib/ide/lookup-welcome";
import { shouldShowLookupWelcome } from "@/lib/ide/lookup-welcome-state";

describe("lookupWelcomeTemplate", () => {
  it("includes plan and open CTA for free accounts", () => {
    const { subject, html } = lookupWelcomeTemplate({
      fullName: "Ada Analyst",
      lookupUrl: "https://intellescope.io/lookup?welcome=1",
      plan: "free",
    });
    expect(subject).toMatch(/Welcome/i);
    expect(html).toContain("Ada Analyst");
    expect(html).toContain("Free");
    expect(html).toContain("https://intellescope.io/lookup?welcome=1");
  });

  it("mentions checkout when a paid plan was selected", () => {
    const { html } = lookupWelcomeTemplate({
      fullName: "Ada Analyst",
      lookupUrl: "https://intellescope.io/lookup?welcome=1",
      plan: "pro",
      checkoutStarted: true,
    });
    expect(html).toContain("Analyst");
    expect(html).toMatch(/checkout/i);
  });
});

describe("shouldShowLookupWelcome", () => {
  it("requires welcome=1", () => {
    expect(shouldShowLookupWelcome({ get: () => null })).toBe(false);
    expect(shouldShowLookupWelcome({ get: (name) => (name === "welcome" ? "1" : null) })).toBe(
      true
    );
  });
});

describe("sendLookupWelcomeEmail", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("sends a transactional welcome message", async () => {
    const spy = vi.spyOn(emailClient, "sendEmail").mockResolvedValue([{ status: "sent" }]);
    const result = await sendLookupWelcomeEmail({
      email: "ada@example.com",
      fullName: "Ada Analyst",
      plan: "free",
      userId: "u_1",
      tenantId: "t_1",
    });
    expect(result.delivered).toBe(true);
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({
        purpose: "transactional",
        to: "ada@example.com",
        eventType: "lookup_welcome",
      })
    );
  });
});
