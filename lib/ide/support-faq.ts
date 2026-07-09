/** Stable FAQ item ids for the Lookup account support page. */

export const LOOKUP_SUPPORT_FAQ_IDS = [
  "usageLimits",
  "vendorKeys",
  "agentScope",
  "planChanges",
  "enterpriseProduct",
] as const;

export type LookupSupportFaqId = (typeof LOOKUP_SUPPORT_FAQ_IDS)[number];
