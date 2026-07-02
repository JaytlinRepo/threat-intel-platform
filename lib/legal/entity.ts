import {
  BRAND_LEGAL_NAME,
  BRAND_NAME,
  brandLegalEmail,
  brandPrivacyEmail,
} from "@/lib/brand";

/** Legal entity details — override via env for your operating company. */
export function legalEntity() {
  return {
    name: BRAND_LEGAL_NAME,
    productName: process.env.LEGAL_PRODUCT_NAME?.trim() || BRAND_NAME,
    privacyEmail: brandPrivacyEmail(),
    legalEmail: brandLegalEmail(),
    dpoEmail: process.env.LEGAL_DPO_EMAIL?.trim() || brandPrivacyEmail(),
    address:
      process.env.LEGAL_ENTITY_ADDRESS?.trim() ||
      "United States (principal place of business on file with counsel)",
    governingLaw:
      process.env.LEGAL_GOVERNING_LAW?.trim() || "State of Delaware, United States",
    effectiveDate: process.env.LEGAL_EFFECTIVE_DATE?.trim() || "June 1, 2025",
  };
}
