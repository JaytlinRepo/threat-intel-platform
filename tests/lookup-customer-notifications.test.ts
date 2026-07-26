import { describe, expect, it } from "vitest";
import {
  lookupPlanChangedCustomerTemplate,
  lookupUsageWarningTemplate,
} from "@/lib/ide/lookup-customer-notifications";

describe("lookup customer notification templates", () => {
  it("plan-changed email is human-readable (not JSON)", () => {
    const tpl = lookupPlanChangedCustomerTemplate({
      recipientName: "Alex",
      previousPlan: "free",
      nextPlan: "pro",
      usageUrl: "https://example.test/usage",
    });
    expect(tpl.subject).toMatch(/plan updated/i);
    expect(tpl.text).toMatch(/free/i);
    expect(tpl.text).toMatch(/analyst/i);
    expect(tpl.html).not.toMatch(/^\s*\{/);
    expect(tpl.text).not.toMatch(/^\s*\{/);
  });

  it("usage warning distinguishes 80% vs limit reached", () => {
    const warn = lookupUsageWarningTemplate({
      recipientName: "Alex",
      kindLabel: "Usage",
      used: 8,
      limit: 10,
      pct: 80,
      usageUrl: "https://example.test/usage",
    });
    expect(warn.subject).toMatch(/80%/);
    expect(warn.text).toMatch(/8 of 10/);

    const done = lookupUsageWarningTemplate({
      recipientName: "Alex",
      kindLabel: "Usage",
      used: 10,
      limit: 10,
      pct: 100,
      usageUrl: "https://example.test/usage",
    });
    expect(done.subject).toMatch(/limit reached/i);
  });
});
