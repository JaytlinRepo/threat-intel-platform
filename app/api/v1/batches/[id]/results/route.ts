import { NextResponse } from "next/server";
import { apiBadRequest, apiNotFound } from "@/lib/api/errors";
import { resolveOemAuth, withOemUsageHeaders } from "@/lib/oem/api-helpers";
import { getOemBatchJob } from "@/lib/oem/batch";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const auth = await resolveOemAuth(request);
  if (auth instanceof NextResponse) return auth;

  const job = getOemBatchJob(auth.tenantId, params.id);
  if (!job) return apiNotFound("Batch not found.");
  if (job.status !== "completed") {
    return apiBadRequest(`Batch is ${job.status}. Poll GET /api/v1/batches/${job.id}.`);
  }

  return withOemUsageHeaders(
    NextResponse.json({ data: job.results }),
    auth
  );
}
