/**
 * Terminology — keep platform owner vs customer tenant roles distinct in all UI copy.
 *
 * - ThreatGrid platform admin: you (application owner). /ops, enrollment, vendor keys.
 * - Tenant admin: customer user with admin role inside one tenant only.
 */

export const THREATGRID_PLATFORM_ADMIN_TITLE = "ThreatGrid admin";
export const THREATGRID_PLATFORM_ADMIN_SUBTITLE =
  "Application owner console — not available to customer tenant admins.";

export const TENANT_ADMIN_ROLE_LABEL = "Tenant admin";
export const TENANT_USER_ROLE_LABEL = "User";

export const PLATFORM_ADMIN_ACCESS_DENIED =
  "ThreatGrid platform administrators only — customer tenant admins cannot access this area.";

export const CUSTOMER_TENANT_ADMIN_HINT =
  "First user with tenant admin role inside the customer environment (not ThreatGrid platform access).";
