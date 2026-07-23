import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// tenant/GUC wrappers just run their callback in tests — RLS is exercised by
// the DB, not the unit layer.
vi.mock("@/lib/db/tenant-context", () => ({
  withTenantContext: (_tenantId: string, fn: () => unknown) => fn(),
  withAuthOAuthGrantHashContext: (_hash: string, fn: () => unknown) => fn(),
  withAuthOAuthTokenHashContext: (_hash: string, fn: () => unknown) => fn(),
}));

vi.mock("@/lib/persistence/repositories/oauth", () => ({
  createAuthorizationCode: vi.fn(),
  findAuthorizationCodeByHash: vi.fn(),
  consumeAuthorizationCode: vi.fn(async () => true),
  createAccessToken: vi.fn(async () => ({ id: "at_new" })),
  createRefreshToken: vi.fn(async () => ({ id: "rt_new" })),
  findAccessTokenByHash: vi.fn(),
  findRefreshTokenByHash: vi.fn(),
  rotateRefreshToken: vi.fn(async () => true),
  touchAccessTokenUsage: vi.fn(),
  revokeAccessTokenById: vi.fn(),
  revokeRefreshTokenById: vi.fn(),
  revokeAccessTokensForUser: vi.fn(),
  revokeRefreshTokensForUser: vi.fn(),
  findOAuthClientByClientId: vi.fn(),
}));

function s256(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

const VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";

function codeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "code_1",
    clientId: "lcl_client",
    tenantId: "t_1",
    userId: "u_1",
    redirectUri: "https://client.example/cb",
    scope: "lookup",
    codeChallenge: s256(VERIFIER),
    codeChallengeMethod: "S256",
    expiresAt: new Date(Date.now() + 60_000),
    consumedAt: null,
    ...overrides,
  };
}

function refreshRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "rt_1",
    clientId: "lcl_client",
    tenantId: "t_1",
    userId: "u_1",
    scope: "lookup",
    expiresAt: new Date(Date.now() + 60 * 24 * 3600_000),
    revokedAt: null,
    rotatedToId: null,
    ...overrides,
  };
}

describe("exchangeAuthorizationCode", () => {
  beforeEach(() => vi.clearAllMocks());

  const base = {
    code: "lac_test",
    clientId: "lcl_client",
    redirectUri: "https://client.example/cb",
    codeVerifier: VERIFIER,
  };

  it("mints a token pair and consumes the code on success", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findAuthorizationCodeByHash).mockResolvedValue(codeRow() as never);
    const { exchangeAuthorizationCode } = await import("@/lib/lookup/oauth/service");

    const tokens = await exchangeAuthorizationCode(base);

    expect(tokens.access_token.startsWith("lat_")).toBe(true);
    expect(tokens.refresh_token.startsWith("lrt_")).toBe(true);
    expect(tokens.token_type).toBe("Bearer");
    expect(repo.consumeAuthorizationCode).toHaveBeenCalledWith("code_1");
    expect(repo.createAccessToken).toHaveBeenCalledOnce();
    expect(repo.createRefreshToken).toHaveBeenCalledOnce();
  });

  it("refuses a code that was already consumed (single-use replay)", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findAuthorizationCodeByHash).mockResolvedValue(
      codeRow({ consumedAt: new Date() }) as never
    );
    const { exchangeAuthorizationCode } = await import("@/lib/lookup/oauth/service");

    await expect(exchangeAuthorizationCode(base)).rejects.toThrow(/already used/i);
    expect(repo.createAccessToken).not.toHaveBeenCalled();
  });

  it("refuses when a concurrent redeemer already consumed the code", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findAuthorizationCodeByHash).mockResolvedValue(codeRow() as never);
    vi.mocked(repo.consumeAuthorizationCode).mockResolvedValueOnce(false);
    const { exchangeAuthorizationCode } = await import("@/lib/lookup/oauth/service");

    await expect(exchangeAuthorizationCode(base)).rejects.toThrow(/already used/i);
    expect(repo.createAccessToken).not.toHaveBeenCalled();
  });

  it("refuses an expired code", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findAuthorizationCodeByHash).mockResolvedValue(
      codeRow({ expiresAt: new Date(Date.now() - 1000) }) as never
    );
    const { exchangeAuthorizationCode } = await import("@/lib/lookup/oauth/service");

    await expect(exchangeAuthorizationCode(base)).rejects.toThrow(/expired/i);
  });

  it("refuses a PKCE verifier that does not match the challenge", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findAuthorizationCodeByHash).mockResolvedValue(codeRow() as never);
    const { exchangeAuthorizationCode } = await import("@/lib/lookup/oauth/service");

    await expect(
      exchangeAuthorizationCode({ ...base, codeVerifier: "wrong-verifier" })
    ).rejects.toThrow(/pkce/i);
    expect(repo.consumeAuthorizationCode).not.toHaveBeenCalled();
  });

  it("refuses a redirect_uri that differs from the stored one", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findAuthorizationCodeByHash).mockResolvedValue(codeRow() as never);
    const { exchangeAuthorizationCode } = await import("@/lib/lookup/oauth/service");

    await expect(
      exchangeAuthorizationCode({ ...base, redirectUri: "https://evil.example/cb" })
    ).rejects.toThrow(/redirect uri/i);
  });
});

