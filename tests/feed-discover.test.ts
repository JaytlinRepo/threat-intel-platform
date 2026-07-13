import { describe, expect, it } from "vitest";
import {
  customFeedIdForUrl,
  discoverFeedsByPhrase,
  parseFeedDiscoveryLinks,
} from "@/lib/server/feed-discover";
import {
  resolveIncludedFeeds,
  scoreFeedLibraryCatalogMatch,
  searchFeedLibraryCatalog,
} from "@/lib/ide/feed-library-catalog";
import type { ThreatIntelRssFeed } from "@/lib/server/threat-intel-rss";

describe("feed discover", () => {
  it("parses alternate RSS/Atom link tags from HTML", () => {
    const html = `
      <html><head>
        <link rel="alternate" type="application/rss+xml" title="Blog RSS" href="/feed.xml" />
        <link rel="alternate" type="application/atom+xml" title="Atom" href="https://example.com/atom.xml" />
        <link rel="stylesheet" href="/app.css" />
      </head></html>
    `;
    const feeds = parseFeedDiscoveryLinks(html, "https://news.example.com/about");
    expect(feeds).toHaveLength(2);
    expect(feeds[0]?.url).toBe("https://news.example.com/feed.xml");
    expect(feeds[0]?.label).toBe("Blog RSS");
    expect(feeds[0]?.tags).toContain("custom");
    expect(feeds[1]?.url).toBe("https://example.com/atom.xml");
  });

  it("builds stable custom feed ids from URL", () => {
    const a = customFeedIdForUrl("https://example.com/feed");
    const b = customFeedIdForUrl("https://example.com/feed");
    const c = customFeedIdForUrl("https://example.com/other");
    expect(a).toMatch(/^custom_[a-f0-9]{12}$/);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it("discovers catalog feeds from a key phrase without live search", async () => {
    const previous = process.env.TAVILY_API_KEY;
    delete process.env.TAVILY_API_KEY;
    const catalog: ThreatIntelRssFeed[] = [
      {
        id: "unit42",
        label: "Unit 42",
        url: "https://unit42.paloaltonetworks.com/feed/",
        tags: ["vendor", "malware", "apt"],
      },
      {
        id: "krebs",
        label: "Krebs on Security",
        url: "https://krebsonsecurity.com/feed/",
        tags: ["blog", "investigative"],
      },
    ];
    try {
      const result = await discoverFeedsByPhrase("malware apt blogs", { catalogFeeds: catalog });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.candidates.some((feed) => feed.id === "unit42")).toBe(true);
      expect(result.candidates.every((feed) => feed.source === "catalog")).toBe(true);
      expect(result.liveSearchUsed).toBe(false);
    } finally {
      if (previous === undefined) delete process.env.TAVILY_API_KEY;
      else process.env.TAVILY_API_KEY = previous;
    }
  });
});

describe("feed library custom resolve", () => {
  it("resolves custom feeds alongside catalog entries", () => {
    const custom = {
      id: "custom_abc",
      label: "My Blog",
      url: "https://example.com/rss.xml",
      tags: ["custom"],
    };
    const feeds = resolveIncludedFeeds(["krebs", "custom_abc", "missing"], [custom]);
    expect(feeds.map((feed) => feed.id)).toEqual(["krebs", "custom_abc"]);
  });

  it("search includes custom feeds", () => {
    const custom = {
      id: "custom_xyz",
      label: "Sector Watch",
      url: "https://sector.example/feed",
      tags: ["custom"],
    };
    const hits = searchFeedLibraryCatalog("sector", [custom]);
    expect(hits.some((feed) => feed.id === "custom_xyz")).toBe(true);
  });

  it("scores multi-token phrases against catalog tags", () => {
    const feed = {
      id: "talos",
      label: "Cisco Talos",
      url: "https://blog.talosintelligence.com/rss/",
      tags: ["vendor", "malware"],
    };
    expect(scoreFeedLibraryCatalogMatch(feed, "malware vendor")).toBeGreaterThan(0);
    expect(scoreFeedLibraryCatalogMatch(feed, "gardening")).toBe(0);
  });
});
