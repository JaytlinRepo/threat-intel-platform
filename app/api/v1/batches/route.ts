import { NextResponse } from "next/server";
import { parseApiJsonBody } from "@/lib/api/parse-json-body";
import { apiBadRequest } from "@/lib/api/errors";
import {
  attributionRequiredFor,
  resolveOemAuth,
  withOemUsageHeaders,
} from "@/lib/oem/api-helpers";
import {
  createOemBatchJob,
  updateOemBatchJob,
  type OemBatchItemInput,
} from "@/lib/oem/batch";
import { buildSandboxOemVerdict } from "@/lib/oem/sandbox";
import { putOemVerdict } from "@/lib/oem/verdict-store";
import { recordOemUniqueObservable } from "@/lib/oem/metering";

interface BatchBody {
  items?: OemBatchItemInput[];
}

const MAX_BATCH = 500;

export async function POST(request: Request) {
  const auth = await resolveOemAuth(request);
  if (auth instanceof NextResponse) return auth;

  const body = await parseApiJsonBody<BatchBody>(request);
  if (body instanceof Response) return body;

  const items = (body.items ?? [])
    .map((item) => ({
      type: String(item.type ?? "").trim(),
      value: String(item.value ?? "").trim(),
    }))
    .filter((item) => item.type && item.value);

  if (items.length === 0) {
    return apiBadRequest("Body requires a non-empty items array.");
  }
  if (items.length > MAX_BATCH) {
    return apiBadRequest(`Batch limited to ${MAX_BATCH} items.`);
  }

  const job = createOemBatchJob({ tenantId: auth.tenantId, items });

  // Process asynchronously (microtask) so the client can poll.
  queueMicrotask(() => {
    updateOemBatchJob(job.id, { status: "running" });
    try {
      const results = items.map((item) => {
        const product = buildSandboxOemVerdict({
          type: item.type,
          value: item.value,
          attributionRequired: attributionRequiredFor(auth),
        });
        if (!auth.sandbox) {
          product.id = `verdict_${auth.tenantId.slice(0, 12)}_${Buffer.from(
            `${item.type}:${item.value}`
          )
            .toString("hex")
            .slice(0, 16)}`;
          recordOemUniqueObservable({
            tenantId: auth.tenantId,
            plan: auth.oemPlan,
            type: item.type,
            value: item.value,
          });
        } else {
          product.id = `verdict_${auth.tenantId.slice(0, 12)}_${Buffer.from(
            `${item.type}:${item.value}`
          )
            .toString("hex")
            .slice(0, 16)}`;
        }
        putOemVerdict(auth.tenantId, product);
        return product;
      });
      updateOemBatchJob(job.id, {
        status: "completed",
        results,
        completedAt: new Date().toISOString(),
      });
    } catch (err) {
      updateOemBatchJob(job.id, {
        status: "failed",
        error: err instanceof Error ? err.message : String(err),
        completedAt: new Date().toISOString(),
      });
    }
  });

  const response = NextResponse.json(
    {
      data: {
        id: job.id,
        status: job.status,
        createdAt: job.createdAt,
        itemCount: items.length,
        poll: `/api/v1/batches/${job.id}`,
        results: `/api/v1/batches/${job.id}/results`,
      },
    },
    { status: 202 }
  );
  return withOemUsageHeaders(response, auth);
}
