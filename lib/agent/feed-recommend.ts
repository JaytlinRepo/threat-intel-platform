/**
 * Feed recommendation — when the analyst asks which sources to follow for a
 * topic ("what feeds should I add for ransomware?"), the agent recommends the
 * right entries from the curated Feed library catalog. Deterministic and pure —
 * no network — so it's reliable on the Lookup surface. Reading/summarizing the
 * feeds is a separate path (feed-browse → web_search, which blends subscribed
 * feeds server-side).
 */

import { searchFeedLibraryCatalog } from "@/lib/ide/feed-library-catalog";
import { isFeedBrowseRequest } from "@/lib/agent/tools/web-search";
import { indicatorHost } from "@/lib/special-use-classification";

function feedHost(url: string): string {
  const host = indicatorHost("url", url);
  if (!host) return url;
  return host.replace(/^www\./, "");
}

function extractFeedTopic(question: string): string {
  const m = question.match(
    /\b(?:for|about|on|cover(?:ing|s)?|around|regarding|re)\s+(.+?)(?:[.?!]|$)/i
  );
  const raw = m?.[1] ?? "";
  return raw
    .replace(/\b(threats?|intel(?:ligence)?|news|feeds?|sources?|please|thanks?)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Detect "which/what feeds should I follow/add for X" style asks. Excludes
 *  feed-browse ("what's new in my feeds"), which is a read, not a recommendation. */
export function matchFeedRecommendationIntent(question: string): { topic: string } | null {
  const q = question.toLowerCase();
  if (!/\b(feeds?|sources?)\b/.test(q)) return null;
  if (isFeedBrowseRequest(question)) return null;

  const wantsReco =
    /\b(recommend|suggest|which|best|top|good)\b[^.?!]*\b(feeds?|sources?)\b/.test(q) ||
    /\b(feeds?|sources?)\b[^.?!]*\b(should i|to)\s+(follow|add|subscribe|track|watch|use|read)\b/.test(
      q
    ) ||
    /\bwhat\s+(feeds?|sources?)\b[^.?!]*\b(should|to|do you|would you|cover|for)\b/.test(q) ||
    /\b(follow|add|subscribe to|track|watch)\b[^.?!]*\b(feeds?|sources?)\b/.test(q);
  if (!wantsReco) return null;

  return { topic: extractFeedTopic(question) };
}

export function buildFeedRecommendationReply(topic: string): string {
  const topicMatches = topic ? searchFeedLibraryCatalog(topic).slice(0, 4) : [];
  // No feed tagged for this exact topic → recommend strong general threat-intel
  // feeds that cover most topics, rather than a dead end.
  const general = topic ? topicMatches.length === 0 : true;
  const matches = general ? searchFeedLibraryCatalog("").slice(0, 4) : topicMatches;

  if (matches.length === 0) {
    return `You can add any RSS URL in the **Feed library** (in the sidebar), and I'll blend it into your searches and citations.`;
  }

  const lines = matches.map((feed) => {
    const tags = feed.tags?.length ? ` · ${feed.tags.slice(0, 2).join(", ")}` : "";
    return `- **${feed.label}** — ${feedHost(feed.url)}${tags}`;
  });
  const lead =
    general && topic
      ? `I don't have a feed tagged specifically for **${topic}**, but these general threat-intel feeds cover it well:`
      : topic
        ? `For **${topic}**, these feeds in the library cover it well:`
        : `A solid starting set of feeds from the library:`;

  return `${lead}\n\n${lines.join(
    "\n"
  )}\n\nAdd them in the **Feed library** (sidebar) and I'll pull their articles into your searches and citations.`;
}
