import { beforeEach, describe, expect, it, vi } from "vitest";

// Keep requireApiPermission real (auth.ts uses it for the read floor); only the
// token resolver is mocked.
vi.mock("@/lib/api/authenticate", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/authenticate")>();
  return { ...actual, authenticateApiRequest: vi.fn() };
});

vi.mock("@/lib/ide/usage", () => ({
  getIdeTenantContext: vi.fn(),
}));

function ideCtx(over: Record<string, unknown> = {}) {
  return {
    tenantId: "t_ent",
    userId: "u_1",
    plan: "free",
    productKind: "enterprise",
    emailVerifiedAt: new Date(),
    phoneVerifiedAt: null,
    accountVerified: true,
    usagePeriodStart: new Date(),
    stripeCustomerId: null,
    enterpriseTier: null,
    enterpriseSeats: null,
    ...over,
  };
}

function apiOk(over: Record<string, unknown> = {}) {
  return {
    kind: "ok" as const,
    auth: {
      tenantId: "t_ent",
      userId: "u_1",
      role: "user",
      keyId: "pak_1",
      canRead: true,
      canEdit: true,
      canSubmitIndicators: false,
      keyKind: "mcp",
      ...over,
    },
  };
}

describe("Platform MCP authorization gate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("advertises Bearer auth on the 401", async () => {
    const { platformMcpUnauthorized } = await import("@/lib/platform/mcp/auth");
    const response = platformMcpUnauthorized();
    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toContain("Bearer");
  });

  it("rejects requests with no Bearer token", async () => {
    const { authenticatePlatformApiRequest } = await import(
      "@/lib/platform/mcp/auth"
    );
    const result = await authenticatePlatformApiRequest(
      new Request("http://localhost/api/enterprise/mcp", { method: "POST" })
    );
    expect(result.kind).toBe("response");
    if (result.kind !== "response") return;
    expect(result.response.status).toBe(401);
  });

  it("advertises the platform protected-resource metadata on the 401 so OAuth clients discover the flow", async () => {
    const { authenticatePlatformApiRequest } = await import(
      "@/lib/platform/mcp/auth"
    );
    const result = await authenticatePlatformApiRequest(
      new Request("http://localhost/api/enterprise/mcp", { method: "POST" })
    );
    expect(result.kind).toBe("response");
    if (result.kind !== "response") return;
    const challenge = result.response.headers.get("WWW-Authenticate") ?? "";
    expect(challenge).toContain("Bearer");
    expect(challenge).toContain(
      'resource_metadata="http://localhost/.well-known/oauth-protected-resource/api/enterprise/mcp"'
    );
  });

  it("rejects a Lookup (analyst_ide) token — the two products never cross", async () => {
    const { authenticateApiRequest } = await import("@/lib/api/authenticate");
    const { getIdeTenantContext } = await import("@/lib/ide/usage");
    vi.mocked(authenticateApiRequest).mockResolvedValue(
      apiOk({ tenantId: "t_lookup", userId: "u_look" }) as never
    );
    vi.mocked(getIdeTenantContext).mockResolvedValue(
      ideCtx({ tenantId: "t_lookup", userId: "u_look", productKind: "analyst_ide" }) as never
    );

    const { authenticatePlatformApiRequest } = await import(
      "@/lib/platform/mcp/auth"
    );
    const result = await authenticatePlatformApiRequest(
      new Request("http://localhost/api/enterprise/mcp", {
        method: "POST",
        headers: { Authorization: "Bearer pk_live_test" },
      })
    );
    expect(result.kind).toBe("response");
    if (result.kind !== "response") return;
    expect(result.response.status).toBe(401);
    const body = (await result.response.json()) as { error: { message: string } };
    expect(body.error.message.toLowerCase()).toContain("enterprise platform account");
  });

  it("accepts an enterprise token with read access and binds the actor to its tenant", async () => {
    const { authenticateApiRequest } = await import("@/lib/api/authenticate");
    const { getIdeTenantContext } = await import("@/lib/ide/usage");
    vi.mocked(authenticateApiRequest).mockResolvedValue(apiOk() as never);
    vi.mocked(getIdeTenantContext).mockResolvedValue(ideCtx() as never);

    const { authenticatePlatformApiRequest } = await import(
      "@/lib/platform/mcp/auth"
    );
    const result = await authenticatePlatformApiRequest(
      new Request("http://localhost/api/enterprise/mcp", {
        method: "POST",
        headers: { Authorization: "Bearer pk_live_test" },
      })
    );
    expect(result.kind).toBe("ok");
    if (result.kind !== "ok") return;
    expect(result.actor.tenantId).toBe("t_ent");
    expect(result.actor.userId).toBe("u_1");
  });

  it("rejects a REST API token (keyKind api) — MCP and API tokens never cross", async () => {
    const { authenticateApiRequest } = await import("@/lib/api/authenticate");
    const { getIdeTenantContext } = await import("@/lib/ide/usage");
    vi.mocked(authenticateApiRequest).mockResolvedValue(
      apiOk({ keyKind: "api" }) as never
    );
    vi.mocked(getIdeTenantContext).mockResolvedValue(ideCtx() as never);

    const { authenticatePlatformApiRequest } = await import(
      "@/lib/platform/mcp/auth"
    );
    const result = await authenticatePlatformApiRequest(
      new Request("http://localhost/api/enterprise/mcp", {
        method: "POST",
        headers: { Authorization: "Bearer pk_live_test" },
      })
    );
    expect(result.kind).toBe("response");
    if (result.kind !== "response") return;
    expect(result.response.status).toBe(401);
    const body = (await result.response.json()) as { error: { message: string } };
    expect(body.error.message.toLowerCase()).toContain("rest api token");
  });

  it("rejects when the token tenant does not match the account tenant", async () => {
    const { authenticateApiRequest } = await import("@/lib/api/authenticate");
    const { getIdeTenantContext } = await import("@/lib/ide/usage");
    // Token resolves to t_ent, but the account context reports a different tenant.
    vi.mocked(authenticateApiRequest).mockResolvedValue(apiOk({ tenantId: "t_ent" }) as never);
    vi.mocked(getIdeTenantContext).mockResolvedValue(
      ideCtx({ tenantId: "t_other" }) as never
    );

    const { authenticatePlatformApiRequest } = await import(
      "@/lib/platform/mcp/auth"
    );
    const result = await authenticatePlatformApiRequest(
      new Request("http://localhost/api/enterprise/mcp", {
        method: "POST",
        headers: { Authorization: "Bearer pk_live_test" },
      })
    );
    expect(result.kind).toBe("response");
    if (result.kind !== "response") return;
    expect(result.response.status).toBe(401);
  });

  it("rejects an enterprise token that lacks read access with 403", async () => {
    const { authenticateApiRequest } = await import("@/lib/api/authenticate");
    const { getIdeTenantContext } = await import("@/lib/ide/usage");
    vi.mocked(authenticateApiRequest).mockResolvedValue(
      apiOk({ canRead: false }) as never
    );
    vi.mocked(getIdeTenantContext).mockResolvedValue(ideCtx() as never);

    const { authenticatePlatformApiRequest } = await import(
      "@/lib/platform/mcp/auth"
    );
    const result = await authenticatePlatformApiRequest(
      new Request("http://localhost/api/enterprise/mcp", {
        method: "POST",
        headers: { Authorization: "Bearer pk_live_test" },
      })
    );
    expect(result.kind).toBe("response");
    if (result.kind !== "response") return;
    expect(result.response.status).toBe(403);
  });
});
