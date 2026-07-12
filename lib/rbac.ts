// RBAC — three roles. User and Developer do the work; Developer also sees the
// API catalog. Admin gets configuration + security rights on top. Every
// submission still passes validation regardless of role (per §7.4 — role
// doesn't bypass validation).

import type { Role, User } from "./types";
import { BRAND_NAME } from "./brand";

export type Action =
  | "indicator.read"
  | "indicator.submit"
  | "indicator.bulk_submit"
  | "indicator.promote"
  | "indicator.deprecate"
  | "evidence.add"
  | "case.read"
  | "case.create"
  | "case.assign"
  | "case.dispose"
  | "disposition.read"
  | "disposition.update"
  | "validation.override"
  | "audit.read_own"
  | "audit.read_team"
  | "audit.read_all"
  | "user.manage"
  | "settings.read"
  | "settings.write"
  | "integration.configure"
  | "service_principal.manage";

// User = full operational access. Developer = User + API catalog. Admin =
// User + configuration + audit-all + user/integration/secret management.
const USER_ACTIONS: Action[] = [
  "indicator.read",
  "indicator.submit",
  "indicator.bulk_submit",
  "indicator.promote",
  "indicator.deprecate",
  "evidence.add",
  "case.read",
  "case.create",
  "case.assign",
  "case.dispose",
  "disposition.read",
  "disposition.update",
  "validation.override",
  "audit.read_own",
  "settings.read",
];

const ADMIN_ACTIONS: Action[] = [
  ...USER_ACTIONS,
  "audit.read_team",
  "audit.read_all",
  "user.manage",
  "settings.write",
  "integration.configure",
  "service_principal.manage",
];

const ROLE_ACTIONS: Record<Role, Action[]> = {
  user: USER_ACTIONS,
  developer: USER_ACTIONS,
  admin: ADMIN_ACTIONS,
};

export function can(role: Role, action: Action): boolean {
  return ROLE_ACTIONS[role].includes(action);
}

/** Developers catalog + REST API reference — not granted to plain User or Admin. */
export function isDeveloperRole(role: Role | null | undefined): boolean {
  return role === "developer";
}

export function canAccessDeveloperConsole(user: Pick<User, "role"> | null | undefined): boolean {
  return isDeveloperRole(user?.role);
}

export const ROLE_LABEL: Record<Role, string> = {
  user: "User",
  developer: "Developer",
  admin: "Tenant admin",
};

export const ROLE_SUMMARY: Record<Role, string> = {
  user: "Full operational access within your tenant. Submit indicators, work cases, mark dispositions, review peers, override warnings.",
  developer: `Same operational access as User, plus the Developers catalog for ${BRAND_NAME} REST API endpoints. Assigned via identity provider.`,
  admin: `Tenant-wide settings for your organization — connectors, team permissions, and identity. Does not grant ${BRAND_NAME} platform admin access.`,
};

export const ROLE_ORDER: Role[] = ["user", "developer", "admin"];

const READ_ACTIONS: Action[] = [
  "indicator.read",
  "case.read",
  "disposition.read",
  "audit.read_own",
  "settings.read",
];

const EDIT_ACTIONS: Action[] = [
  "indicator.promote",
  "indicator.deprecate",
  "evidence.add",
  "case.create",
  "case.assign",
  "case.dispose",
  "disposition.update",
  "validation.override",
];

const SUBMIT_ACTIONS: Action[] = ["indicator.submit", "indicator.bulk_submit"];

export type UserPermissionSlice = Pick<
  User,
  "role" | "canRead" | "canEdit" | "canSubmitIndicators"
>;

/** View workbench, indicators, cases, and intelligence. Default on for role User. */
export function canRead(user: UserPermissionSlice | null | undefined): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  return user.canRead !== false;
}

/** Promote, deprecate, curate, refresh enrichment, and mutate cases. Default on for role User. */
export function canEdit(user: UserPermissionSlice | null | undefined): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (!canRead(user)) return false;
  return user.canEdit !== false;
}

// Per-user submit gate. Admin role implies true; non-admins must have the
// canSubmitIndicators flag set explicitly. Granted by admins in the team
// management surface. Requires edit permission.
export function canSubmit(user: User | null | undefined): boolean {
  if (!user) return false;
  if (user.role === "admin") return true;
  if (!canEdit(user)) return false;
  return user.canSubmitIndicators === true;
}

/** Role + per-user flags — use instead of can(role, action) for operational checks. */
export function canUser(user: User | null | undefined, action: Action): boolean {
  if (!user) return false;
  if (!can(user.role, action)) return false;
  if (user.role === "admin") return true;
  if (READ_ACTIONS.includes(action) && !canRead(user)) return false;
  if (EDIT_ACTIONS.includes(action) && !canEdit(user)) return false;
  if (SUBMIT_ACTIONS.includes(action) && !canSubmit(user)) return false;
  return true;
}
