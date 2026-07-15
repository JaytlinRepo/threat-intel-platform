import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearThreatIntelRssCache,
  matchThreatIntelRssItems,
  parseThreatIntelRssXml,
  scoreThreatIntelRssItem,
  searchThreatIntelRss,
  tokenizeThreatIntelRssQuery,
} from "@/lib/server/threat-intel-rss";
import { runWebSearch } from "@/lib/server/web-search";

const FIXTURE_FEED = {
  id: "fixture",
  label: "Fixture Intel",
  url: "https://example.test/feed.xml",
};

const FIXTURE_XML = `<?xml version="1.0"?>
<rss version="2.0">
  <channel>
    <title>Fixture</title>
    <item>
      <title>Analysis of ransomware campaign targeting finance</title>
      <link>https://example.test/articles/ransomware-finance</link>
      <description>Researchers describe ransomware and finance sector targeting.</description>
      <pubDate>Wed, 08 Jul 2026 12:00:00 GMT</pubDate>
    </item>
    <item>
      <title>Internet background noise and scanner activity</title>
      <link>https://example.test/articles/scanner-noise</link>
      <description>Mass scanning vs targeted activity — Infrawatch style noise.</description>
    </item>
    <item>
      <title>CVE-2024-1234 exploitation observed</title>
      <link>https://example.test/articles/cve-2024-1234</link>
      <description>Active exploitation of CVE-2024-1234 in the wild.</description>
    </item>
  </channel>
</rss>`;

afterEach(() => {
  clearThreatIntelRssCache();
  vi.unstubAllGlobals();
  delete process.env.THREAT_INTEL_RSS_ENABLED;
  delete process.env.TAVILY_API_KEY;
});

describe("parseThreatIntelRssXml", () => {
  it("extracts RSS item title, link, and summary", () => {
    const items = parseThreatIntelRssXml(FIXTURE_XML, FIXTURE_FEED);
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({
      feedLabel: "Fixture Intel",
      title: "Analysis of ransomware campaign targeting finance",
      url: "https://example.test/articles/ransomware-finance",
    });
    expect(items[0]?.summary).toContain("ransomware");
  });
});

describe("matchThreatIntelRssItems", () => {
  it("scores topical tokens and returns Feed · headline titles", () => {
    const items = parseThreatIntelRssXml(FIXTURE_XML, FIXTURE_FEED);
    const hits = matchThreatIntelRssItems(
      items,
      "documents or articles ransomware finance threat intelligence report"
    );
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]?.title).toContain("Fixture Intel ·");
    expect(hits[0]?.title).toContain("ransomware");
    expect(hits[0]?.url).toContain("ransomware-finance");
  });

  it("boosts exact CVE matches", () => {
    const items = parseThreatIntelRssXml(FIXTURE_XML, FIXTURE_FEED);
    const { tokens, iocs } = tokenizeThreatIntelRssQuery("CVE-2024-1234 exploitation");
    const scored = items.map((item) => ({
      item,
      score: scoreThreatIntelRssItem(item, tokens, iocs),
    }));
    const top = scored.sort((a, b) => b.score - a.score)[0];
    expect(top?.item.url).toContain("cve-2024-1234");
    expect(top?.score).toBeGreaterThanOrEqual(8);
  });

  it("browses a named feed even when headlines omit the vendor name", () => {
    const mandiantFeed = { id: "mandiant", label: "Mandiant", url: "https://example.test/m.xml" };
    const xml = `<?xml version="1.0"?>
<rss version="2.0"><channel>
  <item>
    <title>UNC3944 ransomware trends in retail</title>
    <link>https://example.test/m1</link>
    <description>Campaign reporting without the vendor name in the title.</description>
    <pubDate>Wed, 08 Jul 2026 12:00:00 GMT</pubDate>
  </item>
  <item>
    <title>APT29 cloud mailbox abuse</title>
    <link>https://example.test/m2</link>
    <description>Mailbox compromise tradecraft.</description>
    <pubDate>Tue, 07 Jul 2026 12:00:00 GMT</pubDate>
  </item>
</channel></rss>`;
    const items = parseThreatIntelRssXml(xml, mandiantFeed);
    const hits = matchThreatIntelRssItems(items, "pull 10 articles for me from mandiant feed");
    expect(hits).toHaveLength(2);
    expect(hits[0]?.url).toContain("m1");
    expect(hits.every((hit) => hit.title.startsWith("Mandiant ·"))).toBe(true);
  });
});