describe("refreshAccessToken", () => {
  beforeEach(() => vi.clearAllMocks());

  const base = { refreshToken: "lrt_test", clientId: "lcl_client" };

  it("rotates the refresh token and mints a new pair", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findRefreshTokenByHash).mockResolvedValue(refreshRow() as never);
    const { refreshAccessToken } = await import("@/lib/lookup/oauth/service");

    const tokens = await refreshAccessToken(base);

    expect(tokens.access_token.startsWith("lat_")).toBe(true);
    expect(tokens.refresh_token.startsWith("lrt_")).toBe(true);
    // Old token is pointed at the successor row id for later reuse-detection.
    expect(repo.rotateRefreshToken).toHaveBeenCalledWith("rt_1", "rt_new");
  });

  it("fails closed when a parallel refresh already claimed the token", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findRefreshTokenByHash).mockResolvedValue(refreshRow() as never);
    vi.mocked(repo.rotateRefreshToken).mockResolvedValueOnce(false);
    const { refreshAccessToken } = await import("@/lib/lookup/oauth/service");

    await expect(refreshAccessToken(base)).rejects.toThrow(/already rotated/i);
    expect(repo.revokeAccessTokenById).toHaveBeenCalledWith("at_new");
    expect(repo.revokeRefreshTokenById).toHaveBeenCalledWith("rt_new");
  });

  it("revokes the whole family when a rotated token is reused", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findRefreshTokenByHash).mockResolvedValue(
      refreshRow({ rotatedToId: "rt_2" }) as never
    );
    const { refreshAccessToken } = await import("@/lib/lookup/oauth/service");

    await expect(refreshAccessToken(base)).rejects.toThrow(/reuse detected/i);
    expect(repo.revokeRefreshTokensForUser).toHaveBeenCalledWith("t_1", "u_1");
    expect(repo.revokeAccessTokensForUser).toHaveBeenCalledWith("t_1", "u_1");
    expect(repo.rotateRefreshToken).not.toHaveBeenCalled();
  });

  it("revokes the family when an already-revoked token is presented", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findRefreshTokenByHash).mockResolvedValue(
      refreshRow({ revokedAt: new Date() }) as never
    );
    const { refreshAccessToken } = await import("@/lib/lookup/oauth/service");

    await expect(refreshAccessToken(base)).rejects.toThrow(/reuse detected/i);
    expect(repo.revokeRefreshTokensForUser).toHaveBeenCalledOnce();
  });

  it("rejects a client_id that does not own the refresh token", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findRefreshTokenByHash).mockResolvedValue(refreshRow() as never);
    const { refreshAccessToken } = await import("@/lib/lookup/oauth/service");

    await expect(
      refreshAccessToken({ ...base, clientId: "lcl_other" })
    ).rejects.toThrow(/client mismatch/i);
  });

  it("rejects an expired refresh token", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findRefreshTokenByHash).mockResolvedValue(
      refreshRow({ expiresAt: new Date(Date.now() - 1000) }) as never
    );
    const { refreshAccessToken } = await import("@/lib/lookup/oauth/service");

    await expect(refreshAccessToken(base)).rejects.toThrow(/expired/i);
  });
});

describe("authenticateOAuthAccessToken", () => {
  beforeEach(() => vi.clearAllMocks());

  it("resolves a live token to its {tenantId, userId} and touches usage", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findAccessTokenByHash).mockResolvedValue({
      id: "at_1",
      tenantId: "t_1",
      userId: "u_1",
      clientId: "lcl_client",
      scope: "lookup",
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    } as never);
    const { authenticateOAuthAccessToken } = await import("@/lib/lookup/oauth/service");

    const identity = await authenticateOAuthAccessToken("lat_live");
    expect(identity).toEqual({
      tenantId: "t_1",
      userId: "u_1",
      clientId: "lcl_client",
      scope: "lookup",
    });
    expect(repo.touchAccessTokenUsage).toHaveBeenCalledWith("at_1");
  });

  it("returns null for a revoked token", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findAccessTokenByHash).mockResolvedValue({
      id: "at_1",
      tenantId: "t_1",
      userId: "u_1",
      clientId: "lcl_client",
      scope: "lookup",
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    } as never);
    const { authenticateOAuthAccessToken } = await import("@/lib/lookup/oauth/service");

    expect(await authenticateOAuthAccessToken("lat_revoked")).toBeNull();
    expect(repo.touchAccessTokenUsage).not.toHaveBeenCalled();
  });

  it("returns null for an expired token", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findAccessTokenByHash).mockResolvedValue({
      id: "at_1",
      tenantId: "t_1",
      userId: "u_1",
      clientId: "lcl_client",
      scope: "lookup",
      revokedAt: null,
      expiresAt: new Date(Date.now() - 1000),
    } as never);
    const { authenticateOAuthAccessToken } = await import("@/lib/lookup/oauth/service");

    expect(await authenticateOAuthAccessToken("lat_expired")).toBeNull();
  });

  it("returns null for an unknown token", async () => {
    const repo = await import("@/lib/persistence/repositories/oauth");
    vi.mocked(repo.findAccessTokenByHash).mockResolvedValue(null as never);
    const { authenticateOAuthAccessToken } = await import("@/lib/lookup/oauth/service");

    expect(await authenticateOAuthAccessToken("lat_unknown")).toBeNull();
  });
});
