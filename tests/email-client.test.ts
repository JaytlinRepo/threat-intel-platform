import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { assertHumanReadableEmailBodies, sendEmail } from "@/lib/email/client";
import {
  formatOpsAlertDetailsHtml,
  opsAlertTemplate,
} from "@/lib/email/templates/ops-alert";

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
      from: "Test <noreply@intellescope.io>",
      to: "user@intellescope.io",
      subject: "Hello",
      html: "<p>Hi</p>",
      eventType: "email_verify",
    });
    expect(results).toEqual([{ status: "dev_logged", devLogged: true }]);
  });

  it("skips when there are no recipients", async () => {
    const results = await sendEmail({
      purpose: "transactional",
      from: "Test <noreply@intellescope.io>",
      to: "   ",
      subject: "Hello",
      html: "<p>Hi</p>",
    });
    expect(results[0]?.status).toBe("skipped");
  });

  it("refuses JSON used as the email body", async () => {
    await expect(
      sendEmail({
        purpose: "notification",
        from: "Test <noreply@intellescope.io>",
        to: "user@intellescope.io",
        subject: "Hello",
        html: JSON.stringify({ event: "product_updates", ok: true }),
      })
    ).rejects.toThrow(/HTML, not JSON/i);
  });

  it("refuses JSON used as the text body", () => {
    expect(() =>
      assertHumanReadableEmailBodies({
        html: "<p>Hi</p>",
        text: JSON.stringify({ foo: "bar" }),
      })
    ).toThrow(/text body must not be JSON/i);
  });
});

describe("opsAlertTemplate", () => {
  it("renders details as human rows, not raw JSON", () => {
    const { html } = opsAlertTemplate({
      title: "Payment failed",
      body: "Invoice payment failed.",
      details: {
        invoiceId: "in_123",
        customerId: "cus_abc",
        bounce: { type: "hard", message: "bad mailbox" },
      },
    });
    expect(html).toContain("Invoice Id");
    expect(html).toContain("in_123");
    expect(html).toContain("type: hard");
    expect(html).not.toContain('"invoiceId"');
    expect(html).not.toContain("<pre");
  });

  it("formatOpsAlertDetailsHtml skips empty values", () => {
    const html = formatOpsAlertDetailsHtml({ emailId: "abc", from: "", to: null });
    expect(html).toContain("Email Id");
    expect(html).toContain("abc");
    expect(html).not.toContain("From");
  });
});
