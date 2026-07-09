/** Stripe billing status for Lookup (analyst_ide) tenants. */

export type BillingStatus =
  | "active"
  | "trialing"
  | "past_due"
  | "canceled"
  | "incomplete"
  | "unpaid"
  | "paused";

export const PAID_BILLING_STATUSES = new Set<BillingStatus>(["active", "trialing"]);

export interface StripeCheckoutMetadata {
  tenantId: string;
  userId: string;
  targetPlan: string;
}
