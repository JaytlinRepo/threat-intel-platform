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
      indicatorValues: ["203.0.113.50", "evil.example.com"],
    });
  });

  it("dedupes CVE ids case-insensitively", () => {
    expect(partitionLookupSegments(["CVE-2021-44228", "cve-2021-44228"])).toEqual({
      cveIds: ["CVE-2021-44228"],
      indicatorValues: [],
    });
  });

  it("returns only indicators when no CVEs are present", () => {
    expect(partitionLookupSegments(["1.1.1.1", "8.8.8.8"])).toEqual({
      cveIds: [],
      indicatorValues: ["1.1.1.1", "8.8.8.8"],
    });
  });
});
