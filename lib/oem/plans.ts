/**
 * OEM / developer-platform commercial tiers.
 * Metered on unique observables per month — not total API calls.
 * Soft-cap: never hard-block; alert and invoice overage.
 *
 * Internal ids: developer | build | volume | oem
 * Distinct from Lookup freemium (`analyst_ide`) and Platform (`enterprise`).
 */

export type OemPlan = "developer" | "build" | "volume" | "oem";

export const OEM_PLAN_LABEL: Record<OemPlan, string> = {
  developer: "Developer",
  build: "Build",
  volume: "Volume",
  oem: "OEM",
};

export const OEM_PLAN_SUMMARY: Record<OemPlan, string> = {
  developer:
    "Free connector tier — OpenCTI reference and sandboxed builds. Attribution required.",
  build: "Embeddable verdicts for product teams. Attribution required; no redistribution.",
  volume: "High unique-observable volume for SOCs and platforms. Soft overage.",
  oem: "Redistribution and white-label rights for MSSPs. Negotiated ACV.",
};

/** Unique observables included per calendar month (soft). */
export const OEM_UNIQUE_OBSERVABLES_MONTHLY: Record<OemPlan, number> = {
  developer: 1_000,
  build: 10_000,
  volume: 100_000,
  oem: Number.POSITIVE_INFINITY,
};

/** USD per unique observable above the soft pool (null = no self-serve overage). */
export const OEM_OVERAGE_USD: Record<OemPlan, number | null> = {
  developer: null,
  build: 0.06,
  volume: 0.03,
  oem: null, // tiered / negotiated
};

export const OEM_LIST_PRICING_USD: Record<
  OemPlan,
  { monthly: number | null; annualMin: number | null; annualMax: number | null }
> = {
  developer: { monthly: 0, annualMin: 0, annualMax: 0 },
  build: { monthly: 500, annualMin: null, annualMax: null },
  volume: { monthly: 2_500, annualMin: null, annualMax: null },
  oem: { monthly: null, annualMin: 25_000, annualMax: 250_000 },
};

export const OEM_FEATURES: Record<
  OemPlan,
  {
    webhooks: boolean;
    sla: string | null;
    attributionRequired: boolean;
    redistributionRights: boolean;
  }
> = {
  developer: {
    webhooks: false,
    sla: null,
    attributionRequired: true,
    redistributionRights: false,
  },
  build: {
    webhooks: true,
    sla: null,
    attributionRequired: true,
    redistributionRights: false,
  },
  volume: {
    webhooks: true,
    sla: "99.5%",
    attributionRequired: false,
    redistributionRights: false,
  },
  oem: {
    webhooks: true,
    sla: "99.9% + named CSM",
    attributionRequired: false,
    redistributionRights: true,
  },
};

export function normalizeOemPlan(raw: string | null | undefined): OemPlan {
  if (raw === "build" || raw === "volume" || raw === "oem") return raw;
  return "developer";
}

export function isOemProductKind(productKind: string | null | undefined): boolean {
  return productKind === "oem" || productKind === "developer_platform";
}

/** Soft-cap: Developer/Build/Volume/OEM never hard-block on unique-observable overage. */
export function oemUsageIsSoftCapped(productKind: string | null | undefined): boolean {
  return isOemProductKind(productKind);
}

export const HYPOTHESIS_LIBRARY_VERSION = "hyp-lib-2026.07";
export const OEM_ENGINE_VERSION = "v0.3.1";
export const OEM_API_VERSION = "2026-07-26";
export const OEM_DEPRECATION_POLICY_URL = "/docs/api/deprecation";
