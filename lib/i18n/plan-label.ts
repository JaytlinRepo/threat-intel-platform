import type { IdePlan } from "@/lib/ide/plans";
import type { Translator } from "./translate";

const PLAN_KEYS: Record<IdePlan, string> = {
  free: "usage.planFree",
  pro: "usage.planPro",
  max: "usage.planMax",
};

export function translatedIdePlanLabel(t: Translator, plan: IdePlan): string {
  return t(PLAN_KEYS[plan]);
}
