/** Legal entity details — override via env for your operating company. */
export function legalEntity() {
  return {
    name: process.env.LEGAL_ENTITY_NAME?.trim() || "ThreatGrid, Inc.",
    productName: process.env.LEGAL_PRODUCT_NAME?.trim() || "ThreatGrid",
    privacyEmail: process.env.LEGAL_PRIVACY_EMAIL?.trim() || "privacy@threatgrid.app",
    legalEmail: process.env.LEGAL_CONTACT_EMAIL?.trim() || "legal@threatgrid.app",
    dpoEmail: process.env.LEGAL_DPO_EMAIL?.trim() || "privacy@threatgrid.app",
    address:
      process.env.LEGAL_ENTITY_ADDRESS?.trim() ||
      "United States (principal place of business on file with counsel)",
    governingLaw:
      process.env.LEGAL_GOVERNING_LAW?.trim() || "State of Delaware, United States",
    effectiveDate: process.env.LEGAL_EFFECTIVE_DATE?.trim() || "June 1, 2025",
  };
}
