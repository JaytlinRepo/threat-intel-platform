import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiAuthContext } from "@/lib/api/types";

// The REST API is the "api" surface. resolve-auth must reject a credential that
// resolves to keyKind "mcp" (a personal MCP token, or an OAuth access token from
// the MCP consent flow) so the two token kinds never cross. Only the token
// resolver and persistence flag are stubbed; the surface gate runs for real.
vi.mock("@/lib/persistence/config", () => ({
  isPersistenceEnabled: () => true,
}));

vi.mock("@/lib/api/authenticate", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/authenticate")>();
  return { ...actual, authenticateApiRequest: vi.fn() };
});

import { authenticateApiRequest } from "@/lib/api/authenticate";
import { resolveApiAuth, resolveApiAuthAny } from "@/lib/api/resolve-auth";

function ok(keyKind: ApiAuthContext["keyKind"]): {
  kind: "ok";
  auth: ApiAuthContext;
} {
  return {
    kind: "ok",
    auth: {
      tenantId: "t_1",
      userId: "u_1",
      role: "developer",
      keyId: "pak_1",
      canRead: true,
      canEdit: true,
      canSubmitIndicators: true,
      keyKind,
    },
  };
}

const REQ = new Request("http://localhost/api/v1/indicators", {
  headers: { Authorization: "Bearer pk_live_x" },
});

describe("REST API token-surface split", () => {
  beforeEach(() => vi.clearAllMocks());

  it("accepts an api-kind token", async () => {
    vi.mocked(authenticateApiRequest).mockResolvedValue(ok("api") as never);
    const result = await resolveApiAuth(REQ, "indicator.read");
    expect("keyKind" in result && result.keyKind).toBe("api");
  });

  it("rejects an mcp-kind token with 403", async () => {
    vi.mocked(authenticateApiRequest).mockResolvedValue(ok("mcp") as never);
    const result = await resolveApiAuth(REQ, "indicator.read");
    expect(result instanceof Response).toBe(true);
    if (!(result instanceof Response)) return;
    expect(result.status).toBe(403);
    const body = (await result.json()) as { error: { message: string } };
    expect(body.error.message.toLowerCase()).toContain("mcp token");
  });

  it("rejects an mcp-kind token on the any-permission path too", async () => {
    vi.mocked(authenticateApiRequest).mockResolvedValue(ok("mcp") as never);
    const result = await resolveApiAuthAny(REQ, ["indicator.read"]);
    expect(result instanceof Response).toBe(true);
    if (!(result instanceof Response)) return;
    expect(result.status).toBe(403);
  });

  it("admits a legacy token with no keyKind (undefined) — split is opt-in", async () => {
    vi.mocked(authenticateApiRequest).mockResolvedValue(ok(undefined) as never);
    const result = await resolveApiAuth(REQ, "indicator.read");
    expect(result instanceof Response).toBe(false);
  });
});
