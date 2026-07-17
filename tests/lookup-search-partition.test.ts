import { describe, expect, it } from "vitest";
import { partitionLookupSegments } from "@/lib/ide/lookup-search-input";

describe("partitionLookupSegments", () => {
  it("separates CVE ids from indicator values", () => {
    expect(
      partitionLookupSegments([
        "CVE-2021-44228",
        "203.0.113.50",
        "cve-2023-23397",
        "evil.example.com",
      ])
    ).toEqual({
      cveIds: ["CVE-2021-44228", "CVE-2023-23397"],
      malwareQueries: [],
      indicatorValues: ["203.0.113.50", "evil.example.com"],
    });
  });

  it("dedupes CVE ids case-insensitively", () => {
    expect(partitionLookupSegments(["CVE-2021-44228", "cve-2021-44228"])).toEqual({
      cveIds: ["CVE-2021-44228"],
      malwareQueries: [],
      indicatorValues: [],
    });
  });

  it("returns only indicators when no CVEs are present", () => {
    expect(partitionLookupSegments(["1.1.1.1", "8.8.8.8"])).toEqual({
      cveIds: [],
      malwareQueries: [],
      indicatorValues: ["1.1.1.1", "8.8.8.8"],
    });
  });

  it("splits out malware-family candidates (multi-word or bare name, no dot)", () => {
    expect(
      partitionLookupSegments(["Cobalt Strike", "mirai", "8.8.8.8", "evil.example.com"])
    ).toEqual({
      cveIds: [],
      malwareQueries: ["Cobalt Strike", "mirai"],
      indicatorValues: ["8.8.8.8", "evil.example.com"],
    });
  });
});
