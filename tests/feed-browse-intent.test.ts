// The agent's deterministic "should I use the feeds, and which ones" logic.
// This is what makes the agent reach for the Feed library instead of open web
// when the user asks to browse their feeds.

import { describe, expect, it } from "vitest";
import {
  isFeedBrowseIntent,
  parseRequestedArticleCount,
  matchFeedsMentionedInQuery,
} from "@/lib/server/threat-intel-rss";

describe("isFeedBrowseIntent — agent knows when to browse feeds", () => {
  it("fires on feed-browse phrasings", () => {
    for (const q of [
      "pull the latest from my feeds",
      "recent articles about ransomware",
      "what's new in my feeds on Volt Typhoon",
      "any blog posts from Mandiant",
      "show me news on CVE-2024-3400",
      "what does record future feed have on this",
    ]) {
      expect(isFeedBrowseIntent(q), q).toBe(true);
    }
  });

  it("does NOT fire on indicator triage / explain questions", () => {
    for (const q of ["is 69.5.169.131 malicious", "explain this to me", "what does the score mean"]) {
      expect(isFeedBrowseIntent(q), q).toBe(false);
    }
  });
});

describe("parseRequestedArticleCount — agent honors 'give me N articles'", () => {
  it("extracts a requested count", () => {
    expect(parseRequestedArticleCount("give me 3 articles on APT29")).toBe(3);
    expect(parseRequestedArticleCount("show 5 posts from my feeds")).toBe(5);
  });

  it("returns null when no count is asked for", () => {
    expect(parseRequestedArticleCount("latest from my feeds")).toBeNull();
  });

  it("caps an unreasonable request", () => {
    const n = parseRequestedArticleCount("give me 99 articles");
    expect(typeof n).toBe("number");
    expect(n!).toBeGreaterThan(0);
    expect(n!).toBeLessThanOrEqual(99); // clamped to MAX_BROWSE_RESULTS
  });
});

describe("matchFeedsMentionedInQuery — agent picks the named feed", () => {
  const feeds = [
    { id: "mandiant", label: "Mandiant" },
    { id: "cisa_advisories", label: "CISA Advisories" },
    { id: "unit42", label: "Unit 42" },
    { id: "recorded_future", label: "Recorded Future" },
  ];

  it("resolves a feed named in the query", () => {
    expect(matchFeedsMentionedInQuery("pull the latest from the mandiant feed", feeds)).toEqual([
      "mandiant",
    ]);
    expect(matchFeedsMentionedInQuery("recent cisa advisories", feeds)).toEqual([
      "cisa_advisories",
    ]);
  });

  it("resolves Recorded Future typos / shorthand", () => {
    expect(matchFeedsMentionedInQuery("what does record future feed have on this", feeds)).toEqual([
      "recorded_future",
    ]);
    expect(matchFeedsMentionedInQuery("anything from recorded future?", feeds)).toEqual([
      "recorded_future",
    ]);
  });

  it("returns nothing when no feed is named", () => {
    expect(matchFeedsMentionedInQuery("latest ransomware news", feeds)).toEqual([]);
  });
});
