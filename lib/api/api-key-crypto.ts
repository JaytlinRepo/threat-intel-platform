import { createHash, createHmac, randomBytes } from "node:crypto";

const KEY_PREFIX = "pk_live_";

/** OAuth token prefixes — access, refresh, and single-use authorization code. */
const OAUTH_ACCESS_PREFIX = "lat_";
const OAUTH_REFRESH_PREFIX = "lrt_";
const OAUTH_CODE_PREFIX = "lac_";

function apiKeyPepper(): string | null {
  const raw = process.env.API_KEY_PEPPER?.trim();
  return raw || null;
}

export function isPersonalApiKeySecret(value: string): boolean {
  return value.startsWith(KEY_PREFIX) && value.length >= KEY_PREFIX.length + 12;
}

/** Primary hash for new keys — HMAC-SHA256 when API_KEY_PEPPER is set (OWASP/NIST aligned). */
export function hashApiKeySecret(secret: string): string {
  const pepper = apiKeyPepper();
  if (pepper) {
    return createHmac("sha256", pepper).update(secret, "utf8").digest("hex");
  }
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

/** Candidate hashes for lookup — supports rotation from legacy SHA-256 to peppered HMAC. */
export function apiKeyLookupHashes(secret: string): string[] {
  const pepper = apiKeyPepper();
  const hashes = [createHash("sha256").update(secret, "utf8").digest("hex")];
  if (pepper) {
    hashes.unshift(createHmac("sha256", pepper).update(secret, "utf8").digest("hex"));
  }
  return [...new Set(hashes)];
}

export function generatePersonalApiKeyMaterial(): {
  id: string;
  secret: string;
  prefix: string;
  secretHash: string;
} {
  const id = `pak_${randomBytes(6).toString("hex")}`;
  const suffix = randomBytes(2).toString("hex");
  const secret = `${KEY_PREFIX}${randomBytes(12).toString("hex")}${suffix}`;
  return {
    id,
    secret,
    prefix: `${KEY_PREFIX}…${suffix}`,
    secretHash: hashApiKeySecret(secret),
  };
}

/** Bearer token presented on the MCP endpoint that is an OAuth access token. */
export function isOAuthAccessToken(value: string): boolean {
  return (
    value.startsWith(OAUTH_ACCESS_PREFIX) &&
    value.length >= OAUTH_ACCESS_PREFIX.length + 24
  );
}

/** Mint an opaque OAuth access token (`lat_…`) plus its at-rest hash. */
export function generateOAuthAccessToken(): { token: string; tokenHash: string } {
  const token = `${OAUTH_ACCESS_PREFIX}${randomBytes(32).toString("hex")}`;
  return { token, tokenHash: hashApiKeySecret(token) };
}

/** Mint an opaque OAuth refresh token (`lrt_…`) plus its at-rest hash. */
export function generateOAuthRefreshToken(): { token: string; tokenHash: string } {
  const token = `${OAUTH_REFRESH_PREFIX}${randomBytes(32).toString("hex")}`;
  return { token, tokenHash: hashApiKeySecret(token) };
}

/** Mint an opaque single-use authorization code (`lac_…`) plus its at-rest hash. */
export function generateOAuthAuthorizationCode(): { code: string; codeHash: string } {
  const code = `${OAUTH_CODE_PREFIX}${randomBytes(32).toString("hex")}`;
  return { code, codeHash: hashApiKeySecret(code) };
}

/** Hash an OAuth token/code for lookup — reuses the peppered-HMAC scheme. */
export function hashOAuthToken(value: string): string {
  return hashApiKeySecret(value);
}
