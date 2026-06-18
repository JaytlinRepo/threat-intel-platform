/** Shared env-var → auth field key heuristic (server + catalog). */
export function envVarToFieldKey(env: string): string {
  const lower = env.toLowerCase();
  if (lower.endsWith("_api_key") || lower.endsWith("_key")) return "apiKey";
  if (lower.endsWith("_api_token") || lower.endsWith("_token")) return "apiToken";
  if (lower.endsWith("_client_secret") || lower.endsWith("_secret")) return "clientSecret";
  if (lower.endsWith("_client_id")) return "clientId";
  if (lower.endsWith("_base_url") || lower.endsWith("_url")) return "baseUrl";
  if (lower.endsWith("_tenant_id")) return "tenantId";
  return env.toLowerCase().replace(/[^a-z0-9]+/g, "_");
}
