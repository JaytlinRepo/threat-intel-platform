import { createHmac, timingSafeEqual } from "node:crypto";
import type { NormalizedWorkspaceObservation } from "@/lib/connectors/types";
import { inferIndicatorTypeFromValue } from "@/lib/connectors/workspace-observation-map";
import type { DispositionOutcome, IndicatorType, IntegrationKind } from "@/lib/types";
import { isCustomerConnectorKind } from "@/lib/integration-catalog";

export interface InboundWebhookPayload {
  integrationId: string;
  workspaceId: string;
  observations: Array<{
    indicatorType?: IndicatorType;
    indicatorValue: string;
    encounterCount?: number;
    dispositionOutcome?: DispositionOutcome;
    nativeBypassCause?: string;
    lastObservedAt?: string;
    firstObservedAt?: string;
    externalId?: string;
  }>;
}

function inboundWebhookSecret(): string | null {
  const secret =
    process.env.INTEGRATION_INBOUND_WEBHOOK_SECRET?.trim() ??
    process.env.CRON_SECRET?.trim();
  return secret || null;
}

export function signInboundWebhookBody(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

export function verifyInboundWebhookSignature(
  body: string,
  signatureHeader: string | null
): boolean {
  const secret = inboundWebhookSecret();
  if (!secret || !signatureHeader?.trim()) return false;

  const provided = signatureHeader.replace(/^sha256=/i, "").trim();
  const expected = signInboundWebhookBody(secret, body);
  if (provided.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(provided, "hex"), Buffer.from(expected, "hex"));
  } catch {
    return false;
  }
}

export function isInboundWebhookKind(kind: string): kind is IntegrationKind {
  return isCustomerConnectorKind(kind as IntegrationKind);
}

export function normalizeInboundWebhookPayload(
  payload: InboundWebhookPayload,
  kind: IntegrationKind
): NormalizedWorkspaceObservation[] {
  const now = new Date().toISOString();
  return payload.observations.map((row, index) => {
    const indicatorType = row.indicatorType ?? inferIndicatorTypeFromValue(row.indicatorValue);
    const lastObservedAt = row.lastObservedAt ?? now;
    const externalId =
      row.externalId ??
      `webhook:${kind}:${payload.workspaceId}:${indicatorType}:${row.indicatorValue}:${lastObservedAt.slice(0, 10)}:${index}`;

    return {
      externalId,
      workspaceId: payload.workspaceId,
      indicatorType,
      indicatorValue: row.indicatorValue,
      observed: (row.encounterCount ?? 1) > 0 || Boolean(row.dispositionOutcome),
      encounterCount: row.encounterCount ?? 1,
      firstObservedAt: row.firstObservedAt ?? lastObservedAt,
      lastObservedAt,
      dispositionOutcome: row.dispositionOutcome,
      nativeBypassCause: row.nativeBypassCause,
    };
  });
}
