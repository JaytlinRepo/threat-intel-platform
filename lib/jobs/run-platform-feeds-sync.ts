import { syncPlatformFeeds } from "@/lib/platform-feeds/sync";
import { syncAllClassACorpora } from "@/lib/platform-corpus/sync";
import type { PlatformFeedSyncSummary } from "@/lib/platform-feeds/types";
import type { CorpusSyncResult } from "@/lib/platform-corpus/sync";

export type PlatformFeedsSyncJobResult = PlatformFeedSyncSummary & {
  classACorpora: CorpusSyncResult[];
};

export async function runPlatformFeedsSyncJob(): Promise<PlatformFeedsSyncJobResult> {
  const summary = await syncPlatformFeeds();
  const classACorpora = await syncAllClassACorpora();
  return { ...summary, classACorpora };
}
