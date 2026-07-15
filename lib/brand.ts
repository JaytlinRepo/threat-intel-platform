/** Product branding — override via env for staging or white-label deploys. */

import {
  BRAND_API_NAMESPACE,
  BRAND_APP_URL,
  BRAND_DOMAIN,
  BRAND_LEGAL_NAME,
  BRAND_NAME,
  BRAND_WORDMARK,
  BRAND_X_HANDLE,
  BRAND_X_URL,
} from "@/lib/brand-constants";
import {
  brandDemoEmail,
  brandLegalEmail,
  brandPrivacyEmail,
  brandSupportEmail,
  platformOperatorEmails,
} from "@/lib/email/addresses";

export {
  BRAND_API_NAMESPACE,
  BRAND_APP_URL,
  BRAND_DOMAIN,
  BRAND_LEGAL_NAME,
  BRAND_NAME,
  BRAND_WORDMARK,
  BRAND_X_HANDLE,
  BRAND_X_URL,
  brandDemoEmail,
  brandLegalEmail,
  brandPrivacyEmail,
  brandSupportEmail,
};

export function brandPlatformAdminEmail(): string {
  return platformOperatorEmails()[0] ?? `platform.admin@${BRAND_DOMAIN}`;
}
