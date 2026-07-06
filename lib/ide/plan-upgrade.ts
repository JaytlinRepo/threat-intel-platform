import type { IdePlan } from "./plans";
import { normalizeIdePlan } from "./plans";

const PLAN_RANK: Record<IdePlan, number> = {
  free: 0,
  pro: 1,
  max: 2,
};

const PLAN_ORDER: IdePlan[] = ["free", "pro", "max"];

export type IdePlanChangeDirection = "upgrade" | "downgrade";

export function compareIdePlans(current: IdePlan, target: IdePlan): number {
  return PLAN_RANK[target] - PLAN_RANK[current];
}

export function isIdePlanUpgrade(current: IdePlan, target: IdePlan): boolean {
  return compareIdePlans(current, target) > 0;
}

export function isIdePlanDowngrade(current: IdePlan, target: IdePlan): boolean {
  return compareIdePlans(current, target) < 0;
}

export function idePlanChangeDirection(
  current: IdePlan,
  target: IdePlan
): IdePlanChangeDirection {
  return isIdePlanUpgrade(current, target) ? "upgrade" : "downgrade";
}

export function availableIdePlanChanges(current: IdePlan): IdePlan[] {
  return PLAN_ORDER.filter((plan) => plan !== current);
}

/** @deprecated Use availableIdePlanChanges */
export function availableIdePlanUpgrades(current: IdePlan): IdePlan[] {
  const rank = PLAN_RANK[current];
  return PLAN_ORDER.filter((plan) => PLAN_RANK[plan] > rank);
}

export function validateIdePlanChange(input: {
  currentPlan: string | null | undefined;
  targetPlan: string | null | undefined;
}): { ok: true; currentPlan: IdePlan; targetPlan: IdePlan } | { ok: false; error: string } {
  const currentPlan = normalizeIdePlan(input.currentPlan);
  const targetPlan = normalizeIdePlan(input.targetPlan);

  if (currentPlan === targetPlan) {
    return { ok: false, error: `You are already on the ${currentPlan} plan.` };
  }
  return { ok: true, currentPlan, targetPlan };
}

/** @deprecated Use validateIdePlanChange */
export function validateIdePlanUpgrade(input: {
  currentPlan: string | null | undefined;
  targetPlan: string | null | undefined;
}) {
  return validateIdePlanChange(input);
}
