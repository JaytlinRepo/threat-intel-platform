// RBAC — two roles. User does the work; Admin gets configuration + security
// rights on top. Every submission still passes validation regardless of role
// (per §7.4 — role doesn't bypass validation).

import type { Role, User } from "./types";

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

// User = full operational access. Admin = User + configuration + audit-all +
// user/integration/secret management.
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
  admin: ADMIN_ACTIONS,
};

export function can(role: Role, action: Action): boolean {
  return ROLE_ACTIONS[role].includes(action);
}

export const ROLE_LABEL: Record<Role, string> = {
  user: "User",
  admin: "Admin",
};

export const ROLE_SUMMARY: Record<Role, string> = {
  user: "Full operational access. Submit indicators, work cases, mark dispositions, review peers, override warnings.",
  admin: "Everything a User can do, plus identity, integrations, service principals, audit destination, and platform settings.",
};

export const ROLE_ORDER: Role[] = ["user", "admin"];

// Per-user submit gate. Admin role implies true; non-admins must have the
// canSubmitIndicators flag set explicitly. Granted by admins in the team
// management surface. The wider rbac action enum still has "indicator.submit"
// for legacy callers, but new code should use canSubmit() directly.
export function canSubmit(user: User): boolean {
  if (user.role === "admin") return true;
  return user.canSubmitIndicators === true;
}
