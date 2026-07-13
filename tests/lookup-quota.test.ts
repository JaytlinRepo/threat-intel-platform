import { describe, expect, it } from "vitest";
import {
  countChargeableLookupInputs,
  parseLookupInput,
  shouldRunLookupEnrichment,
} from "@/lib/ide/lookup-quota";

describe("lookup quota helpers", () => {
  it("rejects email indicators", () => {
    expect(() => parseLookupInput("analyst@example.com")).toThrow(/Email lookups are not available/);
    expect(() => parseLookupInput("analyst@example.com", "email")).toThrow(
      /Email lookups are not available/
    );
  });

  it("still accepts IP, domain, URL, and hash", () => {
    expect(parseLookupInput("203.0.113.1").type).toBe("ip");
    expect(parseLookupInput("evil.example.com").type).toBe("domain");
  });

  it("skips duplicate normalized values in a bulk batch", () => {
    const chargeable = countChargeableLookupInputs(
      ["203.0.113.1", "203.0.113.1", "evil.example"],
      new Set()
    );
    expect(chargeable).toBe(2);
  });

  it("does not count values that already have sessions", () => {
    const chargeable = countChargeableLookupInputs(
      ["203.0.113.1", "evil.example"],
      new Set(["203.0.113.1"])
    );
    expect(chargeable).toBe(1);
  });

  it("reopens cached sessions without enrichment", () => {
    expect(
      shouldRunLookupEnrichment({ hasExistingSession: true, refresh: false })
    ).toBe(false);
  });

  it("re-enriches cached sessions when vendor keys are available after a skipped lookup", () => {
    expect(
      shouldRunLookupEnrichment({
        hasExistingSession: true,
        refresh: false,
        needsRecovery: true,
      })
    ).toBe(true);
  });

  it("re-enriches when refresh is requested", () => {
    expect(
      shouldRunLookupEnrichment({ hasExistingSession: true, refresh: true })
    ).toBe(true);
  });

  it("enriches new indicators", () => {
    expect(
      shouldRunLookupEnrichment({ hasExistingSession: false, refresh: false })
    ).toBe(true);
  });
});