describe("searchThreatIntelRss", () => {
  it("uses mocked fetch and caches results", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(FIXTURE_XML, {
          status: 200,
          headers: { "Content-Type": "application/rss+xml" },
        })
    );

    const first = await searchThreatIntelRss("ransomware finance campaign articles", {
      fetchImpl: fetchMock as unknown as typeof fetch,
      feeds: [FIXTURE_FEED],
    });
    const second = await searchThreatIntelRss("ransomware finance campaign articles", {
      fetchImpl: fetchMock as unknown as typeof fetch,
      feeds: [FIXTURE_FEED],
    });

    expect(first[0]?.title).toContain("Fixture Intel ·");
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("respects the kill switch", async () => {
    process.env.THREAT_INTEL_RSS_ENABLED = "0";
    const fetchMock = vi.fn();
    const hits = await searchThreatIntelRss("ransomware articles", {
      fetchImpl: fetchMock as unknown as typeof fetch,
      feeds: [FIXTURE_FEED],
    });
    expect(hits).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("swallows per-feed failures", async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error("network down");
    });
    const hits = await searchThreatIntelRss("ransomware articles", {
      fetchImpl: fetchMock as unknown as typeof fetch,
      feeds: [FIXTURE_FEED],
    });
    expect(hits).toEqual([]);
  });
});

describe("runWebSearch with RSS", () => {
  it("merges curated RSS article citations ahead of portal fallbacks", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(FIXTURE_XML, { status: 200 }))
    );

    const response = await runWebSearch(
      "are there any documents or articles related to ransomware finance threat intelligence report"
    );

    expect(response.results.some((hit) => hit.url.includes("ransomware-finance"))).toBe(true);
    expect(response.results[0]?.title).toMatch(/·/);
    expect(response.provider === "rss" || response.provider === "hybrid").toBe(true);
  });

  it("does not return related-IOC portals for documents-or-articles on an IP", async () => {
    process.env.THREAT_INTEL_RSS_ENABLED = "0";
    const response = await runWebSearch(
      "31.14.254.80 are there any documents or articles related to indicator? threat intelligence report"
    );
    expect(response.results.some((hit) => hit.url.includes("/relations"))).toBe(false);
    expect(response.results.some((hit) => hit.url.includes("duckduckgo.com"))).toBe(true);
  });

  it("scopes named-feed browse to user library only — not platform builtins", async () => {
    const mandiantXml = `<?xml version="1.0"?>
<rss version="2.0"><channel>
  <item>
    <title>Frontline threat trends 2025</title>
    <link>https://www.mandiant.com/resources/blog/frontline-2025</link>
    <description>Annual frontline observations.</description>
    <pubDate>Wed, 08 Jul 2026 12:00:00 GMT</pubDate>
  </item>
  <item>
    <title>UNC group infrastructure reuse</title>
    <link>https://www.mandiant.com/resources/blog/unc-infra</link>
    <description>Infrastructure patterns.</description>
    <pubDate>Tue, 07 Jul 2026 12:00:00 GMT</pubDate>
  </item>
</channel></rss>`;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(mandiantXml, { status: 200 }))
    );
    process.env.TAVILY_API_KEY = "tvly-test";

    const response = await runWebSearch("pull 10 articles for me from mandiant feed", {
      rssSource: "user_library",
      extraRssFeeds: [
        {
          id: "mandiant",
          label: "Mandiant",
          url: "https://cloudblog.withgoogle.com/topics/threat-intelligence/rss/",
        },
      ],
    });

    expect(response.results.length).toBeGreaterThanOrEqual(2);
    expect(response.results.every((hit) => hit.origin === "feed_library")).toBe(true);
    expect(response.results.every((hit) => hit.title.startsWith("Mandiant ·"))).toBe(true);
    expect(response.results.some((hit) => hit.url.includes("mandiant.com/resources/blog"))).toBe(
      true
    );
  });
});
