import { beforeEach, describe, expect, it, vi } from "vitest";

describe("Lookup MCP authorization gate", () => {
  it("rejects callers without advertising Bearer auth", async () => {
    const { lookupMcpUnauthorized } = await import("@/lib/lookup/mcp/auth");
    const response = lookupMcpUnauthorized();
    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toContain("Bearer");
  });
});

vi.mock("@/lib/api/authenticate", () => ({
  authenticateApiRequest: vi.fn(),
}));

vi.mock("@/lib/ide/usage", () => ({
  getIdeTenantContext: vi.fn(),
}));

describe("authenticateLookupApiRequest", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects requests with no Bearer token", async () => {
    const { authenticateLookupApiRequest } = await import("@/lib/lookup/mcp/auth");
    const result = await authenticateLookupApiRequest(
      new Request("http://localhost/api/lookup/mcp", { method: "POST" })
    );
    expect(result.kind).toBe("response");
    if (result.kind !== "response") return;
    expect(result.response.status).toBe(401);
    const body = (await result.response.json()) as { error: { message: string } };
    expect(body.error.message.toLowerCase()).toContain("authorization required");
  });

  it("rejects non-Lookup accounts even with API auth success", async () => {
    const { authenticateApiRequest } = await import("@/lib/api/authenticate");
    const { getIdeTenantContext } = await import("@/lib/ide/usage");
    vi.mocked(authenticateApiRequest).mockResolvedValue({
      kind: "ok",
      auth: {
        tenantId: "t_ent",
        userId: "u_1",
        role: "user",
        keyId: "pak_1",
        canRead: true,
        canEdit: true,
        canSubmitIndicators: false,
      },
    });
    vi.mocked(getIdeTenantContext).mockResolvedValue({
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
    });

    const { authenticateLookupApiRequest } = await import("@/lib/lookup/mcp/auth");
    const result = await authenticateLookupApiRequest(
      new Request("http://localhost/api/lookup/mcp", {
        method: "POST",
        headers: { Authorization: "Bearer pk_live_test" },
      })
    );
    expect(result.kind).toBe("response");
    if (result.kind !== "response") return;
    expect(result.response.status).toBe(401);
    const body = (await result.response.json()) as { error: { message: string } };
    expect(body.error.message.toLowerCase()).toContain("lookup account");
  });

  it("rejects Free plan Lookup accounts with a valid token", async () => {
    const { authenticateApiRequest } = await import("@/lib/api/authenticate");
    const { getIdeTenantContext } = await import("@/lib/ide/usage");
    vi.mocked(authenticateApiRequest).mockResolvedValue({
      kind: "ok",
      auth: {
        tenantId: "t_lookup",
        userId: "u_free",
        role: "user",
        keyId: "pak_free",
        canRead: true,
        canEdit: true,
        canSubmitIndicators: false,
      },
    });
    vi.mocked(getIdeTenantContext).mockResolvedValue({
      tenantId: "t_lookup",
      userId: "u_free",
      plan: "free",
      productKind: "analyst_ide",
      emailVerifiedAt: new Date(),
      phoneVerifiedAt: null,
      accountVerified: true,
      usagePeriodStart: new Date(),
      stripeCustomerId: null,
      enterpriseTier: null,
      enterpriseSeats: null,
    });

    const { authenticateLookupApiRequest } = await import("@/lib/lookup/mcp/auth");
    const result = await authenticateLookupApiRequest(
      new Request("http://localhost/api/lookup/mcp", {
        method: "POST",
        headers: { Authorization: "Bearer pk_live_test" },
      })
    );
    expect(result.kind).toBe("response");
    if (result.kind !== "response") return;
    expect(result.response.status).toBe(403);
    const body = (await result.response.json()) as { error: { message: string } };
    expect(body.error.message.toLowerCase()).toMatch(/pro or max/);
  });
});
