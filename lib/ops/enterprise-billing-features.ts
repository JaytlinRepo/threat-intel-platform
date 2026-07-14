/**
 * Enterprise billing metadata stored on Tenant.features (JSON).
 * Soft-capped usage = seats × tier quotas; overage meters bill the rest.
 */

import type { TenantFeatures } from "@/lib/types";
import {
  normalizeEnterpriseTier,
  type EnterpriseTier,
} from "@/lib/stripe/enterprise-pricing";

export interface EnterpriseBillingFeatures {
  tier: EnterpriseTier;
  seats: number;
  /** Stripe Customer for seat subscription + overage meters. */
  stripeCustomerId?: string;
}

export type TenantFeaturesWithBilling = TenantFeatures & {
  enterpriseBilling?: EnterpriseBillingFeatures;
};

export function parseEnterpriseBillingFeatures(
  features: unknown
): EnterpriseBillingFeatures | null {
  if (!features || typeof features !== "object") return null;
  const record = features as Record<string, unknown>;
  const raw = record.enterpriseBilling;
  if (!raw || typeof raw !== "object") return null;
  const billing = raw as Record<string, unknown>;
  const seats = typeof billing.seats === "number" ? Math.floor(billing.seats) : 0;
  if (seats < 1) return null;
  const stripeCustomerId =
    typeof billing.stripeCustomerId === "string" && billing.stripeCustomerId.trim()
      ? billing.stripeCustomerId.trim()
      : undefined;
  return {
    tier: normalizeEnterpriseTier(
      typeof billing.tier === "string" ? billing.tier : undefined
    ),
    seats,
    stripeCustomerId,
  };
}

export function mergeEnterpriseBillingFeatures(
  features: unknown,
  billing: EnterpriseBillingFeatures
): TenantFeaturesWithBilling {
  const base: TenantFeaturesWithBilling =
    features && typeof features === "object"
      ? {
          consortiumHub: Boolean((features as TenantFeatures).consortiumHub),
          ...((features as TenantFeatures).enterpriseBilling
            ? { enterpriseBilling: (features as TenantFeatures).enterpriseBilling }
            : {}),
        }
      : { consortiumHub: false };
  base.enterpriseBilling = {
    tier: billing.tier,
    seats: Math.max(1, Math.floor(billing.seats)),
    ...(billing.stripeCustomerId
      ? { stripeCustomerId: billing.stripeCustomerId.trim() }
      : {}),
  };
  return base;
}

export function overageUnitsFromIncrement(
  included: number,
  usedBefore: number,
  quantity: number
): number {
  if (!Number.isFinite(included)) return 0;
  const qty = Math.max(0, Math.floor(quantity));
  const before = Math.max(0, Math.floor(usedBefore));
  const priorOverage = Math.max(0, before - Math.floor(included));
  const nextOverage = Math.max(0, before + qty - Math.floor(included));
  return nextOverage - priorOverage;
}
