/**
 * Per-user Feed library state, stored as a sentinel LookupMcpServer row
 * (toolsJson holds included feed ids + custom pasted feeds). Not an MCP
 * endpoint — filtered out of MCP tool loading and the custom-MCP account list.
 */

import type { Prisma } from "@prisma/client";
import { isUnsafeArticleUrl } from "@/lib/agent/article-link";
import { prisma } from "@/lib/db/client";
import type { ThreatIntelRssFeed } from "@/lib/feeds/threat-intel-rss-feeds";

export const FEED_LIBRARY_SENTINEL_URL = "intellescope://feed-library";

const MAX_INCLUDED = 40;
const MAX_CUSTOM = 20;

export type FeedLibraryState = {
  connected: boolean;
  includedFeedIds: string[];
  customFeeds: ThreatIntelRssFeed[];
};

type FeedLibraryToolsJson = {
  __kind: "feed_library";
  includedFeedIds: string[];
  customFeeds?: ThreatIntelRssFeed[];
};

function parseCustomFeeds(value: unknown): ThreatIntelRssFeed[] {
  if (!Array.isArray(value)) return [];
  const out: ThreatIntelRssFeed[] = [];
  const seen = new Set<string>();
  for (const row of value) {
    if (!row || typeof row !== "object" || Array.isArray(row)) continue;
    const feed = row as Partial<ThreatIntelRssFeed>;
    if (typeof feed.id !== "string" || typeof feed.url !== "string" || typeof feed.label !== "string") {
      continue;
    }
    const id = feed.id.trim();
    const url = feed.url.trim();
    const label = feed.label.trim();
    if (!id || !url || !label || seen.has(id) || seen.has(url)) continue;
    if (!/^https?:\/\//i.test(url) || isUnsafeArticleUrl(url)) continue;
    seen.add(id);
    seen.add(url);
    out.push({
      id,
      label: label.slice(0, 80),
      url,
      tags: Array.isArray(feed.tags)
        ? feed.tags.filter((tag): tag is string => typeof tag === "string").slice(0, 6)
        : ["custom"],
    });
    if (out.length >= MAX_CUSTOM) break;
  }
  return out;
}

function parseToolsJson(value: unknown): Pick<FeedLibraryState, "includedFeedIds" | "customFeeds"> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { includedFeedIds: [], customFeeds: [] };
  }
  const row = value as FeedLibraryToolsJson;
  if (row.__kind !== "feed_library") {
    return { includedFeedIds: [], customFeeds: [] };
  }
  const includedFeedIds = Array.isArray(row.includedFeedIds)
    ? row.includedFeedIds.filter((id): id is string => typeof id === "string").slice(0, MAX_INCLUDED)
    : [];
  return {
    includedFeedIds,
    customFeeds: parseCustomFeeds(row.customFeeds),
  };
}

function serializeToolsJson(
  includedFeedIds: string[],
  customFeeds: ThreatIntelRssFeed[]
): Prisma.InputJsonValue {
  return {
    __kind: "feed_library",
    includedFeedIds: includedFeedIds.slice(0, MAX_INCLUDED),
    customFeeds: customFeeds.slice(0, MAX_CUSTOM),
  } as unknown as Prisma.InputJsonValue;
}

export function isFeedLibrarySentinelUrl(url: string): boolean {
  return url === FEED_LIBRARY_SENTINEL_URL;
}

export async function getFeedLibraryState(
  tenantId: string,
  userId: string
): Promise<FeedLibraryState> {
  const row = await prisma.lookupMcpServer.findFirst({
    where: { tenantId, userId, url: FEED_LIBRARY_SENTINEL_URL },
  });
  if (!row) return { connected: false, includedFeedIds: [], customFeeds: [] };
  const parsed = parseToolsJson(row.toolsJson);
  return {
    connected: true,
    includedFeedIds: parsed.includedFeedIds,
    customFeeds: parsed.customFeeds,
  };
}

export async function connectFeedLibrary(tenantId: string, userId: string): Promise<void> {
  const existing = await prisma.lookupMcpServer.findFirst({
    where: { tenantId, userId, url: FEED_LIBRARY_SENTINEL_URL },
  });
  if (existing) return;

  await prisma.lookupMcpServer.create({
    data: {
      tenantId,
      userId,
      name: "Feed library",
      url: FEED_LIBRARY_SENTINEL_URL,
      authHeaderName: null,
      authCiphertext: null,
      toolsJson: serializeToolsJson([], []),
      enabled: true,
    },
  });
}

