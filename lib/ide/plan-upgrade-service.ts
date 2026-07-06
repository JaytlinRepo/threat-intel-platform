import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import type { IdePlan } from "./plans";
import { idePlanChangeDirection, validateIdePlanChange } from "./plan-upgrade";
import { recordUsageEvent } from "./usage";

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
    },
  });

  return { previousPlan: currentPlan, plan: targetPlan, direction };
}

/** @deprecated Use changeIdeTenantPlan */
export const upgradeIdeTenantPlan = changeIdeTenantPlan;
