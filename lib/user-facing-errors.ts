import { AdapterError } from "@/lib/connectors/types";
import { BRAND_NAME } from "@/lib/brand";
import { credentialFieldsForEntry, getCatalogEntry } from "@/lib/integration-catalog";
import type { IntegrationKind } from "@/lib/types";

export type UserFacingErrorContext =
  | "enrichment"
  | "enrichment_source"
  | "connection_test"
  | "connector_sync"
  | "splunk"
  | "agent"
  | "save_credentials"
  | "legal"
  | "permission"
  | "generic";

const EXACT_MESSAGES: Record<string, string> = {
  "Permission denied": "You don't have permission to do that.",
  Unauthorized: "Sign in to continue.",
  "Tenant rate limit exceeded": "Too many requests right now. Wait a moment and try again.",
  "Connection test cancelled.": "Connection test was cancelled.",
  "Connection test failed.": "Couldn't verify the connection. Check your credentials and try again.",
  "Enrichment failed.": "Couldn't refresh vendor data. Try again in a moment.",
  "Splunk query failed.": "Couldn't run the Splunk search. Try again in a moment.",
  "Acceptance failed": "Couldn't save your acceptance. Try again.",
  "Failed to save connector credentials.": "Couldn't save connector credentials. Try again.",
  "Indicator brief generation timed out": "Brief generation took too long. Try again.",
};

const USER_FACING_PATTERNS = [
  /rejected the (API key|client credentials|search API token|Auth-Key)/i,
  /Azure AD rejected the client credentials/i,
  /CrowdStrike rejected the client credentials/i,
  /Splunk rejected the search API token/i,
  /GreyNoise Community lookup/i,
  /GreyNoise Community has no internet noise/i,
  /GreyNoise enrichment is not available/i,
  /Vendor enrichment is not available/i,
  /Source returned no records/i,
  /Integration not wired yet/i,
  /Complete all required credential fields/i,
  /Connected to /i,
  /Manual refresh is limited/i,
  /Enter a Splunk search/i,
  /Sign-in failed/i,
  /Your Microsoft account signed in/i,
  /Microsoft denied access/i,
  /Microsoft sign-in failed/i,
  /no matching user exists/i,
  /Couldn't generate a draft/i,
  /Azure OpenAI is not configured/i,
  /Sign in to configure connectors/i,
  /Indicator or user not found/i,
  /Enrichment refreshed for /i,
  /Credentials saved/i,
  /will verify/i,
  /Add credentials to connect/i,
  /Connection paused by admin/i,
  /Upstream timeout/i,
  /Slow response from Panorama/i,
  /OAuth token refresh failed/i,
  /re-authenticate/i,
];

function humanizeFieldKey(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .replace(/\bId\b/g, "ID")
    .replace(/\bApi\b/g, "API")
    .replace(/\bUrl\b/g, "URL")
    .replace(/^./, (c) => c.toUpperCase());
}

function hasTechnicalSignals(message: string): boolean {
  if (/\bHTTP\s*\d{3}\b/i.test(message)) return true;
  if (/\b(returned|status|endpoint)\b/i.test(message) && /\b\d{3}\b/.test(message)) return true;
  if (/No adapter registered/i.test(message)) return true;
  if (/does not support push/i.test(message)) return true;
  if (/Unsupported push action/i.test(message)) return true;
  if (/Missing required field/i.test(message)) return true;
  if (/\b[a-z]+Id\b/.test(message)) return true;
  if (/OAuth|token endpoint|DATABASE_URL|ENTRA_|AUTH_SECRET|AZURE_/i.test(message)) return true;
  if (/Permission denied|Unauthorized|Tenant rate limit exceeded/i.test(message)) return true;
  if (/workspaceId/i.test(message)) return true;
  if (/pull cancelled/i.test(message)) return true;
  if (/Connection test is not available for/i.test(message)) return true;
  if (/Already cleared \(404\)/i.test(message)) return true;
  if (/rate limit reached for the hour/i.test(message)) return true;
  if (message.includes('"') && /kind|adapter/i.test(message)) return true;
  return false;
}

