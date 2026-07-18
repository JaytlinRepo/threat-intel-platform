import { beforeEach, describe, expect, it } from "vitest";
import { clearWebSearchCache, runWebSearch, withWebSearchOrigin } from "@/lib/server/web-search";

describe("runWebSearch deterministic intent", () => {
  beforeEach(() => {
    // Avoid live RSS network in unit tests — article path is covered in threat-intel-rss.test.ts
    process.env.THREAT_INTEL_RSS_ENABLED = "0";
    delete process.env.TAVILY_API_KEY;
  });
  it("serves a repeated query from the result cache (same response object)", async () => {
    clearWebSearchCache();
    const query = "203.91.75.89 related IP addresses IOC threat intelligence";
    const first = await runWebSearch(query);
    const second = await runWebSearch(query);
    expect(second).toBe(first); // cache hit returns the stored object

    clearWebSearchCache();
    const third = await runWebSearch(query);
    expect(third).not.toBe(first); // recomputed after clear
    expect(third.results).toEqual(first.results); // same deterministic content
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

  it("returns CISA.gov advisory pages for CISA / recent-advisories asks", async () => {
    const response = await runWebSearch("CISA cybersecurity advisories recent alerts KEV");
    expect(response.results.every((hit) => hit.url.includes("cisa.gov"))).toBe(true);
    expect(response.results.some((hit) => hit.url.includes("cybersecurity-advisories"))).toBe(true);
    expect(response.results.some((hit) => hit.url.includes("duckduckgo.com"))).toBe(false);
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

  it("stamps deterministic article fallbacks with origin", async () => {
    const response = await runWebSearch(
      "mandiant m-trends articles and news coverage ransomware"
    );
    expect(response.results.length).toBeGreaterThan(0);
    expect(response.results.every((hit) => hit.origin === "deterministic")).toBe(true);
  });
});

describe("withWebSearchOrigin", () => {
  it("stamps feed_library origin without overwriting an existing stamp", () => {
    const stamped = withWebSearchOrigin(
      [
        {
          title: "Mandiant · M-Trends 2025",
          url: "https://www.mandiant.com/resources/blog/m-trends-2025",
          snippet: "From included feed",
        },
        {
          title: "Already tagged",
          url: "https://example.com/a",
          snippet: "x",
          origin: "tavily",
        },
      ],
      "feed_library"
    );
    expect(stamped[0]?.origin).toBe("feed_library");
    expect(stamped[1]?.origin).toBe("tavily");
  });
});
