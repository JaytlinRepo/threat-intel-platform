import { createHmac } from "crypto";
import type { PlatformEvent } from "@/lib/types";
import { BRAND_NAME } from "@/lib/brand";
import { defaultTenantId } from "@/lib/persistence/config";
import { listWebhooks, recordWebhookDelivery } from "@/lib/persistence/repositories/webhooks";
import { webhookEventTypeForPlatformEvent } from "./event-map";

function signingSecret(): string | null {
  const s = process.env.PLATFORM_WEBHOOK_SIGNING_SECRET?.trim();
  return s || null;
}

function signBody(secret: string, body: string): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

/** Deliver a platform event to subscribed webhooks (best-effort, non-blocking). */
export async function dispatchPlatformEventWebhooks(
  event: PlatformEvent,
  tenantId: string = defaultTenantId()
): Promise<void> {
  const secret = signingSecret();
  if (!secret) return;

  const webhookType = webhookEventTypeForPlatformEvent(event.kind);
  if (!webhookType) return;

  const hooks = await listWebhooks(tenantId);
  const targets = hooks.filter(
    (h) => h.status === "active" && h.events.includes(webhookType)
  );
  if (targets.length === 0) return;

  const body = JSON.stringify({
    id: event.id,
    type: webhookType,
    at: event.at,
    actorId: event.actorId,
    scope: event.scope,
    payload: event.payload,
  });

  const signature = signBody(secret, body);

  await Promise.all(
    targets.map(async (hook) => {
      try {
        const res = await fetch(hook.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            [`X-${BRAND_NAME}-Signature`]: `sha256=${signature}`,
            [`X-${BRAND_NAME}-Event`]: webhookType,
          },
          body,
          signal: AbortSignal.timeout(10_000),
        });
        await recordWebhookDelivery(tenantId, hook.id, res.ok);
      } catch {
        await recordWebhookDelivery(tenantId, hook.id, false);
      }
    })
  );
}
