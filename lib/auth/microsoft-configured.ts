import { getAuthSecret } from "./auth-secret";

/**
 * Lookup Microsoft OAuth (personal + org accounts via tenant "common").
 * Separate from enterprise ENTRA_* single-tenant SSO.
 */
export function microsoftAuthConfigured(): boolean {
  return Boolean(
    process.env.MICROSOFT_CLIENT_ID?.trim() &&
      process.env.MICROSOFT_CLIENT_SECRET?.trim() &&
      getAuthSecret()
  );
}

const GUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Azure tenant for Lookup Microsoft OAuth.
 * Prefer `common` (personal + work). Accept a bare directory GUID if set.
 * Reject pasted values like `common<guid>`.
 */
export function microsoftLookupTenantId(): string {
  const raw = process.env.MICROSOFT_TENANT_ID?.trim() || "common";
  if (raw === "common" || raw === "organizations" || raw === "consumers") {
    return raw;
  }
  if (GUID_RE.test(raw)) return raw;
  if (raw.startsWith("common") && GUID_RE.test(raw.slice("common".length))) {
    console.warn(
      '[auth] MICROSOFT_TENANT_ID looks like "common" glued to a directory GUID; using "common"'
    );
    return "common";
  }
  console.warn(
    `[auth] Invalid MICROSOFT_TENANT_ID=${JSON.stringify(raw)}; falling back to "common"`
  );
  return "common";
}

export function microsoftClientId(): string | null {
  const id = process.env.MICROSOFT_CLIENT_ID?.trim();
  return id || null;
}
