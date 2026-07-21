import { runScheduledConnectorSyncsJob } from "./run-scheduled-connector-syncs";
import { runPlatformFeedsSyncJob } from "./run-platform-feeds-sync";
import { flushVendorEnrichmentCacheJob } from "./flush-vendor-enrichment-cache";
import { runOpenAiPingJob } from "./openai-ping";
import { runWeeklyDigestJob } from "./run-weekly-digest";
import { runVerdictLedgerSnapshotJob } from "./run-verdict-ledger-snapshot";
import { runOracleJoinJob } from "./run-oracle-join";
import { runCalibrationProposalJob } from "./run-calibration-proposal";
import { runPendingIndicatorEnrichmentJob } from "./run-pending-indicator-enrichment";
import type { ScheduledCronJob } from "./schedule";

export type ScheduledJobOutcome =
  | {
      job: "connector-sync";
      result: Awaited<ReturnType<typeof runScheduledConnectorSyncsJob>>;
    }
  | {
      job: "platform-feeds-sync";
      result: Awaited<ReturnType<typeof runPlatformFeedsSyncJob>>;
    }
  | {
      job: "vendor-cache-flush";
      result: Awaited<ReturnType<typeof flushVendorEnrichmentCacheJob>>;
    }
  | {
      job: "openai-ping";
      result: Awaited<ReturnType<typeof runOpenAiPingJob>>;
    }
  | {
      job: "weekly-digest";
      result: Awaited<ReturnType<typeof runWeeklyDigestJob>>;
    }
  | {
      job: "verdict-ledger-snapshot";
      result: Awaited<ReturnType<typeof runVerdictLedgerSnapshotJob>>;
    }
  | {
      job: "oracle-join";
      result: Awaited<ReturnType<typeof runOracleJoinJob>>;
    }
  | {
      job: "calibration-proposal";
      result: Awaited<ReturnType<typeof runCalibrationProposalJob>>;
    }
  | {
      job: "pending-indicator-enrichment";
      result: Awaited<ReturnType<typeof runPendingIndicatorEnrichmentJob>>;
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
  if (job === "vendor-cache-flush") {
    return { job, result: await flushVendorEnrichmentCacheJob() };
  }
  if (job === "openai-ping") {
    return { job, result: await runOpenAiPingJob() };
  }
  if (job === "weekly-digest") {
    return { job, result: await runWeeklyDigestJob() };
  }
  if (job === "verdict-ledger-snapshot") {
    return { job, result: await runVerdictLedgerSnapshotJob() };
  }
  if (job === "oracle-join") {
    return { job, result: await runOracleJoinJob() };
  }
  if (job === "calibration-proposal") {
    return { job, result: await runCalibrationProposalJob() };
  }
  if (job === "pending-indicator-enrichment") {
    return { job, result: await runPendingIndicatorEnrichmentJob() };
  }
  return { job, result: await runScheduledConnectorSyncsJob() };
}
