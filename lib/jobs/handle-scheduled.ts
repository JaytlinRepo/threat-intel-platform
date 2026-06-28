import { runScheduledConnectorSyncsJob } from "./run-scheduled-connector-syncs";
import { runPlatformFeedsSyncJob } from "./run-platform-feeds-sync";
import type { ScheduledCronJob } from "./schedule";

export type ScheduledJobOutcome =
  | {
      job: "connector-sync";
      result: Awaited<ReturnType<typeof runScheduledConnectorSyncsJob>>;
    }
  | {
      job: "platform-feeds-sync";
      result: Awaited<ReturnType<typeof runPlatformFeedsSyncJob>>;
    };

export async function runScheduledJob(job: ScheduledCronJob): Promise<ScheduledJobOutcome> {
  if (job === "platform-feeds-sync") {
    return { job, result: await runPlatformFeedsSyncJob() };
  }
  return { job, result: await runScheduledConnectorSyncsJob() };
}
