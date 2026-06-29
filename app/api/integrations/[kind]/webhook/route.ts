import { NextResponse } from "next/server";
import {
  isInboundWebhookKind,
  normalizeInboundWebhookPayload,
  verifyInboundWebhookSignature,
  type InboundWebhookPayload,
} from "@/lib/integrations/inbound-webhook";
import { ingestConnectorWebhookObservations } from "@/lib/persistence/repositories/ingest";

export async function POST(
  request: Request,
  context: { params: Promise<{ kind: string }> }
) {
  const { kind } = await context.params;
  if (!isInboundWebhookKind(kind)) {
    return NextResponse.json({ error: "Unknown connector kind" }, { status: 404 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-threatgrid-signature");
  if (!verifyInboundWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: InboundWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as InboundWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!payload.integrationId?.trim() || !payload.workspaceId?.trim()) {
    return NextResponse.json(
      { error: "integrationId and workspaceId are required" },
      { status: 400 }
    );
  }
  if (!Array.isArray(payload.observations) || payload.observations.length === 0) {
    return NextResponse.json({ error: "observations array is required" }, { status: 400 });
  }

  const observations = normalizeInboundWebhookPayload(payload, kind);
  const result = await ingestConnectorWebhookObservations({
    integrationId: payload.integrationId,
    kind,
    observations,
  });

  return NextResponse.json({
    accepted: observations.length,
    ...result,
  });
}
