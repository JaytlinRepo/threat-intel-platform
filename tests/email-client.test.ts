import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { sendEmail } from "@/lib/email/client";

describe("sendEmail", () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
    delete process.env.RESEND_API_KEY;
    process.env.EMAIL_DEV_LOG_MODE = "1";
    vi.spyOn(console, "info").mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env = env;
    vi.restoreAllMocks();
  });

  it("logs in dev mode when Resend is not configured", async () => {
    const results = await sendEmail({
      purpose: "transactional",
      from: "Test <noreply@test.io>",
      to: "user@example.com",
      subject: "Hello",
      html: "<p>Hi</p>",
      eventType: "email_verify",
    });
    expect(results).toEqual([{ status: "dev_logged", devLogged: true }]);
  });

  it("skips when there are no recipients", async () => {
    const results = await sendEmail({
      purpose: "transactional",
      from: "Test <noreply@test.io>",
      to: "   ",
      subject: "Hello",
      html: "<p>Hi</p>",
    });
    expect(results[0]?.status).toBe("skipped");
  });
});
