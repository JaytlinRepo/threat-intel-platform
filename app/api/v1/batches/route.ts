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
import { canonicalizeOemObservable } from "@/lib/oem/canonicalize";
import { computeOemVerdictProduct } from "@/lib/oem/compute-verdict";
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
    .map((item) => canonicalizeOemObservable(String(item.type ?? ""), String(item.value ?? "")))
    .filter((item): item is NonNullable<typeof item> => item != null)
    .map((item) => ({ type: item.type, value: item.value }));

  if (items.length === 0) {
    return apiBadRequest("Body requires a non-empty items array of valid observables.");
  }
  if (items.length > MAX_BATCH) {
    return apiBadRequest(`Batch limited to ${MAX_BATCH} items.`);
  }

  const job = await createOemBatchJob({ tenantId: auth.tenantId, items });

  // Persist status in DB so other instances can poll; process in-background.
  // Heartbeat after each item so a long batch is not reaped as stuck-running.
  queueMicrotask(() => {
    void (async () => {
      await updateOemBatchJob(auth.tenantId, job.id, { status: "running" });
      try {
        const results = [];
        for (const item of items) {
          const product = await computeOemVerdictProduct({
            tenantId: auth.tenantId,
            type: item.type,
            value: item.value,
            attributionRequired: attributionRequiredFor(auth),
            sandbox: auth.sandbox,
          });
          if (!auth.sandbox) {
            await recordOemUniqueObservable({
              tenantId: auth.tenantId,
              plan: auth.oemPlan,
              type: item.type,
              value: item.value,
            });
          }
          await putOemVerdict(auth.tenantId, product);
          results.push(product);
          // Clear any false-positive reaper fields if a concurrent poll raced us.
          await updateOemBatchJob(auth.tenantId, job.id, {
            status: "running",
            results: [...results],
            error: null,
            completedAt: null,
          });
        }
        await updateOemBatchJob(auth.tenantId, job.id, {
          status: "completed",
          results,
          error: null,
          completedAt: new Date().toISOString(),
        });
      } catch (err) {
        await updateOemBatchJob(auth.tenantId, job.id, {
          status: "failed",
          error: err instanceof Error ? err.message : String(err),
          completedAt: new Date().toISOString(),
        });
      }
    })();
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
