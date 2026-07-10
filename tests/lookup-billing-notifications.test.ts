import { describe, expect, it } from "vitest";
import { lookupPaymentFailedTemplate } from "@/lib/email/templates/lookup-billing";

describe("lookup billing notifications", () => {
  it("builds a payment-failed email with portal and usage links", () => {
    const { subject, html } = lookupPaymentFailedTemplate({
      recipientName: "Alex Analyst",
      billingPortalUrl: "https://billing.stripe.com/session/test",
      accountUsageUrl: "https://intellescope.io/lookup/account/usage",
      hostedInvoiceUrl: "https://invoice.stripe.com/i/test",
    });

    expect(subject).toContain("payment failed");
    expect(html).toContain("Alex Analyst");
    expect(html).toContain("https://billing.stripe.com/session/test");
    expect(html).toContain("https://intellescope.io/lookup/account/usage");
    expect(html).toContain("https://invoice.stripe.com/i/test");
    expect(html).toContain("Notifications");
  });

  it("omits hosted invoice link when Stripe does not provide one", () => {
    const { html } = lookupPaymentFailedTemplate({
      recipientName: "Alex Analyst",
      billingPortalUrl: "https://billing.stripe.com/session/test",
      accountUsageUrl: "https://intellescope.io/lookup/account/usage",
    });

    expect(html).not.toContain("View invoice in Stripe");
  });
});
