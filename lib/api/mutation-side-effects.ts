import { mirrorAuditEntry } from "@/lib/audit/mirror";
import { dispatchPlatformEventWebhooks } from "@/lib/webhooks/dispatch";
import type { AuditEntry, PlatformEvent } from "@/lib/types";

/** Fire-and-forget audit mirror + webhook dispatch after a successful API mutation. */
export function commitApiMutation(input: {
  tenantId: string;
  auditEntry: AuditEntry;
  platformEvents: PlatformEvent | PlatformEvent[];
}) {
  void mirrorAuditEntry(input.auditEntry, input.tenantId);
  const events = Array.isArray(input.platformEvents)
    ? input.platformEvents
    : [input.platformEvents];
  for (const event of events) {
    void dispatchPlatformEventWebhooks(event, input.tenantId);
  }
}
