import type { User } from "./types";
import { TENANT_THREATGRID_INTERNAL } from "./tenants/registry";

export { TENANT_THREATGRID_INTERNAL };

export const PLATFORM_ADMIN_DEMO_USER_ID = "u_threatgrid_platform_admin";

/** Default email — override with PLATFORM_OPERATOR_EMAILS in env. */
export const PLATFORM_ADMIN_EMAIL =
  process.env.PLATFORM_OPERATOR_EMAILS?.split(",")[0]?.trim() ||
  "platform.admin@threatgrid.app";

export const PLATFORM_ADMIN_DEMO_USER: User = {
  id: PLATFORM_ADMIN_DEMO_USER_ID,
  fullName: "ThreatGrid Platform Admin",
  email: PLATFORM_ADMIN_EMAIL,
  role: "user",
  positionTitle: "Application owner",
  team: "ThreatGrid",
  canRead: true,
  canEdit: true,
  canSubmitIndicators: false,
};
