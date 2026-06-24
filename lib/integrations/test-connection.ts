import { AdapterError } from "@/lib/connectors/types";
import { hasAdapterCredentials } from "@/lib/enrichment/credentials";
import { mergeAuthConfig, requiredAuthFieldKeys } from "@/lib/integrations/auth-fields";
import type { IntegrationKind } from "@/lib/types";

export type TestConnectionResult = {
  ok: boolean;
  message: string;
};

const DEFENDER_LOGIN = "https://login.microsoftonline.com";
const DEFENDER_SCOPE = "https://api.security.microsoft.com/.default";
const CROWDSTRIKE_DEFAULT = "https://api.crowdstrike.com";

export async function testIntegrationConnection(
  kind: IntegrationKind,
  config: Record<string, string>,
  signal?: AbortSignal
): Promise<TestConnectionResult> {
  const merged = mergeAuthConfig({}, config);

  if (!hasAdapterCredentials(kind, merged)) {
    const missing = requiredAuthFieldKeys(kind).filter((k) => !merged[k]?.trim());
    return {
      ok: false,
      message:
        missing.length > 0
          ? `Missing required field${missing.length === 1 ? "" : "s"}: ${missing.join(", ")}`
          : "Complete all required credential fields.",
    };
  }

  try {
    switch (kind) {
      case "defender_xdr":
        await testDefender(merged, signal);
        return { ok: true, message: "Connected to Microsoft Defender XDR." };
      case "crowdstrike_falcon":
        await testCrowdStrike(merged, signal);
        return { ok: true, message: "Connected to CrowdStrike Falcon." };
      case "splunk_es":
        await testSplunk(merged, signal);
        return { ok: true, message: "Connected to Splunk Search API." };
      default:
        return { ok: false, message: `Connection test is not available for ${kind}.` };
    }
  } catch (err) {
    if (err instanceof AdapterError) {
      return { ok: false, message: err.message };
    }
    if (signal?.aborted) {
      return { ok: false, message: "Connection test cancelled." };
    }
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Connection test failed.",
    };
  }
}

async function testDefender(config: Record<string, string>, signal?: AbortSignal): Promise<void> {
  const tenantId = config.tenantId?.trim();
  const clientId = config.clientId?.trim();
  const clientSecret = config.clientSecret?.trim();
  if (!tenantId || !clientId || !clientSecret) {
    throw new AdapterError("auth", "Azure AD tenant ID, client ID, and secret are required.");
  }

  const res = await fetch(`${DEFENDER_LOGIN}/${tenantId}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: clientId,
      client_secret: clientSecret,
      scope: DEFENDER_SCOPE,
    }).toString(),
    signal,
  });

  if (res.status === 401 || res.status === 400) {
    throw new AdapterError("auth", "Azure AD rejected the client credentials.");
  }
  if (!res.ok) {
    throw new AdapterError("transient", `Azure AD token endpoint returned ${res.status}.`);
  }

  const body = (await res.json()) as { access_token?: string };
  if (!body.access_token) {
    throw new AdapterError("auth", "Azure AD did not return an access token.");
  }
}

async function testCrowdStrike(
  config: Record<string, string>,
  signal?: AbortSignal
): Promise<void> {
  const clientId = config.clientId?.trim();
  const clientSecret = config.clientSecret?.trim();
  const base = (config.apiBaseUrl?.trim() || CROWDSTRIKE_DEFAULT).replace(/\/$/, "");
  if (!clientId || !clientSecret) {
    throw new AdapterError("auth", "API client ID and secret are required.");
  }

  const res = await fetch(`${base}/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
    }).toString(),
    signal,
  });

  if (res.status === 401 || res.status === 400) {
    throw new AdapterError("auth", "CrowdStrike rejected the client credentials.");
  }
  if (!res.ok) {
    throw new AdapterError("transient", `CrowdStrike token endpoint returned ${res.status}.`);
  }

  const body = (await res.json()) as { access_token?: string };
  if (!body.access_token) {
    throw new AdapterError("auth", "CrowdStrike did not return an access token.");
  }
}

async function testSplunk(config: Record<string, string>, signal?: AbortSignal): Promise<void> {
  const searchApiUrl = config.searchApiUrl?.trim();
  const searchToken = config.searchToken?.trim();
  if (!searchApiUrl || !searchToken) {
    throw new AdapterError("auth", "Search API URL and token are required.");
  }

  const base = searchApiUrl.replace(/\/$/, "");
  const res = await fetch(`${base}/services/server/info?output_mode=json`, {
    headers: { authorization: `Bearer ${searchToken}` },
    signal,
  });

  if (res.status === 401 || res.status === 403) {
    throw new AdapterError("auth", "Splunk rejected the search API token.");
  }
  if (!res.ok) {
    throw new AdapterError("transient", `Splunk server info returned ${res.status}.`);
  }
}
