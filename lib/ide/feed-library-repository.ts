/**
 * Per-user Feed library state, stored as a sentinel LookupMcpServer row
 * (toolsJson holds included feed ids + custom pasted feeds). Not an MCP
 * endpoint — filtered out of MCP tool loading and the custom-MCP account list.
 */

import type { Prisma } from "@prisma/client";
import { isUnsafeArticleUrl } from "@/lib/agent/article-link";
import { prisma } from "@/lib/db/client";
import type { ThreatIntelRssFeed } from "@/lib/server/threat-intel-rss";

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

export async function setFeedLibraryState(
  tenantId: string,
  userId: string,
  input: { includedFeedIds: string[]; customFeeds: ThreatIntelRssFeed[] }
): Promise<FeedLibraryState> {
  const uniqueIncluded = [
    ...new Set(input.includedFeedIds.map((id) => id.trim()).filter(Boolean)),
  ].slice(0, MAX_INCLUDED);
  const customFeeds = parseCustomFeeds(input.customFeeds);

  const row = await prisma.lookupMcpServer.findFirst({
    where: { tenantId, userId, url: FEED_LIBRARY_SENTINEL_URL },
  });
  if (!row) {
    return { connected: false, includedFeedIds: [], customFeeds: [] };
  }

  await prisma.lookupMcpServer.update({
    where: { id: row.id },
    data: { toolsJson: serializeToolsJson(uniqueIncluded, customFeeds) },
  });

  return {
    connected: true,
    includedFeedIds: uniqueIncluded,
    customFeeds,
  };
}

/** @deprecated Prefer setFeedLibraryState when custom feeds matter. */
export async function setFeedLibraryIncludedIds(
  tenantId: string,
  userId: string,
  includedFeedIds: string[]
): Promise<FeedLibraryState> {
  const state = await getFeedLibraryState(tenantId, userId);
  if (!state.connected) return state;
  return setFeedLibraryState(tenantId, userId, {
    includedFeedIds,
    customFeeds: state.customFeeds,
  });
}

export async function toggleFeedLibraryInclusion(
  tenantId: string,
  userId: string,
  feedId: string,
  include: boolean
): Promise<FeedLibraryState> {
  const state = await getFeedLibraryState(tenantId, userId);
  if (!state.connected) return state;

  const next = include
    ? [...new Set([...state.includedFeedIds, feedId])]
    : state.includedFeedIds.filter((id) => id !== feedId);

  return setFeedLibraryState(tenantId, userId, {
    includedFeedIds: next,
    customFeeds: state.customFeeds,
  });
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
  const state = await getFeedLibraryState(tenantId, userId);
  if (!state.connected) return state;

  const withoutDupes = state.customFeeds.filter(
    (existing) => existing.id !== feed.id && existing.url !== feed.url
  );
  if (withoutDupes.length >= MAX_CUSTOM) {
    throw new Error(`You can save up to ${MAX_CUSTOM} custom feeds.`);
  }

  const customFeeds = [...withoutDupes, { ...feed, tags: feed.tags?.length ? feed.tags : ["custom"] }];
  const include = options?.include !== false;
  const includedFeedIds = include
    ? [...new Set([...state.includedFeedIds, feed.id])]
    : state.includedFeedIds;

  return setFeedLibraryState(tenantId, userId, { includedFeedIds, customFeeds });
}

export async function removeCustomFeedFromLibrary(
  tenantId: string,
  userId: string,
  feedId: string
): Promise<FeedLibraryState> {
  const state = await getFeedLibraryState(tenantId, userId);
  if (!state.connected) return state;

  return setFeedLibraryState(tenantId, userId, {
    includedFeedIds: state.includedFeedIds.filter((id) => id !== feedId),
    customFeeds: state.customFeeds.filter((feed) => feed.id !== feedId),
  });
}
