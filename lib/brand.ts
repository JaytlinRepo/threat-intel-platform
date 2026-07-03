/** Product branding — override via env for staging or white-label deploys. */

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

export function brandDemoEmail(): string {
  return process.env.BRAND_DEMO_EMAIL?.trim() || `demo@${BRAND_DOMAIN}`;
}

export function brandSupportEmail(): string {
  return process.env.BRAND_SUPPORT_EMAIL?.trim() || `support@${BRAND_DOMAIN}`;
}

export function brandPrivacyEmail(): string {
  return process.env.LEGAL_PRIVACY_EMAIL?.trim() || `privacy@${BRAND_DOMAIN}`;
}

export function brandLegalEmail(): string {
  return process.env.LEGAL_CONTACT_EMAIL?.trim() || `legal@${BRAND_DOMAIN}`;
}

export function brandPlatformAdminEmail(): string {
  return (
    process.env.PLATFORM_OPERATOR_EMAILS?.split(",")[0]?.trim() ||
    `platform.admin@${BRAND_DOMAIN}`
  );
}
