import { beforeEach, describe, expect, it, vi } from "vitest";

// validatePlatformAuthorizeRequest resolves the registered client from the DB;
// only that lookup is mocked. Everything else under test is pure.
vi.mock("@/lib/lookup/oauth/service", () => ({
  loadClient: vi.fn(),
}));

const REQ = new Request("https://intellescope.io/api/enterprise/mcp");

describe("Platform OAuth discovery metadata", () => {
  it("advertises the path-based platform issuer and platform scope on the AS document", async () => {
    const { buildPlatformAuthorizationServerMetadata } = await import(
      "@/lib/platform/oauth/config"
    );
    const meta = buildPlatformAuthorizationServerMetadata(REQ);
    expect(meta.issuer).toBe("https://intellescope.io/platform");
    expect(meta.authorization_endpoint).toBe(
      "https://intellescope.io/platform/oauth/authorize"
    );
    // Token / registration / revocation reuse the scope-agnostic Lookup endpoints.
    expect(meta.token_endpoint).toBe("https://intellescope.io/api/lookup/oauth/token");
    expect(meta.registration_endpoint).toBe(
      "https://intellescope.io/api/lookup/oauth/register"
    );
    expect(meta.scopes_supported).toEqual(["platform"]);
    expect(meta.code_challenge_methods_supported).toEqual(["S256"]);
  });

  it("points the protected-resource document at the platform issuer and resource", async () => {
    const { buildPlatformProtectedResourceMetadata } = await import(
      "@/lib/platform/oauth/config"
    );
    const meta = buildPlatformProtectedResourceMetadata(REQ);
    expect(meta.resource).toBe("https://intellescope.io/api/enterprise/mcp");
    expect(meta.authorization_servers).toEqual(["https://intellescope.io/platform"]);
    expect(meta.scopes_supported).toEqual(["platform"]);
  });
});

describe("Platform authorize request handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("defaults an absent scope to empty (not the Lookup scope) so it normalizes to platform", async () => {
    const { extractPlatformAuthorizeParams } = await import(
      "@/lib/platform/oauth/authorize-request"
    );
    const params = extractPlatformAuthorizeParams({
      response_type: "code",
      client_id: "lcl_x",
      redirect_uri: "https://client.example/cb",
      code_challenge: "chal",
    });
    expect(params.scope).toBe("");
  });

  it("pins the RFC 8707 resource indicator to the platform MCP path", async () => {
    const { isAllowedPlatformMcpResource } = await import(
      "@/lib/platform/oauth/authorize-request"
    );
    expect(isAllowedPlatformMcpResource(null)).toBe(true);
    expect(
      isAllowedPlatformMcpResource("https://intellescope.io/api/enterprise/mcp")
    ).toBe(true);
    // A Lookup resource target must not be accepted on the platform flow.
    expect(
      isAllowedPlatformMcpResource("https://intellescope.io/api/lookup/mcp")
    ).toBe(false);
  });

  it("normalizes an absent scope to the platform scope on success", async () => {
    const { loadClient } = await import("@/lib/lookup/oauth/service");
    vi.mocked(loadClient).mockResolvedValue({
      clientId: "lcl_x",
      clientName: "Acme Agent",
      redirectUris: ["https://client.example/cb"],
    } as never);

    const { validatePlatformAuthorizeRequest } = await import(
      "@/lib/platform/oauth/authorize-request"
    );
    const result = await validatePlatformAuthorizeRequest({
      responseType: "code",
      clientId: "lcl_x",
      redirectUri: "https://client.example/cb",
      codeChallenge: "chal",
      codeChallengeMethod: "S256",
      scope: "",
      state: "s1",
      resource: null,
    });
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") return;
    expect(result.params.scope).toBe("platform");
  });

  it("rejects a Lookup-scoped request so it cannot mint a platform token", async () => {
    const { loadClient } = await import("@/lib/lookup/oauth/service");
    vi.mocked(loadClient).mockResolvedValue({
      clientId: "lcl_x",
      clientName: "Acme Agent",
      redirectUris: ["https://client.example/cb"],
    } as never);

    const { validatePlatformAuthorizeRequest } = await import(
      "@/lib/platform/oauth/authorize-request"
    );
    const result = await validatePlatformAuthorizeRequest({
      responseType: "code",
      clientId: "lcl_x",
      redirectUri: "https://client.example/cb",
      codeChallenge: "chal",
      codeChallengeMethod: "S256",
      scope: "lookup",
      state: "s1",
      resource: null,
    });
    expect(result.kind).toBe("redirect_error");
    if (result.kind !== "redirect_error") return;
    expect(result.error).toBe("invalid_scope");
  });

  it("is fatal (no redirect) when the client is unknown", async () => {
    const { loadClient } = await import("@/lib/lookup/oauth/service");
    vi.mocked(loadClient).mockResolvedValue(null as never);

    const { validatePlatformAuthorizeRequest } = await import(
      "@/lib/platform/oauth/authorize-request"
    );
    const result = await validatePlatformAuthorizeRequest({
      responseType: "code",
      clientId: "lcl_missing",
      redirectUri: "https://client.example/cb",
      codeChallenge: "chal",
      codeChallengeMethod: "S256",
      scope: "",
      state: null,
      resource: null,
    });
    expect(result.kind).toBe("fatal");
  });
});
