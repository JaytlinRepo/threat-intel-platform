// RBAC — implements §7 of the design doc.
// Default deny. Bulk submission requires Senior Analyst. Promotion requires Senior Analyst.
// All submissions go through validation regardless of role.

import type { Role } from "./types";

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
  | "user.elevate"
  | "user.manage"
  | "settings.read"
  | "settings.write"
  | "integration.configure"
  | "service_principal.manage";

const ROLE_ACTIONS: Record<Role, Action[]> = {
  viewer: ["indicator.read", "case.read", "disposition.read", "audit.read_own"],
  analyst: [
    "indicator.read",
    "indicator.submit",
    "evidence.add",
    "case.read",
    "case.create",
    "case.dispose",
    "disposition.read",
    "audit.read_own",
  ],
  senior_analyst: [
    "indicator.read",
    "indicator.submit",
    "indicator.bulk_submit",
    "indicator.promote",
    "evidence.add",
    "case.read",
    "case.create",
    "case.assign",
    "case.dispose",
    "disposition.read",
    "disposition.update",
    "validation.override",
    "audit.read_own",
  ],
  cti_lead: [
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
    "audit.read_team",
    "user.elevate",
    "settings.read",
    "integration.configure",
  ],
  admin: [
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
    "audit.read_team",
    "audit.read_all",
    "user.elevate",
    "user.manage",
    "settings.read",
    "settings.write",
    "integration.configure",
    "service_principal.manage",
  ],
};

export function can(role: Role, action: Action): boolean {
  return ROLE_ACTIONS[role].includes(action);
}

export const ROLE_LABEL: Record<Role, string> = {
  viewer: "Viewer",
  analyst: "Analyst",
  senior_analyst: "Senior Analyst",
  cti_lead: "CTI Lead",
  admin: "Admin",
};

export const ROLE_SUMMARY: Record<Role, string> = {
  viewer: "Read-only across the platform. Cannot submit, modify, or dispose. Default for new users until elevated.",
  analyst: "Submit indicators through full validation, contribute evidence, work cases, mark dispositions on assigned cases.",
  senior_analyst:
    "Peer review authority — promote provisional submissions, override warnings, revise evidence, manage team watchlists.",
  cti_lead:
    "Full team visibility and management, intelligence requirement curation, role elevation, validation override visibility.",
  admin: "User management, platform configuration, integrations, tenant settings (BYOK, residency, retention), full audit visibility.",
};

export const ROLE_ORDER: Role[] = ["viewer", "analyst", "senior_analyst", "cti_lead", "admin"];
