import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  customFeedIdForUrl,
  discoverFeedsByPhrase,
  looksLikeDirectFeedUrl,
  parseFeedDiscoveryLinks,
  parseFeedUrlsFromText,
  probeFeedOrDiscover,
} from "@/lib/server/feed-discover";
import {
  resolveIncludedFeeds,
  scoreFeedLibraryCatalogMatch,
  searchFeedLibraryCatalog,
} from "@/lib/ide/feed-library-catalog";
import type { ThreatIntelRssFeed } from "@/lib/feeds/threat-intel-rss-feeds";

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

  it("finds feedish URLs in extracted markdown/text", () => {
    const text = `
      Read more on the [blog RSS](https://vendor.example/blog/feed/) page.
      Also https://other.example/atom.xml for updates.
    `;
    const feeds = parseFeedUrlsFromText(text, "https://vendor.example/");
    expect(feeds.map((feed) => feed.url)).toEqual([
      "https://vendor.example/blog/feed/",
      "https://other.example/atom.xml",
    ]);
  });

  it("builds stable custom feed ids from URL", () => {
    const a = customFeedIdForUrl("https://example.com/feed");
    const b = customFeedIdForUrl("https://example.com/feed");
    const c = customFeedIdForUrl("https://example.com/other");
    expect(a).toMatch(/^custom_[a-f0-9]{12}$/);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it("recognizes direct feed URL shapes", () => {
    expect(looksLikeDirectFeedUrl("https://www.bleepingcomputer.com/feed/")).toBe(true);
    expect(looksLikeDirectFeedUrl("https://example.com/rss.xml")).toBe(true);
    expect(looksLikeDirectFeedUrl("https://news.example.com/about")).toBe(false);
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

describe("feed discover via Tavily (no direct user-URL fetch)", () => {
  beforeEach(() => {
    vi.stubEnv("TAVILY_API_KEY", "tvly-test");
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("probes pages only through api.tavily.com extract", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          results: [
            {
              url: "https://news.example.com/",
              raw_content:
                'Subscribe via <link rel="alternate" type="application/rss+xml" title="News" href="/rss.xml" />',
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const result = await probeFeedOrDiscover("https://news.example.com/");
    expect(result.ok).toBe(true);
    if (!result.ok || result.mode !== "discovered") return;
    expect(result.candidates.some((feed) => feed.url === "https://news.example.com/rss.xml")).toBe(
      true
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const calledUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(calledUrl).toBe("https://api.tavily.com/extract");
  });

  it("refuses direct network contact for SSRF-looking hosts", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    const result = await probeFeedOrDiscover("http://127.0.0.1/feed.xml");
    expect(result.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts direct feed URLs via SSRF-safe fetch (not Tavily markdown)", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    const rss = `<?xml version="1.0"?>
      <rss version="2.0"><channel>
        <title>BleepingComputer</title>
        <item><title>Story</title><link>https://www.bleepingcomputer.com/a</link>
        <guid>https://www.bleepingcomputer.com/a</guid><description>x</description></item>
      </channel></rss>`;
    fetchMock.mockResolvedValueOnce(
      new Response(rss, {
        status: 200,
        headers: { "content-type": "application/rss+xml; charset=utf-8" },
      })
    );

    const result = await probeFeedOrDiscover("https://www.bleepingcomputer.com/feed/");
    expect(result.ok).toBe(true);
    if (!result.ok || result.mode !== "feed") return;
    expect(result.feed.label).toBe("BleepingComputer");
    expect(result.feed.url).toContain("bleepingcomputer.com/feed");
    expect(result.feed.tags).toContain("custom");

    const calledUrl = String(fetchMock.mock.calls[0]?.[0]);
    expect(calledUrl).toContain("bleepingcomputer.com/feed");
    expect(calledUrl).not.toBe("https://api.tavily.com/extract");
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
