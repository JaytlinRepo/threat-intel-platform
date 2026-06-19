// @ts-expect-error: resolved by wrangler build
import openNextWorker, {
  BucketCachePurge,
  DOQueueHandler,
  DOShardedTagCache,
} from "./.open-next/worker.js";
import { applyWorkerEnv } from "./lib/jobs/apply-worker-env";
import { runScheduledJob } from "./lib/jobs/handle-scheduled";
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
      runScheduledJob(job).then((outcome) => {
        console.log(`[cron] ${job}`, JSON.stringify(outcome.result));
      })
    );
  },
};
