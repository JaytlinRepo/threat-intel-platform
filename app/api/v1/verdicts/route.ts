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
import { buildSandboxOemVerdict } from "@/lib/oem/sandbox";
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
  const replay = tryIdempotentReplay(auth, idem);
  if (replay) return withOemUsageHeaders(replay, auth);

  const body = await parseApiJsonBody<CreateVerdictBody>(request);
  if (body instanceof Response) return body;

  const type = body.type?.trim();
  const value = body.value?.trim();
  if (!type || !value) {
    return apiBadRequest("Body requires type and value.");
  }

  const stableId = `verdict_${auth.tenantId.slice(0, 12)}_${Buffer.from(`${type}:${value}`)
    .toString("hex")
    .slice(0, 16)}`;
  const previous = getOemVerdict(auth.tenantId, stableId);

  const product = buildSandboxOemVerdict({
    type,
    value,
    attributionRequired: attributionRequiredFor(auth),
  });
  product.id = stableId;
  putOemVerdict(auth.tenantId, product);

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
        observableType: type,
        observableValue: value,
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

  saveIdempotent(auth, idem, 200, payload);
  const response = NextResponse.json(payload, { status: 200 });
  return withOemUsageHeaders(response, auth, type, value);
}

export async function GET(request: Request) {
  const auth = await resolveOemAuth(request);
  if (auth instanceof NextResponse) return auth;
  return apiNotFound("List not supported. POST a verdict or GET /api/v1/verdicts/{id}.");
}
