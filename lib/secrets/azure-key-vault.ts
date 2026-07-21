import type { SecretVault } from "./types";

let cachedToken: { value: string; expiresAt: number } | null = null;

function vaultUrl(): string {
  const url = process.env.AZURE_KEY_VAULT_URL?.trim();
  if (!url) throw new Error("AZURE_KEY_VAULT_URL is not configured");
  return url.replace(/\/$/, "");
}

function secretName(tenantId: string, scope: string, fieldKey: string): string {
  const raw = `${tenantId}--${scope}--${fieldKey}`.replace(/[^a-zA-Z0-9-]/g, "-");
  return raw.slice(0, 127);
}

async function accessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.value;
  }
  const tenant = process.env.AZURE_TENANT_ID ?? process.env.ENTRA_TENANT_ID;
  const clientId = process.env.AZURE_CLIENT_ID ?? process.env.ENTRA_CLIENT_ID;
  const clientSecret = process.env.AZURE_CLIENT_SECRET ?? process.env.ENTRA_CLIENT_SECRET;
  if (!tenant || !clientId || !clientSecret) {
    throw new Error("Azure Key Vault credentials are not configured");
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: "https://vault.azure.net/.default",
    grant_type: "client_credentials",
  });

  const res = await fetch(
    `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
    { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body }
  );
  if (!res.ok) throw new Error(`Azure token request failed: ${res.status}`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = {
    value: json.access_token,
    expiresAt: Date.now() + json.expires_in * 1000,
  };
  return json.access_token;
}

async function getSecretValue(name: string): Promise<string | null> {
  const token = await accessToken();
  const res = await fetch(
    `${vaultUrl()}/secrets/${encodeURIComponent(name)}?api-version=7.4`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Key Vault read failed: ${res.status}`);
  const json = (await res.json()) as { value: string };
  return json.value;
}

async function setSecretValue(name: string, value: string): Promise<void> {
  const token = await accessToken();
  const res = await fetch(
    `${vaultUrl()}/secrets/${encodeURIComponent(name)}?api-version=7.4`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ value }),
    }
  );
  if (!res.ok) throw new Error(`Key Vault write failed: ${res.status}`);
}

export const azureKeyVault: SecretVault = {
  async readScope(tenantId, scope) {
    // Field keys are discovered via a manifest row stored in env INTEGRATION_SECRET_FIELDS
    // or by attempting known keys from catalog — for v1 we store a manifest secret.
    const manifestName = secretName(tenantId, scope, "__manifest__");
    const manifest = await getSecretValue(manifestName);
    if (!manifest) return {};
    const keys = manifest.split(",").map((k) => k.trim()).filter(Boolean);
    const values = await Promise.all(
      keys.map((fieldKey) => getSecretValue(secretName(tenantId, scope, fieldKey)))
    );
    const out: Record<string, string> = {};
    for (let i = 0; i < keys.length; i += 1) {
      const value = values[i];
      if (value) out[keys[i]!] = value;
    }
    return out;
  },

  async writeScope(tenantId, scope, fields) {
    const existing = await this.readScope(tenantId, scope);
    const merged = { ...existing };
    const keys = new Set(Object.keys(existing));
    for (const [fieldKey, value] of Object.entries(fields)) {
      const trimmed = value.trim();
      if (!trimmed) continue;
      merged[fieldKey] = trimmed;
      keys.add(fieldKey);
      await setSecretValue(secretName(tenantId, scope, fieldKey), trimmed);
    }
    await setSecretValue(secretName(tenantId, scope, "__manifest__"), [...keys].join(","));
    return merged;
  },

  async deleteScope(tenantId, scope) {
    const existing = await this.readScope(tenantId, scope);
    for (const fieldKey of Object.keys(existing)) {
      // Azure KV soft-delete — best-effort purge not required for prototype.
      await setSecretValue(secretName(tenantId, scope, fieldKey), "");
    }
    await setSecretValue(secretName(tenantId, scope, "__manifest__"), "");
  },
};

export function azureKeyVaultConfigured(): boolean {
  return Boolean(process.env.AZURE_KEY_VAULT_URL?.trim());
}
