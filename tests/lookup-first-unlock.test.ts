import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/auth/lookup-oauth-signup-intent", () => ({
  peekLookupOauthCheckoutPath: vi.fn(async () => null),
}));

vi.mock("@/lib/ide/lookup-ops-alerts", () => ({
  notifyLookupSignupVerified: vi.fn(async () => undefined),
}));

vi.mock("@/lib/ide/lookup-welcome", () => ({
  sendLookupWelcomeEmail: vi.fn(async () => ({ delivered: true, results: [] })),
}));

describe("fireLookupFirstUnlockNotifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("notifies ops and sends welcome for email unlock", async () => {
    const { fireLookupFirstUnlockNotifications } = await import(
      "@/lib/ide/lookup-first-unlock"
    );
    const { notifyLookupSignupVerified } = await import("@/lib/ide/lookup-ops-alerts");
    const { sendLookupWelcomeEmail } = await import("@/lib/ide/lookup-welcome");

    await fireLookupFirstUnlockNotifications({
      userId: "u1",
      tenantId: "t1",
      email: "analyst@example.com",
      fullName: "Ada Analyst",
      idePlan: "free",
      verifyChannel: "email",
      isOauthAccount: true,
    });

    expect(notifyLookupSignupVerified).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "analyst@example.com",
        verifyChannel: "email",
        selectedPlan: "free",
        checkoutStarted: false,
      })
    );
    expect(sendLookupWelcomeEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "analyst@example.com",
        plan: "free",
      })
    );
  });
});
