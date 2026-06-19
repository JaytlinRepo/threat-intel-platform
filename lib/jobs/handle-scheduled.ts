import { runScheduledConnectorSyncsJob } from "./run-scheduled-connector-syncs";
import type { ScheduledCronJob } from "./schedule";

export type ScheduledJobOutcome = {
  job: ScheduledCronJob;
  result: Awaited<ReturnType<typeof runScheduledConnectorSyncsJob>>;
};

export async function runScheduledJob(job: ScheduledCronJob): Promise<ScheduledJobOutcome> {
  return { job, result: await runScheduledConnectorSyncsJob() };
}
