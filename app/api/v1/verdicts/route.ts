import { NextResponse } from "next/server";
import { parseApiJsonBody } from "@/lib/api/parse-json-body";
import { apiBadRequest, apiNotFound } from "@/lib/api/errors";
import { commitApiMutation } from "@/lib/api/mutation-side-effects";
import {
  attributionRequiredFor,
  resolveOemAuth,
  readIdempotencyKey,
  saveIdempotent,
  tryIdempotentReplay,
  withOemUsageHeaders,
} from "@/lib/oem/api-helpers";
import { canonicalizeOemObservable, oemStableVerdictId } from "@/lib/oem/canonicalize";
import { computeOemVerdictProduct } from "@/lib/oem/compute-verdict";
import { oemVerdictToStixOpinionNote } from "@/lib/oem/verdict-product";
import { getOemVerdict, putOemVerdict } from "@/lib/oem/verdict-store";
import type { AuditEntry, PlatformEvent } from "@/lib/types";

interface CreateVerdictBody {
  type?: string;
  value?: string;
  format?: "json" | "stix";
}

export async function POST(request: Request) {
  const auth = await resolveOemAuth(request);
  if (auth instanceof NextResponse) return auth;

  const idem = readIdempotencyKey(request);
  const replay = await tryIdempotentReplay(auth, idem);
  if (replay) return withOemUsageHeaders(replay, auth);

  const body = await parseApiJsonBody<CreateVerdictBody>(request);
  if (body instanceof Response) return body;

  const canonical = canonicalizeOemObservable(body.type ?? "", body.value ?? "");
  if (!canonical) {
    return apiBadRequest("Body requires a valid type and value.");
  }

  const previous = await getOemVerdict(
    auth.tenantId,
    oemStableVerdictId(auth.tenantId, canonical.observableKey)
  );

  let product;
  try {
    product = await computeOemVerdictProduct({
      tenantId: auth.tenantId,
      type: canonical.type,
      value: canonical.value,
      attributionRequired: attributionRequiredFor(auth),
      sandbox: auth.sandbox,
    });
  } catch (err) {
    return apiBadRequest(err instanceof Error ? err.message : String(err));
  }

  await putOemVerdict(auth.tenantId, product);

  if (!auth.sandbox) {
    const at = new Date().toISOString();
    const kind = previous ? "verdict.recomputed" : "verdict.computed";
    const platformEvent: PlatformEvent = {
      kind,
      id: `evt_${Math.random().toString(36).slice(2, 12)}`,
      at,
      actorId: auth.userId,
      scope: { kind: "verdict", id: product.id },
      payload: {
        verdictId: product.id,
        observableType: canonical.type,
        observableValue: canonical.value,
        score: product.verdict.score,
        engineVersion: product.engineVersion,
        previousScore: previous?.verdict.score,
      },
    };
    const auditEntry: AuditEntry = {
      id: `a_${Math.random().toString(36).slice(2, 10)}`,
      at,
      actorId: auth.userId,
      actorKind: "user",
      action: "verdict.exported",
      resourceKind: "verdict",
      resourceId: product.id,
      modelVersion: product.engineVersion,
      justification: kind,
    };
    commitApiMutation({
      tenantId: auth.tenantId,
      auditEntry,
      platformEvents: platformEvent,
    });
  }

  const format = body.format === "stix" ? "stix" : "json";
  const payload =
    format === "stix"
      ? { data: oemVerdictToStixOpinionNote(product), verdict: product }
      : { data: product };

  await saveIdempotent(auth, idem, 200, payload);
  const response = NextResponse.json(payload, { status: 200 });
  return withOemUsageHeaders(response, auth, canonical.type, canonical.value);
}

export async function GET(request: Request) {
  const auth = await resolveOemAuth(request);
  if (auth instanceof NextResponse) return auth;
  return apiNotFound("List not supported. POST a verdict or GET /api/v1/verdicts/{id}.");
}
