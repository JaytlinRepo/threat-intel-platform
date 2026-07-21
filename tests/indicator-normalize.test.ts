import { describe, expect, it } from "vitest";
import {
  canonicalizeIndicator,
  canonicalizeNormalizedClaim,
  canonicalizeWorkspaceObservation,
  indicatorLookupKey,
  indicatorValuesMatch,
  normalizeIndicatorValue,
  workspaceObservationLookupKey,
} from "@/lib/indicator-normalize";

describe("normalizeIndicatorValue", () => {
  it("lowercases domains and strips trailing dots", () => {
    expect(normalizeIndicatorValue("domain", " Example.COM. ")).toBe("example.com");
  });

  it("lowercases URL hostnames", () => {
    expect(normalizeIndicatorValue("url", "https://Example.COM/path")).toBe(
      "https://example.com/path"
    );
  });

  it("normalizes hashes to lowercase hex without whitespace", () => {
    expect(normalizeIndicatorValue("hash_md5", "A1 B2 C3 D4".repeat(8))).toBe("a1b2c3d4".repeat(8));
    expect(normalizeIndicatorValue("hash_sha256", "ABCDEF01".repeat(8))).toBe("abcdef01".repeat(8));
  });

  it("lowercases emails", () => {
    expect(normalizeIndicatorValue("email", " Analyst@Example.COM ")).toBe("analyst@example.com");
  });

  it("trims IPs without changing case", () => {
    expect(normalizeIndicatorValue("ip", " 8.8.8.8 ")).toBe("8.8.8.8");
    expect(normalizeIndicatorValue("ip", "2001:0DB8::1")).toBe("2001:0DB8::1");
  });

  it("refangs defanged IPs and domains before normalization", () => {
    expect(normalizeIndicatorValue("ip", "1.1.1[.]1")).toBe("1.1.1.1");
    expect(normalizeIndicatorValue("ip", "1(.)1(.)1(.)1")).toBe("1.1.1.1");
    expect(normalizeIndicatorValue("domain", "evil[.]example[.]com")).toBe("evil.example.com");
    expect(normalizeIndicatorValue("url", "hxxps://evil[.]example[.]com/path")).toBe(
      "https://evil.example.com/path"
    );
    expect(normalizeIndicatorValue("email", "user[at]example[.]com")).toBe("user@example.com");
  });

  it("matches values after normalization", () => {
    expect(indicatorValuesMatch("domain", "Example.COM", "domain", "example.com")).toBe(true);
    expect(indicatorValuesMatch("domain", "a.com", "domain", "b.com")).toBe(false);
    expect(indicatorValuesMatch("ip", "1.2.3.4", "domain", "1.2.3.4")).toBe(false);
  });

  it("builds stable lookup keys", () => {
    expect(indicatorLookupKey("domain", "Example.COM")).toBe("domain:example.com");
    expect(indicatorLookupKey("domain", "example.com")).toBe("domain:example.com");
  });
});

describe("canonicalizeIndicator", () => {
  it("normalizes value on full indicator rows", () => {
    const row = canonicalizeIndicator({
      id: "ind_1",
      type: "domain",
      value: "Example.COM",
      state: "provisional",
      createdAt: "2026-01-01T00:00:00.000Z",
      submittedBy: "user",
      sensitivity: "TLP:AMBER",
      activityClass: "unknown",
      tags: [],
      threatGroupIds: [],
      campaignIds: [],
      internalObservation: false,
      isMassScanner: false,
    });
    expect(row.value).toBe("example.com");
  });
});

describe("canonicalizeNormalizedClaim", () => {
  it("normalizes claim value and associated IOC hints", () => {
    const claim = canonicalizeNormalizedClaim({
      externalId: "vt:1",
      indicatorType: "domain",
      indicatorValue: "Example.COM",
      claimType: "reputation_assertion",
      claimSummary: "test",
      sourceConfidence: 0.9,
      observedAt: "2026-01-01T00:00:00.000Z",
      assertedAt: "2026-01-01T00:00:00.000Z",
      signal: "supporting",
      hints: {
        associatedIndicators: [{ type: "ip", value: " 8.8.8.8 " }],
      },
    });
    expect(claim.indicatorValue).toBe("example.com");
    expect(claim.hints?.associatedIndicators?.[0].value).toBe("8.8.8.8");
  });
});

describe("canonicalizeWorkspaceObservation", () => {
  it("normalizes observation values and lookup keys", () => {
    const obs = canonicalizeWorkspaceObservation({
      externalId: "splunk:1",
      workspaceId: "ws_1",
      indicatorType: "domain",
      indicatorValue: "Example.COM",
      observed: true,
      encounterCount: 1,
      lastObservedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(obs.indicatorValue).toBe("example.com");
    expect(
      workspaceObservationLookupKey("ws_1", "int_1", "domain", "Example.COM")
    ).toBe(workspaceObservationLookupKey("ws_1", "int_1", "domain", "example.com"));
  });
});
