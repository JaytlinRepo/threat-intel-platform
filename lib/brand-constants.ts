/** Brand strings without email dependencies — safe for client bundles. */

export const BRAND_NAME =
  process.env.NEXT_PUBLIC_BRAND_NAME?.trim() ||
  process.env.BRAND_NAME?.trim() ||
  "Intellescope";

export const BRAND_DOMAIN =
  process.env.NEXT_PUBLIC_BRAND_DOMAIN?.trim() ||
  process.env.BRAND_DOMAIN?.trim() ||
  "intellescope.io";

export const BRAND_APP_URL = (
  process.env.NEXTAUTH_URL?.trim() ||
  process.env.NEXT_PUBLIC_APP_URL?.trim() ||
  `https://${BRAND_DOMAIN}`
).replace(/\/$/, "");

export const BRAND_API_NAMESPACE =
  process.env.BRAND_API_NAMESPACE?.trim() || "intellescope";

export const BRAND_WORDMARK = BRAND_NAME.toUpperCase();

export const BRAND_LEGAL_NAME =
  process.env.LEGAL_ENTITY_NAME?.trim() || `${BRAND_NAME}, Inc.`;
