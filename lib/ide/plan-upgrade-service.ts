import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import type { IdePlan } from "./plans";
import { normalizeIdePlan } from "./plans";
import { idePlanChangeDirection, isIdePlanDowngrade, validateIdePlanChange } from "./plan-upgrade";
import { isStripeConfigured, requiresStripeCheckout } from "@/lib/stripe/config";
import { recordUsageEvent } from "./usage";

export type IdePlanChangeSource = "self_serve" | "stripe";

export type IdePlanChangeResult = {
  previousPlan: IdePlan;
  plan: IdePlan;
  direction: "upgrade" | "downgrade";
};

export async function changeIdeTenantPlan(input: {
  tenantId: string;
  userId: string;
  currentPlan: string | null | undefined;
  targetPlan: IdePlan;
  source?: IdePlanChangeSource;
}): Promise<IdePlanChangeResult> {
  const validation = validateIdePlanChange({
    currentPlan: input.currentPlan,
    targetPlan: input.targetPlan,
  });
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  const { currentPlan, targetPlan } = validation;
  const direction = idePlanChangeDirection(currentPlan, targetPlan);
  const source = input.source ?? "self_serve";

  if (isStripeConfigured() && source !== "stripe") {
    // Downgrades first — a Max→Pro switch is not a checkout upgrade.
    if (currentPlan !== "free" && isIdePlanDowngrade(currentPlan, targetPlan)) {
      throw new Error("Downgrades and cancellations are managed in the billing portal.");
    }
    if (requiresStripeCheckout(targetPlan)) {
      throw new Error("Paid plans require Stripe checkout.");
    }
  }

  await withTenantContext(input.tenantId, async () => {
    await getDb().tenant.update({
      where: { id: input.tenantId },
      data: { idePlan: targetPlan },
    });
  });

  await recordUsageEvent({
    tenantId: input.tenantId,
    userId: input.userId,
    kind: "plan_change",
    quantity: 0,
    metadata: {
      from: currentPlan,
      to: targetPlan,
      direction,
      source,
    },
  });

  return { previousPlan: currentPlan, plan: targetPlan, direction };
}

/** @deprecated Use changeIdeTenantPlan */
export const upgradeIdeTenantPlan = changeIdeTenantPlan;
