import type { PlatformEvent, WebhookEventType } from "@/lib/types";

/** Map platform event kinds to webhook subscription event types. */
export function webhookEventTypeForPlatformEvent(
  kind: PlatformEvent["kind"]
): WebhookEventType | null {
  const map: Partial<Record<PlatformEvent["kind"], WebhookEventType>> = {
    "indicator.submitted": "indicator.created",
    "indicator.promoted": "indicator.promoted",
    "indicator.enriched": "evidence.added",
    "case.created": "case.created",
    "case.state_changed": "case.closed",
    "disposition.received": "disposition.updated",
    "source.reliability_changed": "source.reliability_changed",
    "verdict.computed": "verdict.computed",
    "verdict.recomputed": "verdict.recomputed",
  };
  return map[kind] ?? null;
}
