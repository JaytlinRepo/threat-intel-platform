import { getAdapter } from "@/lib/connectors/registry";
import type { AdapterAuthField } from "@/lib/connectors/types";
import { credentialFieldsForEntry, getCatalogEntry } from "@/lib/integration-catalog";
import type { IntegrationKind } from "@/lib/types";

/** Auth fields from the wired adapter descriptor (single source of truth). */
export function integrationAuthFieldsForKind(kind: IntegrationKind): AdapterAuthField[] {
  const adapter = getAdapter(kind);
  if (adapter) return adapter.descriptor.authFields;
  const entry = getCatalogEntry(kind);
  return entry ? credentialFieldsForEntry(entry) : [];
}

export function requiredAuthFieldKeys(kind: IntegrationKind): string[] {
  return integrationAuthFieldsForKind(kind)
    .filter((f) => !f.optional)
    .map((f) => f.key);
}

export function mergeAuthConfig(
  existing: Record<string, string>,
  patch: Record<string, string>
): Record<string, string> {
  const merged = { ...existing };
  for (const [key, value] of Object.entries(patch)) {
    if (value.trim()) merged[key] = value.trim();
  }
  return merged;
}
