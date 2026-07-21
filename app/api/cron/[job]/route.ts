import { NextResponse } from "next/server";
import { runScheduledJob } from "@/lib/jobs/handle-scheduled";
import { sendOpsAlert } from "@/lib/email/ops-alerts";
import type { ScheduledCronJob } from "@/lib/jobs/schedule";

const VALID_JOBS = new Set<ScheduledCronJob>([
  "connector-sync",
  "platform-feeds-sync",
  "vendor-cache-flush",
  "openai-ping",
  "weekly-digest",
  "pending-indicator-enrichment",
]);

function authorizeCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization");
  return auth === `Bearer ${secret}`;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ job: string }> }
) {
  if (!authorizeCron(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { job } = await context.params;
  if (!VALID_JOBS.has(job as ScheduledCronJob)) {
    return NextResponse.json({ error: "Unknown job" }, { status: 404 });
  }

  try {
    const outcome = await runScheduledJob(job as ScheduledCronJob);
    return NextResponse.json(outcome);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await sendOpsAlert({
      title: `Scheduled job failed: ${job}`,
      body: message,
      eventType: "cron_failure",
      details: { job },
    }).catch(() => undefined);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
