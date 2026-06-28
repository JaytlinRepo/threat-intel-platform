import { syncPlatformFeeds } from "@/lib/platform-feeds/sync";
import type { PlatformFeedSyncSummary } from "@/lib/platform-feeds/types";

export async function runPlatformFeedsSyncJob(): Promise<PlatformFeedSyncSummary> {
  return syncPlatformFeeds();
}
