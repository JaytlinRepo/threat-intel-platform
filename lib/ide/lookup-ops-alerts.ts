/**
 * Ops alerts for Lookup self-serve lifecycle — verified signup and paid tiers.
 */

import { sendOpsAlert } from "@/lib/email/ops-alerts";
import { IDE_PLAN_LABEL, type IdePlan } from "@/lib/ide/plans";

const PAID_PLANS = new Set<IdePlan>(["pro", "max"]);

export async function notifyLookupSignupVerified(input: {
  email: string;
  fullName: string;
  tenantId: string;
  userId: string;
  verifyChannel: "email" | "phone";
  selectedPlan: IdePlan;
  checkoutStarted: boolean;
}): Promise<void> {
  const planLabel = IDE_PLAN_LABEL[input.selectedPlan];
  const checkoutNote = input.checkoutStarted
    ? ` Checkout started for ${planLabel}.`
    : input.selectedPlan === "free"
      ? ""
      : ` Selected ${planLabel} but checkout did not start.`;

  await sendOpsAlert({
    title: `Lookup signup verified — ${input.email}`,
    body: `${input.fullName} verified via ${input.verifyChannel} and created a Lookup account (plan: ${planLabel}).${checkoutNote}`,
    eventType: "lookup_signup_verified",
    details: {
      email: input.email,
      fullName: input.fullName,
      tenantId: input.tenantId,
      userId: input.userId,
      verifyChannel: input.verifyChannel,
      selectedPlan: input.selectedPlan,
      checkoutStarted: input.checkoutStarted,
    },
  });
}

export function shouldNotifyLookupPaidPlan(input: {
  previousPlan: IdePlan;
  nextPlan: IdePlan;
}): boolean {
  if (!PAID_PLANS.has(input.nextPlan)) return false;
  return input.previousPlan !== input.nextPlan;
}

export async function notifyLookupPaidPlanSelected(input: {
  tenantId: string;
  userId?: string;
  email?: string | null;
  previousPlan: IdePlan;
  nextPlan: IdePlan;
  billingStatus: string | null;
  source: string;
}): Promise<void> {
  if (!shouldNotifyLookupPaidPlan(input)) return;

  const fromLabel = IDE_PLAN_LABEL[input.previousPlan];
  const toLabel = IDE_PLAN_LABEL[input.nextPlan];
  const who = input.email?.trim() || input.tenantId;

  await sendOpsAlert({
    title: `Lookup ${toLabel} plan — ${who}`,
    body: `Tenant moved from ${fromLabel} to ${toLabel} (${input.source}${
      input.billingStatus ? `, status ${input.billingStatus}` : ""
    }).`,
    eventType: "lookup_paid_plan",
    details: {
      tenantId: input.tenantId,
      userId: input.userId ?? null,
      email: input.email ?? null,
      previousPlan: input.previousPlan,
      nextPlan: input.nextPlan,
      billingStatus: input.billingStatus,
      source: input.source,
    },
  });
}
