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

async function runJobOnPersistenceApi(job: ScheduledCronJob): Promise<ScheduledJobOutcome> {
  const apiUrl = process.env.PERSISTENCE_API_URL?.trim();
  if (!apiUrl) {
    throw new Error("PERSISTENCE_API_URL is required for scheduled jobs on Cloudflare Workers.");
  }

  const cronSecret = process.env.CRON_SECRET?.trim();
  const persistenceSecret = process.env.PERSISTENCE_API_SECRET?.trim();
  const res = await fetch(`${apiUrl.replace(/\/$/, "")}/api/cron/${job}`, {
    method: "POST",
    headers: {
      ...(cronSecret ? { Authorization: `Bearer ${cronSecret}` } : {}),
      ...(persistenceSecret ? { "x-persistence-api-secret": persistenceSecret } : {}),
    },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Persistence API cron ${job} failed (${res.status}): ${text}`);
  }

  const result = await res.json();
  return { job, result } as ScheduledJobOutcome;
}

export async function runScheduledJob(job: ScheduledCronJob): Promise<ScheduledJobOutcome> {
  if (process.env.CLOUDFLARE_WORKER_BUILD === "1" && process.env.PERSISTENCE_API_URL?.trim()) {
    return runJobOnPersistenceApi(job);
  }

  if (job === "platform-feeds-sync") {
    return { job, result: await runPlatformFeedsSyncJob() };
  }
  return { job, result: await runScheduledConnectorSyncsJob() };
}
