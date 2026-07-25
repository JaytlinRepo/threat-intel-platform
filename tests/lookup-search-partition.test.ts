import { describe, expect, it } from "vitest";
import {
  classifyLookupQuery,
  partitionLookupSegments,
} from "@/lib/ide/lookup-search-input";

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
      threatActorQueries: [],
      malwareQueries: [],
      indicatorValues: ["203.0.113.50", "evil.example.com"],
    });
  });

  it("dedupes CVE ids case-insensitively", () => {
    expect(partitionLookupSegments(["CVE-2021-44228", "cve-2021-44228"])).toEqual({
      cveIds: ["CVE-2021-44228"],
      threatActorQueries: [],
      malwareQueries: [],
      indicatorValues: [],
    });
  });

  it("returns only indicators when no CVEs are present", () => {
    expect(partitionLookupSegments(["1.1.1.1", "8.8.8.8"])).toEqual({
      cveIds: [],
      threatActorQueries: [],
      malwareQueries: [],
      indicatorValues: ["1.1.1.1", "8.8.8.8"],
    });
  });

  it("splits out malware-family candidates (multi-word or bare name, no dot)", () => {
    expect(
      partitionLookupSegments(["Cobalt Strike", "mirai", "8.8.8.8", "evil.example.com"])
    ).toEqual({
      cveIds: [],
      threatActorQueries: [],
      malwareQueries: ["Cobalt Strike", "mirai"],
      indicatorValues: ["8.8.8.8", "evil.example.com"],
    });
  });

  it("routes actor designators to threatActorQueries before the malware heuristic", () => {
    expect(
      partitionLookupSegments(["APT29", "FIN7", "G0016", "Cobalt Strike", "1.1.1.1"])
    ).toEqual({
      cveIds: [],
      threatActorQueries: ["APT29", "FIN7", "G0016"],
      malwareQueries: ["Cobalt Strike"],
      indicatorValues: ["1.1.1.1"],
    });
  });
});

describe("classifyLookupQuery", () => {
  it("classifies a single query by the shared detection precedence", () => {
    expect(classifyLookupQuery("CVE-2021-44228")).toBe("cve");
    expect(classifyLookupQuery("APT29")).toBe("actor");
    expect(classifyLookupQuery("G0016")).toBe("actor");
    expect(classifyLookupQuery("Cobalt Strike")).toBe("malware");
    expect(classifyLookupQuery("1.2.3.4")).toBe("indicator");
    expect(classifyLookupQuery("evil.example.com")).toBe("indicator");
  });

  it("reports empty for blank input and mixed for multiple buckets", () => {
    expect(classifyLookupQuery("")).toBe("empty");
    expect(classifyLookupQuery("   ")).toBe("empty");
    expect(classifyLookupQuery("APT29, 1.2.3.4")).toBe("mixed");
    expect(classifyLookupQuery("1.2.3.4, 8.8.8.8")).toBe("indicator");
  });
});
