import { describe, expect, it } from "vitest";
import {
  FEED_LIBRARY_CATALOG,
  findFeedLibraryEntry,
  resolveIncludedFeeds,
  searchFeedLibraryCatalog,
} from "@/lib/ide/feed-library-catalog";

describe("feed library catalog", () => {
  it("exposes a non-empty searchable catalog", () => {
    expect(FEED_LIBRARY_CATALOG.length).toBeGreaterThan(8);
  });

  it("search matches label and tags", () => {
    const krebs = searchFeedLibraryCatalog("krebs");
    expect(krebs.some((feed) => feed.id === "krebs")).toBe(true);

    const malware = searchFeedLibraryCatalog("malware");
    expect(malware.length).toBeGreaterThan(0);
  });

  it("empty query returns the full catalog", () => {
    expect(searchFeedLibraryCatalog("").length).toBe(FEED_LIBRARY_CATALOG.length);
  });

  it("resolveIncludedFeeds skips unknown ids", () => {
    const feeds = resolveIncludedFeeds(["krebs", "not-a-real-feed", "talos"]);
    expect(feeds.map((feed) => feed.id)).toEqual(["krebs", "talos"]);
    expect(findFeedLibraryEntry("talos")?.label).toContain("Talos");
  });

  it("resolveIncludedFeeds accepts custom feeds", () => {
    const custom = {
      id: "custom_1",
      label: "Pastable",
      url: "https://paste.example/feed.xml",
      tags: ["custom"],
    };
    expect(resolveIncludedFeeds(["custom_1"], [custom])[0]?.label).toBe("Pastable");
  });

  it("resolveIncludedFeeds drops unsafe custom feed URLs", () => {
    const custom = {
      id: "custom_local",
      label: "Local",
      url: "http://127.0.0.1/feed.xml",
      tags: ["custom"],
    };
    expect(resolveIncludedFeeds(["custom_local"], [custom])).toEqual([]);
  });
});
