import { describe, expect, it } from "vitest";
import { buildIndicatorTraits, countryFlagEmoji } from "@/lib/indicator-traits";

describe("indicator traits", () => {
  it("renders flag emoji from ISO country code", () => {
    expect(countryFlagEmoji("RU")).toBe("🇷🇺");
    expect(countryFlagEmoji("US")).toBe("🇺🇸");
  });

  it("merges VirusTotal and AbuseIPDB into deduplicated traits", () => {
    const traits = buildIndicatorTraits({
      indicatorType: "ip",
      virustotalContext: {
        metadata: {
          entityType: "ip_address",
          country: "RU",
          continent: "EU",
          asn: 208677,
          asOwner: "Cloud.ru",
          network: "45.155.204.0/23",
        },
        peers: [],
      },
      abuseipdbContext: {
        abuseConfidenceScore: 0,
        totalReports: 0,
        countryCode: "RU",
        countryName: "Russia",
        domain: "cloud.ru",
        usageType: "Data Center/Web Hosting/Transit",
        categorySummary: [],
        reports: [],
      },
    });

    const labels = traits.map((t) => t.id);
    expect(labels).toContain("country");
    expect(labels).toContain("asn");
    expect(labels).toContain("network");
    expect(labels).toContain("ptr");
    expect(labels).toContain("usage");

    const country = traits.find((t) => t.id === "country");
    expect(country?.countryCode).toBe("RU");
    expect(country?.value).toBe("Russia · RU");

    const asn = traits.find((t) => t.id === "asn");
    expect(asn?.value).toContain("AS208677");
    expect(asn?.value).toContain("Cloud.ru");
  });

  it("parses traits from VirusTotal metadata summary when structured metadata is absent", () => {
    const traits = buildIndicatorTraits({
      indicatorType: "ip",
      virustotalContext: {
        metadataSummary:
          "RU (EU) · AS208677 Cloud.ru · 45.155.204.0/23 · community score 0",
        peers: [],
      },
      abuseipdbContext: null,
    });

    expect(traits.some((t) => t.id === "country" && t.countryCode === "RU")).toBe(true);
    expect(traits.find((t) => t.id === "country")?.value).toBe("Russia · RU");
    expect(traits.some((t) => t.id === "asn")).toBe(true);
    expect(traits.some((t) => t.id === "network")).toBe(true);
  });
});