export async function disconnectFeedLibrary(tenantId: string, userId: string): Promise<void> {
  await prisma.lookupMcpServer.deleteMany({
    where: { tenantId, userId, url: FEED_LIBRARY_SENTINEL_URL },
  });
}

type FeedLibraryMutator = (
  current: Pick<FeedLibraryState, "includedFeedIds" | "customFeeds">
) => { includedFeedIds: string[]; customFeeds: ThreatIntelRssFeed[] };

/**
 * Atomic read-modify-write of the feed-library row, so concurrent edits from
 * the same user can't lose updates (last-write-wins). Returns disconnected
 * state when the row is absent; the mutator only runs when connected, and any
 * error it throws (e.g. custom-feed cap) rolls the transaction back.
 */
async function mutateFeedLibrary(
  tenantId: string,
  userId: string,
  mutate: FeedLibraryMutator
): Promise<FeedLibraryState> {
  return prisma.$transaction(async (tx) => {
    const row = await tx.lookupMcpServer.findFirst({
      where: { tenantId, userId, url: FEED_LIBRARY_SENTINEL_URL },
    });
    if (!row) return { connected: false, includedFeedIds: [], customFeeds: [] };

    const next = mutate(parseToolsJson(row.toolsJson));
    const includedFeedIds = [
      ...new Set(next.includedFeedIds.map((id) => id.trim()).filter(Boolean)),
    ].slice(0, MAX_INCLUDED);
    const customFeeds = parseCustomFeeds(next.customFeeds);

    await tx.lookupMcpServer.update({
      where: { id: row.id },
      data: { toolsJson: serializeToolsJson(includedFeedIds, customFeeds) },
    });
    return { connected: true, includedFeedIds, customFeeds };
  });
}

export async function setFeedLibraryState(
  tenantId: string,
  userId: string,
  input: { includedFeedIds: string[]; customFeeds: ThreatIntelRssFeed[] }
): Promise<FeedLibraryState> {
  return mutateFeedLibrary(tenantId, userId, () => ({
    includedFeedIds: input.includedFeedIds,
    customFeeds: input.customFeeds,
  }));
}

/** @deprecated Prefer setFeedLibraryState when custom feeds matter. */
export async function setFeedLibraryIncludedIds(
  tenantId: string,
  userId: string,
  includedFeedIds: string[]
): Promise<FeedLibraryState> {
  return mutateFeedLibrary(tenantId, userId, (current) => ({
    includedFeedIds,
    customFeeds: current.customFeeds,
  }));
}

export async function toggleFeedLibraryInclusion(
  tenantId: string,
  userId: string,
  feedId: string,
  include: boolean
): Promise<FeedLibraryState> {
  return mutateFeedLibrary(tenantId, userId, (current) => ({
    includedFeedIds: include
      ? [...new Set([...current.includedFeedIds, feedId])]
      : current.includedFeedIds.filter((id) => id !== feedId),
    customFeeds: current.customFeeds,
  }));
}

export async function addCustomFeedToLibrary(
  tenantId: string,
  userId: string,
  feed: ThreatIntelRssFeed,
  options?: { include?: boolean }
): Promise<FeedLibraryState> {
  if (isUnsafeArticleUrl(feed.url)) {
    throw new Error("That URL is not allowed.");
  }
  const include = options?.include !== false;
  return mutateFeedLibrary(tenantId, userId, (current) => {
    const withoutDupes = current.customFeeds.filter(
      (existing) => existing.id !== feed.id && existing.url !== feed.url
    );
    if (withoutDupes.length >= MAX_CUSTOM) {
      throw new Error(`You can save up to ${MAX_CUSTOM} custom feeds.`);
    }
    return {
      includedFeedIds: include
        ? [...new Set([...current.includedFeedIds, feed.id])]
        : current.includedFeedIds,
      customFeeds: [
        ...withoutDupes,
        { ...feed, tags: feed.tags?.length ? feed.tags : ["custom"] },
      ],
    };
  });
}

export async function removeCustomFeedFromLibrary(
  tenantId: string,
  userId: string,
  feedId: string
): Promise<FeedLibraryState> {
  return mutateFeedLibrary(tenantId, userId, (current) => ({
    includedFeedIds: current.includedFeedIds.filter((id) => id !== feedId),
    customFeeds: current.customFeeds.filter((feed) => feed.id !== feedId),
  }));
}
