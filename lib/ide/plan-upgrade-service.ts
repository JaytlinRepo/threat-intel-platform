import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import type { IdePlan } from "./plans";
import { normalizeIdePlan } from "./plans";
import { idePlanChangeDirection, isIdePlanDowngrade, validateIdePlanChange } from "./plan-upgrade";
import { isStripeConfigured } from "@/lib/stripe/config";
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

  // Fail-closed: paid tiers and Stripe-managed downgrades require checkout /
  // portal unless recorded by a verified Stripe webhook (`source: "stripe"`)
  // or an explicit local escape hatch. Missing Stripe must not grant Max.
  if (source !== "stripe" && process.env.ALLOW_SELF_SERVE_PAID_PLANS?.trim() !== "1") {
    if (isStripeConfigured()) {
      if (currentPlan !== "free" && isIdePlanDowngrade(currentPlan, targetPlan)) {
        throw new Error("Downgrades and cancellations are managed in the billing portal.");
      }
      if (targetPlan !== "free") {
        throw new Error("Paid plans require Stripe checkout.");
      }
    } else if (targetPlan !== "free") {
      throw new Error("Paid plans require Stripe billing to be configured.");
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
