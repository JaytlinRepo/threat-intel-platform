import { beforeEach, describe, expect, it } from "vitest";
import { runWebSearch } from "@/lib/server/web-search";

describe("runWebSearch deterministic intent", () => {
  beforeEach(() => {
    // Avoid live RSS network in unit tests — article path is covered in threat-intel-rss.test.ts
    process.env.THREAT_INTEL_RSS_ENABLED = "0";
    delete process.env.TAVILY_API_KEY;
  });
  it("returns relation pivots for related-indicator queries", async () => {
    const response = await runWebSearch("61.62.156.169 related IP addresses IOC threat intelligence");
    expect(response.results.some((hit) => hit.url.includes("/relations"))).toBe(true);
    expect(response.results.some((hit) => hit.title.includes("Threat reports"))).toBe(true);
  });

  it("returns open-web search links for article-style queries", async () => {
    const response = await runWebSearch(
      "31.14.254.80 are there any documents or articles related to indicator? threat intelligence report"
    );
    expect(response.results.some((hit) => hit.url.includes("duckduckgo.com"))).toBe(true);
    expect(response.results.some((hit) => hit.url.includes("/relations"))).toBe(false);
    expect(response.results.some((hit) => hit.title.includes("AlienVault OTX"))).toBe(false);
  });

  it("returns CVE discovery links when vulnerability is asked without a CVE id", async () => {
    const response = await runWebSearch("61.62.156.169 CVE vulnerability exploit advisory");
    expect(response.results.some((hit) => hit.url.includes("nvd.nist.gov"))).toBe(true);
  });

  it("returns infrastructure links for ASN questions", async () => {
    const response = await runWebSearch("61.62.156.169 ASN whois hosting provider");
    expect(response.results.some((hit) => hit.url.includes("bgpview.io"))).toBe(true);
  });

  it("returns threat-actor intel portals for actor research queries", async () => {
    const response = await runWebSearch("Scattered Spider threat actor campaign IOC report");
    expect(response.results.some((hit) => hit.url.includes("attack.mitre.org"))).toBe(true);
    expect(response.results.some((hit) => hit.url.includes("otx.alienvault.com"))).toBe(true);
    expect(response.results[0]?.title).toContain("MITRE ATT&CK");
  });
});
