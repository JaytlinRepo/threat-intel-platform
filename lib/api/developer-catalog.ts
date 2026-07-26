import type { Action } from "@/lib/rbac";

/**
 * Canonical REST catalog for the Developers surface.
 * Keep route handlers and this list in sync — the page renders from here.
 */

export type DeveloperApiMethod = "GET" | "POST" | "PATCH" | "DELETE";

export interface DeveloperApiEndpoint {
  method: DeveloperApiMethod;
  path: string;
  summary: string;
  permission: Action | Action[];
  /** Query / path notes shown in the catalog. */
  notes?: string;
}

export const DEVELOPER_API_AUTH_NOTE =
  "Authenticate with Authorization: Bearer <personal_api_token_or_service_principal_secret>. Keys inherit the caller's role permissions. Requires persistence (DATABASE_URL).";

export const DEVELOPER_API_ENDPOINTS: DeveloperApiEndpoint[] = [
  {
    method: "GET",
    path: "/api/v1/indicators",
    summary: "List indicators in the tenant inventory (paginated).",
    permission: "indicator.read",
    notes: "Query: limit (1–100, default 50), cursor (page token)",
  },
  {
    method: "POST",
    path: "/api/v1/indicators",
    summary: "Submit an indicator with required analytical context.",
    permission: "indicator.submit",
  },
  {
    method: "GET",
    path: "/api/v1/indicators/:id",
    summary: "Fetch one indicator with attached evidence claims.",
    permission: "indicator.read",
  },
  {
    method: "PATCH",
    path: "/api/v1/indicators/:id",
    summary: "Update curation fields or transition state (published / deprecated).",
    permission: "indicator.promote",
    notes: 'Body: description?, tags?, activityClass?, state?: "published"|"deprecated"',
  },
  {
    method: "DELETE",
    path: "/api/v1/indicators/:id",
    summary: "Soft-delete an indicator by deprecating it. Evidence is retained.",
    permission: "indicator.deprecate",
  },
  {
    method: "GET",
    path: "/api/v1/evidence",
    summary: "List evidence claims (optionally filtered to one indicator).",
    permission: "indicator.read",
    notes: "Query: limit, cursor (page token), indicatorId. Evidence is append-only — no PATCH/DELETE.",
  },
  {
    method: "GET",
    path: "/api/v1/cases",
    summary: "List cases.",
    permission: "case.read",
    notes: "Query: limit, cursor (page token)",
  },
  {
    method: "POST",
    path: "/api/v1/cases",
    summary: "Create a case.",
    permission: "case.create",
  },
  {
    method: "GET",
    path: "/api/v1/cases/:id",
    summary: "Fetch one case.",
    permission: "case.read",
  },
  {
    method: "PATCH",
    path: "/api/v1/cases/:id",
    summary: "Update case assignment / status fields.",
    permission: "case.assign",
  },
  {
    method: "DELETE",
    path: "/api/v1/cases/:id",
    summary: "Soft-delete a case by moving it to cold. History is retained.",
    permission: "case.dispose",
  },
  {
    method: "GET",
    path: "/api/v1/dispositions",
    summary: "List closed-loop disposition outcomes.",
    permission: "disposition.read",
    notes: "Query: limit, cursor (page token), indicatorId",
  },
  {
    method: "GET",
    path: "/api/v1/sources",
    summary: "List contributing sources and reliability metadata.",
    permission: "indicator.read",
    notes: "Query: limit, cursor (page token)",
  },
  {
    method: "GET",
    path: "/api/v1/threat-groups",
    summary: "List threat group records.",
    permission: "indicator.read",
    notes: "Query: limit, cursor (page token)",
  },
  {
    method: "GET",
    path: "/api/v1/threat-groups/:id",
    summary: "Fetch one threat group.",
    permission: "indicator.read",
  },
  {
    method: "PATCH",
    path: "/api/v1/threat-groups/:id",
    summary: "Update threat group metadata (name, aliases, techniques).",
    permission: "indicator.promote",
  },
  {
    method: "GET",
    path: "/api/v1/campaigns",
    summary: "List campaigns.",
    permission: "indicator.read",
    notes: "Query: limit, cursor (page token)",
  },
  {
    method: "GET",
    path: "/api/v1/campaigns/:id",
    summary: "Fetch one campaign.",
    permission: "indicator.read",
  },
  {
    method: "PATCH",
    path: "/api/v1/campaigns/:id",
    summary: "Update campaign fields.",
    permission: "indicator.promote",
  },
  {
    method: "DELETE",
    path: "/api/v1/campaigns/:id",
    summary: "Hard-delete a campaign record.",
    permission: "indicator.deprecate",
  },
  {
    method: "GET",
    path: "/api/v1/audit",
    summary: "List audit events (own events unless admin).",
    permission: ["audit.read_own", "audit.read_all"],
    notes: "Query: limit, cursor (page token). Audit is append-only — no PATCH/DELETE.",
  },
  {
    method: "GET",
    path: "/api/v1/users/me",
    summary: "Export the authenticated user's personal data (GDPR Art. 15).",
    permission: "settings.read",
  },
  {
    method: "POST",
    path: "/api/v1/verdicts",
    summary: "Compute an OEM verdict for one observable (unique-observable meter).",
    permission: "indicator.read",
    notes: "Headers: Idempotency-Key. Body: type, value, format?=json|stix. Sandbox: pk_test_.",
  },
  {
    method: "GET",
    path: "/api/v1/verdicts/:id",
    summary: "Retrieve a previously computed OEM verdict.",
    permission: "indicator.read",
  },
  {
    method: "POST",
    path: "/api/v1/verdicts/:id/outcome",
    summary: "Report resolution outcome — free, unmetered.",
    permission: "indicator.read",
  },
  {
    method: "POST",
    path: "/api/v1/batches",
    summary: "Submit an async batch of observables (202 + poll).",
    permission: "indicator.read",
  },
  {
    method: "GET",
    path: "/api/v1/batches/:id",
    summary: "Poll batch job status.",
    permission: "indicator.read",
  },
  {
    method: "GET",
    path: "/api/v1/batches/:id/results",
    summary: "Retrieve completed batch verdicts.",
    permission: "indicator.read",
  },
  {
    method: "GET",
    path: "/api/v1/usage",
    summary: "Unique-observable usage for the current billing month.",
    permission: "indicator.read",
  },
  {
    method: "GET",
    path: "/api/v1/openapi",
    summary: "Published OpenAPI 3.0 document (unauthenticated).",
    permission: "settings.read",
  },
];
