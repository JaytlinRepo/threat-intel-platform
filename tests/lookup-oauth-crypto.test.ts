import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  isOAuthAccessToken,
  isPersonalApiKeySecret,
  generateOAuthAccessToken,
  generateOAuthRefreshToken,
  generateOAuthAuthorizationCode,
  hashOAuthToken,
} from "@/lib/api/api-key-crypto";
import { verifyPkceS256 } from "@/lib/lookup/oauth/service";
import {
  decodeAuthorizeReq,
  extractAuthorizeParams,
  buildClientRedirect,
} from "@/lib/lookup/oauth/authorize-request";

function s256Challenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

describe("OAuth token format helpers", () => {
  it("mints access tokens with the lat_ prefix that pass detection", () => {
    const { token } = generateOAuthAccessToken();
    expect(token.startsWith("lat_")).toBe(true);
    expect(isOAuthAccessToken(token)).toBe(true);
  });

  it("does not confuse OAuth access tokens with personal API keys", () => {
    const { token } = generateOAuthAccessToken();
    expect(isPersonalApiKeySecret(token)).toBe(false);

    const refresh = generateOAuthRefreshToken().token;
    // Refresh tokens must never authenticate on the MCP path.
    expect(isOAuthAccessToken(refresh)).toBe(false);
    expect(refresh.startsWith("lrt_")).toBe(true);
  });

  it("mints authorization codes with the lac_ prefix", () => {
    const { code } = generateOAuthAuthorizationCode();
    expect(code.startsWith("lac_")).toBe(true);
    // A code is not a bearer access token.
    expect(isOAuthAccessToken(code)).toBe(false);
  });

  it("hashes deterministically and hides the raw token", () => {
    const { token, tokenHash } = generateOAuthAccessToken();
    expect(hashOAuthToken(token)).toBe(tokenHash);
    expect(tokenHash).not.toContain(token);
  });

  it("rejects short/garbage bearer values", () => {
    expect(isOAuthAccessToken("lat_")).toBe(false);
    expect(isOAuthAccessToken("lat_short")).toBe(false);
    expect(isOAuthAccessToken("Bearer lat_xxxx")).toBe(false);
  });
});

describe("PKCE S256 verification", () => {
  it("accepts a verifier whose S256 challenge matches", () => {
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    expect(verifyPkceS256(verifier, s256Challenge(verifier))).toBe(true);
  });

  it("rejects a mismatched verifier", () => {
    const challenge = s256Challenge("the-real-verifier");
    expect(verifyPkceS256("a-different-verifier", challenge)).toBe(false);
  });

  it("rejects when lengths differ (no plaintext fallback)", () => {
    expect(verifyPkceS256("x", "short")).toBe(false);
  });
});

describe("authorize-request param handling", () => {
  const query = new URLSearchParams({
    response_type: "code",
    client_id: "lcl_abc",
    redirect_uri: "https://client.example/cb",
    code_challenge: "chal",
    code_challenge_method: "S256",
    state: "xyz",
  }).toString();

  it("round-trips the base64url req pack", () => {
    const pack = Buffer.from(query).toString("base64url");
    const decoded = decodeAuthorizeReq(pack);
    expect(decoded.get("client_id")).toBe("lcl_abc");
    expect(decoded.get("redirect_uri")).toBe("https://client.example/cb");
    expect(decoded.get("state")).toBe("xyz");
  });

  it("extracts params from a req pack", () => {
    const pack = Buffer.from(query).toString("base64url");
    const params = extractAuthorizeParams({ req: pack });
    expect(params.clientId).toBe("lcl_abc");
    expect(params.redirectUri).toBe("https://client.example/cb");
    expect(params.responseType).toBe("code");
    expect(params.state).toBe("xyz");
  });

  it("extracts params from the raw query when no pack is present", () => {
    const params = extractAuthorizeParams({
      response_type: "code",
      client_id: "lcl_direct",
      redirect_uri: "https://client.example/cb",
      code_challenge: "chal",
    });
    expect(params.clientId).toBe("lcl_direct");
    expect(params.codeChallengeMethod).toBe("S256");
    expect(params.state).toBeNull();
  });

  it("builds client redirects preserving code and state", () => {
    const url = buildClientRedirect("https://client.example/cb", {
      code: "lac_123",
      state: "xyz",
    });
    const parsed = new URL(url);
    expect(parsed.searchParams.get("code")).toBe("lac_123");
    expect(parsed.searchParams.get("state")).toBe("xyz");
    expect(parsed.searchParams.get("error")).toBeNull();
  });

  it("builds client redirects carrying an error", () => {
    const url = buildClientRedirect("https://client.example/cb", {
      error: "access_denied",
      state: "xyz",
    });
    const parsed = new URL(url);
    expect(parsed.searchParams.get("error")).toBe("access_denied");
    expect(parsed.searchParams.get("code")).toBeNull();
  });
});
