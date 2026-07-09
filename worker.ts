// @ts-expect-error: resolved by wrangler build
import openNextWorker, {
  BucketCachePurge,
  DOQueueHandler,
  DOShardedTagCache,
} from "./.open-next/worker.js";
import { applyWorkerEnv } from "./lib/jobs/apply-worker-env";
import { runScheduledJob } from "./lib/jobs/handle-scheduled";
import { sendOpsAlert } from "./lib/email/ops-alerts";
import { cronJobForSchedule } from "./lib/jobs/schedule";

export { BucketCachePurge, DOQueueHandler, DOShardedTagCache };

interface CronExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export default {
  fetch: openNextWorker.fetch.bind(openNextWorker),
  async scheduled(
    event: { cron: string },
    env: Record<string, unknown>,
    ctx: CronExecutionContext
  ) {
    applyWorkerEnv(env);
    const job = cronJobForSchedule(event.cron);
    if (!job) {
      console.warn(`[cron] unknown schedule: ${event.cron}`);
      return;
    }
    ctx.waitUntil(
      runScheduledJob(job)
        .then((outcome) => {
          console.log(`[cron] ${job}`, JSON.stringify(outcome.result));
        })
        .catch(async (err: unknown) => {
          const message = err instanceof Error ? err.message : String(err);
          console.error(`[cron] ${job} failed`, err);
          await sendOpsAlert({
            title: `Scheduled job failed: ${job}`,
            body: message,
            eventType: "cron_failure",
            details: { job, cron: event.cron },
          }).catch((alertErr) => {
            console.error("[cron] failed to send ops alert", alertErr);
          });
        })
    );
  },
};
