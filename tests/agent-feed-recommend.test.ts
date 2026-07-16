import { describe, expect, it } from "vitest";
import {
  matchFeedRecommendationIntent,
  buildFeedRecommendationReply,
} from "@/lib/agent/feed-recommend";

describe("feed recommendation intent", () => {
  it("detects 'which/what feeds should I follow' asks", () => {
    expect(matchFeedRecommendationIntent("what feeds should I follow for ransomware")).toEqual({
      topic: "ransomware",
    });
    expect(matchFeedRecommendationIntent("recommend some feeds for APT29")).toEqual({
      topic: "APT29",
    });
    expect(matchFeedRecommendationIntent("which sources cover malware")?.topic).toBe("malware");
    expect(matchFeedRecommendationIntent("what feeds should I add?")).toEqual({ topic: "" });
  });

  it("does NOT fire on feed-browse (that's a read, handled by web_search)", () => {
    expect(matchFeedRecommendationIntent("what's new in my feeds")).toBeNull();
    expect(matchFeedRecommendationIntent("latest articles from my feeds")).toBeNull();
  });

  it("does NOT fire on unrelated questions", () => {
    expect(matchFeedRecommendationIntent("what is the reputation of 8.8.8.8")).toBeNull();
    expect(matchFeedRecommendationIntent("tell me about this domain")).toBeNull();
  });
});

describe("feed recommendation reply", () => {
  it("recommends catalog feeds and points to the Feed library", () => {
    // Empty topic → a general starter set from the full catalog (guaranteed hits).
    const reply = buildFeedRecommendationReply("");
    expect(reply).toMatch(/Feed library/);
    // At least one bulleted feed with a hostname.
    expect(reply).toMatch(/- \*\*.+\*\* — [a-z0-9.-]+\.[a-z]{2,}/i);
  });

  it("matches a topic present in the catalog (cisa)", () => {
    const reply = buildFeedRecommendationReply("cisa");
    expect(reply).toMatch(/- \*\*CISA/i);
  });

  it("falls back to general feeds (not a dead end) for an untagged topic", () => {
    const reply = buildFeedRecommendationReply("zzzznotarealtopic");
    expect(reply).toMatch(/general threat-intel feeds/i);
    expect(reply).toMatch(/- \*\*.+\*\* — [a-z0-9.-]+\.[a-z]{2,}/i);
  });
});