export function isAlreadyUserFacing(message: string): boolean {
  const trimmed = message.trim();
  if (!trimmed) return false;
  if (EXACT_MESSAGES[trimmed]) return true;
  if (hasTechnicalSignals(trimmed)) return false;
  if (USER_FACING_PATTERNS.some((pattern) => pattern.test(trimmed))) return true;
  return trimmed.length <= 160;
}

function adapterErrorMessage(err: AdapterError, vendorName?: string): string {
  const vendor = vendorName?.trim() || "This source";
  switch (err.kind) {
    case "auth":
      if (/rejected/i.test(err.message)) return err.message;
      return `${vendor} rejected the credentials. Check your API key or connector settings.`;
    case "rate_limit":
      return `${vendor} is temporarily rate-limited. Try again later.`;
    case "transient":
      return `${vendor} didn't respond. Try again in a few minutes.`;
    case "permanent":
      return `${vendor} couldn't look up this indicator.`;
  }
}

function fallbackForContext(context: UserFacingErrorContext, vendorName?: string): string {
  switch (context) {
    case "enrichment":
    case "enrichment_source":
      return vendorName
        ? `${vendorName} couldn't be reached. Try again in a moment.`
        : "Couldn't load vendor data. Try again in a moment.";
    case "connection_test":
      return "Couldn't verify the connection. Check your credentials and try again.";
    case "connector_sync":
      return `Sync didn't complete. ${BRAND_NAME} will retry automatically.`;
    case "splunk":
      return "Couldn't run the Splunk search. Try again in a moment.";
    case "agent":
      return "That action couldn't be completed. Try again in a moment.";
    case "save_credentials":
      return "Couldn't save connector credentials. Try again.";
    case "legal":
      return "Couldn't save your acceptance. Try again.";
    case "permission":
      return "You don't have permission to do that.";
    case "generic":
      return "Something went wrong. Try again in a moment.";
  }
}

/** Map a thrown value or raw string to analyst-safe copy for UI surfaces. */
export function userFacingError(
  err: unknown,
  context: UserFacingErrorContext,
  opts?: { vendorName?: string }
): string {
  if (err instanceof AdapterError) {
    return adapterErrorMessage(err, opts?.vendorName);
  }

  const raw =
    typeof err === "string"
      ? err
      : err instanceof Error
        ? err.message
        : err == null
          ? ""
          : String(err);

  const trimmed = raw.trim();
  if (!trimmed) return fallbackForContext(context, opts?.vendorName);

  if (EXACT_MESSAGES[trimmed]) return EXACT_MESSAGES[trimmed];
  if (isAlreadyUserFacing(trimmed)) return trimmed;

  return fallbackForContext(context, opts?.vendorName);
}

/** Sanitize stored sync / connector error text before rendering. */
export function userFacingSyncError(
  message: string | undefined | null,
  opts?: { vendorName?: string }
): string | undefined {
  if (!message?.trim()) return undefined;
  if (isAlreadyUserFacing(message)) return message.trim();
  return userFacingError(message, "connector_sync", opts);
}

export function userFacingMissingCredentialFields(
  kind: IntegrationKind,
  missingKeys: string[]
): string {
  if (missingKeys.length === 0) {
    return "Complete all required credential fields.";
  }

  const fields = (() => {
    const entry = getCatalogEntry(kind);
    return entry ? credentialFieldsForEntry(entry) : [];
  })();
  const labels = missingKeys.map(
    (key) => fields.find((field) => field.key === key)?.label ?? humanizeFieldKey(key)
  );

  if (labels.length === 1) {
    return `Enter ${labels[0]} to continue.`;
  }

  return `Complete the required fields: ${labels.join(", ")}.`;
}
