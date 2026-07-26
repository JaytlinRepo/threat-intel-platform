import { NextResponse } from "next/server";
import { apiNotFound } from "@/lib/api/errors";
import { resolveOemAuth, withOemUsageHeaders } from "@/lib/oem/api-helpers";
import { getOemBatchJob } from "@/lib/oem/batch";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const auth = await resolveOemAuth(request);
  if (auth instanceof NextResponse) return auth;

  const job = await getOemBatchJob(auth.tenantId, params.id);
  if (!job) return apiNotFound("Batch not found.");

  return withOemUsageHeaders(
    NextResponse.json({
      data: {
        id: job.id,
        status: job.status,
        createdAt: job.createdAt,
        updatedAt: job.updatedAt,
        completedAt: job.completedAt,
        itemCount: job.items.length,
        resultCount: job.results.length,
        error: job.error,
      },
    }),
    auth
  );
}
