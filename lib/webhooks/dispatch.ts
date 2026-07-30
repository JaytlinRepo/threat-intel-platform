import { createHmac } from "crypto";
import type { PlatformEvent } from "@/lib/types";
import { BRAND_NAME } from "@/lib/brand";
import { defaultTenantId } from "@/lib/persistence/config";
import { listWebhooks, recordWebhookDelivery } from "@/lib/persistence/repositories/webhooks";
import { withTenantContext } from "@/lib/db/tenant-context";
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

  // Webhook rows are tenant-scoped under RLS, so the read must run inside the
  // tenant context. Callers fire this after their own transaction has closed,
  // so establish context here rather than relying on an ambient one. The HTTP
  // delivery below stays outside the transaction.
  const hooks = await withTenantContext(tenantId, () => listWebhooks(tenantId));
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
      let ok = false;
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
        ok = res.ok;
      } catch {
        ok = false;
      }
      await withTenantContext(tenantId, () =>
        recordWebhookDelivery(tenantId, hook.id, ok)
      );
    })
  );
}
