import { describe, expect, it } from "vitest";
import { isNonDeliverableEmailAddress } from "@/lib/email/non-deliverable";

describe("isNonDeliverableEmailAddress", () => {
  it("blocks RFC reserved, fixture domains, and Entra guest UPNs", () => {
    expect(isNonDeliverableEmailAddress("checkout-e2e-1@intellescope.test")).toBe(true);
    expect(isNonDeliverableEmailAddress("user@example.com")).toBe(true);
    expect(isNonDeliverableEmailAddress("a@foo.invalid")).toBe(true);
    expect(isNonDeliverableEmailAddress("a@localhost")).toBe(true);
    expect(
      isNonDeliverableEmailAddress(
        "jbaskew_icloud.com#EXT#@jbaskewicloud.onmicrosoft.com"
      )
    ).toBe(true);
  });

  it("allows real mailboxes", () => {
    expect(isNonDeliverableEmailAddress("dev@intellescope.io")).toBe(false);
    expect(isNonDeliverableEmailAddress("analyst@company.com")).toBe(false);
  });
});
