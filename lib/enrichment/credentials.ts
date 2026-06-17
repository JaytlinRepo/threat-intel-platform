import { getAdapter } from "../connectors/registry";
import { resolveCredentialsForKind } from "../integration-credentials";
import type { Integration, IntegrationKind } from "../types";

/** True when every secret auth field on the adapter has a non-empty value. */
export function hasAdapterCredentials(
  kind: IntegrationKind,
  config: Record<string, unknown>
): boolean {
  const adapter = getAdapter(kind);
  if (!adapter) return false;
  const secretFields = adapter.descriptor.authFields.filter((f) => f.kind === "secret");
  if (secretFields.length === 0) return true;
  return secretFields.every((f) => {
    const v = config[f.key];
    return typeof v === "string" && v.trim().length > 0;
  });
}

export function enrichmentConfigForKind(
  kind: IntegrationKind,
  integrations: Integration[]
): Record<string, string> {
  const ids = integrations.filter((i) => i.kind === kind).map((i) => i.id);
  return resolveCredentialsForKind(kind, ids);
}
