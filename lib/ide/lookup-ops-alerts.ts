/**
 * Ops alerts for Lookup self-serve lifecycle — verified signup and paid tiers.
 */

import { platformOperatorEmails } from "@/lib/email/addresses";
import { fromAddressForPurpose } from "@/lib/email/config";
import { sendEmail } from "@/lib/email/client";
import {
  lookupPlanUpgradeOpsTemplate,
  lookupSignupUnlockedOpsTemplate,
} from "@/lib/email/templates/lookup-ops-lifecycle";
import type { SendEmailResult } from "@/lib/email/types";
import { IDE_PLAN_LABEL, type IdePlan } from "@/lib/ide/plans";

const PAID_PLANS = new Set<IdePlan>(["pro", "max"]);

async function sendLifecycleOpsEmail(input: {
  subject: string;
  html: string;
  eventType: string;
  details: Record<string, unknown>;
}): Promise<SendEmailResult[]> {
  const recipients = platformOperatorEmails();
  if (recipients.length === 0) {
    console.warn("[email] ops alert skipped — no PLATFORM_OPERATOR_EMAILS configured");
    return [{ status: "skipped", error: "No operator emails configured" }];
  }

  return sendEmail({
    purpose: "ops_alert",
    from: fromAddressForPurpose("ops_alert"),
    to: recipients,
    subject: input.subject,
    html: input.html,
    eventType: input.eventType,
    metadata: input.details,
  });
}

/** Fire only after the account can access Lookup (email or phone verified on our side). */
export async function notifyLookupSignupVerified(input: {
  email: string;
  fullName: string;
  tenantId: string;
  userId: string;
  verifyChannel: "email" | "phone";
  selectedPlan: IdePlan;
  checkoutStarted: boolean;
}): Promise<void> {
  const { subject, html } = lookupSignupUnlockedOpsTemplate({
    fullName: input.fullName,
    email: input.email,
    plan: input.selectedPlan,
    verifyChannel: input.verifyChannel,
    checkoutStarted: input.checkoutStarted,
  });

  await sendLifecycleOpsEmail({
    subject,
    html,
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

  const { subject, html } = lookupPlanUpgradeOpsTemplate({
    email: input.email,
    tenantId: input.tenantId,
    previousPlan: input.previousPlan,
    nextPlan: input.nextPlan,
    billingStatus: input.billingStatus,
    source: input.source,
  });

  await sendLifecycleOpsEmail({
    subject,
    html,
    eventType: "lookup_paid_plan",
    details: {
      tenantId: input.tenantId,
      userId: input.userId ?? null,
      email: input.email ?? null,
      previousPlan: input.previousPlan,
      nextPlan: input.nextPlan,
      nextPlanLabel: IDE_PLAN_LABEL[input.nextPlan],
      billingStatus: input.billingStatus,
      source: input.source,
    },
  });
}
