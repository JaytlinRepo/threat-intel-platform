import type { User } from "./types";
import { TENANT_THREATGRID_INTERNAL } from "./tenants/registry";
import { BRAND_NAME, brandPlatformAdminEmail } from "./brand";

export { TENANT_THREATGRID_INTERNAL };

export const PLATFORM_ADMIN_DEMO_USER_ID = "u_threatgrid_platform_admin";

/** Default email — override with PLATFORM_OPERATOR_EMAILS in env. */
export const PLATFORM_ADMIN_EMAIL = brandPlatformAdminEmail();

export const PLATFORM_ADMIN_DEMO_USER: User = {
  id: PLATFORM_ADMIN_DEMO_USER_ID,
  fullName: `${BRAND_NAME} Platform Admin`,
  email: PLATFORM_ADMIN_EMAIL,
  role: "user",
  positionTitle: "Application owner",
  team: BRAND_NAME,
  canRead: true,
  canEdit: true,
  canSubmitIndicators: false,
};
