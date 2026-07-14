/**
 * Report Enterprise soft-allotment overages to Stripe Billing Meters.
 * Best-effort — failures log and never block the analyst workflow.
 */

import { createHash, randomUUID } from "node:crypto";
import { getStripeClient } from "./client";
import {
  ENTERPRISE_OVERAGE_EVENT_NAME,
  type EnterpriseOverageKind,
} from "./enterprise-pricing";

export async function reportEnterpriseOverageMeterEvent(input: {
  stripeCustomerId: string;
  kind: EnterpriseOverageKind;
  quantity: number;
  /** Stable idempotency seed (e.g. usageEvent id + kind). */
  idempotencyKey?: string;
  tenantId?: string;
}): Promise<"reported" | "skipped"> {
  const quantity = Math.floor(input.quantity);
  if (quantity <= 0) return "skipped";
  if (!input.stripeCustomerId.trim()) return "skipped";

  const eventName = ENTERPRISE_OVERAGE_EVENT_NAME[input.kind];
  const identifier =
    input.idempotencyKey?.trim() ||
    createHash("sha256")
      .update(
        [
          input.stripeCustomerId,
          eventName,
          String(quantity),
          input.tenantId ?? "",
          randomUUID(),
        ].join(":")
      )
      .digest("hex")
      .slice(0, 64);

  try {
    const stripe = getStripeClient();
    await stripe.billing.meterEvents.create({
      event_name: eventName,
      payload: {
        stripe_customer_id: input.stripeCustomerId,
        value: String(quantity),
      },
      identifier,
    });
    return "reported";
  } catch (error) {
    console.error("[enterprise] meter event failed", {
      kind: input.kind,
      quantity,
      customer: input.stripeCustomerId,
      error: error instanceof Error ? error.message : String(error),
    });
    return "skipped";
  }
}
