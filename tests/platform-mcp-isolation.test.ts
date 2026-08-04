import { beforeEach, describe, expect, it, vi } from "vitest";

// Composition isolation test.
//
// The unit tests in platform-mcp.test.ts mock @/lib/persistence/actions and
// pass a pre-built actor, so they never exercise the seam that actually
// enforces tenant scoping: the chain that turns a Bearer TOKEN into a
// tenant-bound actor and then hands that tenant to persistence. This test runs
// that whole chain for real:
//
//   Bearer token  --authenticatePlatformApiRequest-->  actor(tenantId)
//                 --handlePlatformMcpJsonRpc-->  callPlatformMcpTool
//                 --getTenantCoreSnapshotAction({tenantId})-->  tenant-keyed store
//
// Only the two edges of the system are stubbed: the token resolver
// (authenticateApiRequest) and the account/product lookup (getIdeTenantContext).
// requireApiPermission (RBAC) and every layer in between run for real. The
// persistence stub is a TENANT-KEYED map holding BOTH tenants' data, so if the
// app layer ever passed the wrong tenantId through the chain, tenant A's token
// would surface tenant B's records. It does not — that is what this proves.
//
// SCOPE: this proves the APP-LAYER plumbing (token -> tenantId -> persistence
// query is bound and never redirected by tool arguments). It does NOT prove
// Postgres RLS — the vitest harness deletes DATABASE_URL (tests/setup.ts), so no
// live DB exists here.
//
// KNOWN GAP (do not overstate this test's coverage): the DB-level RLS enforcement
// is NOT executed by any test. tenant-isolation.test.ts covers only the app-layer
// assertTenantAllowed guard + isolation-mode flags (no DB). prisma-migrations.test.ts
// only asserts the migration SQL TEXT contains "FORCE ROW LEVEL SECURITY" /
// "tenant_isolation" — it never runs the policy against Postgres, so a
// semantically-wrong USING clause would still pass. Truly proving that a tenant-A
// DB session cannot SELECT tenant-B rows needs a provisioned Postgres in CI
// (testcontainers/PGlite), which does not exist yet.

vi.mock("@/lib/api/authenticate", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/authenticate")>();
  return { ...actual, authenticateApiRequest: vi.fn() };
});

vi.mock("@/lib/ide/usage", () => ({
  getIdeTenantContext: vi.fn(),
}));

// A tenant-keyed persistence stub. This is the whole point: the snapshot it
// returns depends ONLY on the tenantId the caller asks for. The tool has no way
// to reach another tenant's snapshot without asking for that tenant by id.
vi.mock("@/lib/persistence/actions", () => ({
  getTenantCoreSnapshotAction: vi.fn(),
  recordDispositionPersistenceAction: vi.fn(),
}));

import { authenticateApiRequest } from "@/lib/api/authenticate";
import { getIdeTenantContext } from "@/lib/ide/usage";
import { getTenantCoreSnapshotAction } from "@/lib/persistence/actions";
import { authenticatePlatformApiRequest } from "@/lib/platform/mcp/auth";
import { callPlatformMcpTool } from "@/lib/platform/mcp/tools";
import type { TenantCoreSnapshot } from "@/lib/persistence/types";
import type { Indicator } from "@/lib/types";

function emptySnapshot(): TenantCoreSnapshot {
  return {
    users: [],
    indicators: [],
    evidence: [],
    cases: [],
    integrations: [],
    integrationSyncEvents: [],
    events: [],
    audit: [],
    servicePrincipals: [],
    webhooks: [],
    savedSearches: [],
    watchlists: [],
    threatGroups: [],
    sources: [],
    intelligenceRequirements: [],
    dispositions: [],
    tenantAssets: [],
    workspaces: [],
    workspaceObservations: [],
    campaigns: [],
    vulnerabilities: [],
    indicatorCveLinks: [],
  };
}

function makeIndicator(id: string, value: string): Indicator {
  return {
    id,
    type: "ip",
    value,
    state: "published",
    createdAt: "2026-01-01T00:00:00.000Z",
    submittedBy: "u_1",
    sensitivity: "TLP:AMBER",
    activityClass: "scanning",
    tags: [],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
  };
}

// Two tenants, each with exactly one indicator the other does not have.
const STORE: Record<string, TenantCoreSnapshot> = {
  tenant_a: { ...emptySnapshot(), indicators: [makeIndicator("ind_a", "10.0.0.1")] },
  tenant_b: { ...emptySnapshot(), indicators: [makeIndicator("ind_b", "10.0.0.2")] },
};

function ideCtx(tenantId: string, userId: string) {
  return {
    tenantId,
    userId,
    plan: "enterprise",
    productKind: "enterprise",
    emailVerifiedAt: new Date(),
    phoneVerifiedAt: null,
    accountVerified: true,
    usagePeriodStart: new Date(),
    stripeCustomerId: null,
    enterpriseTier: "team",
    enterpriseSeats: 5,
  };
}

function apiOk(tenantId: string, userId: string) {
  return {
    kind: "ok" as const,
    auth: {
      tenantId,
      userId,
      role: "user",
      keyId: `pak_${tenantId}`,
      canRead: true,
      canEdit: true,
      canSubmitIndicators: false,
    },
  };
}

// Bind the two edge mocks so a token string resolves to its own tenant/user.
const TOKENS: Record<string, { tenantId: string; userId: string }> = {
  token_a: { tenantId: "tenant_a", userId: "u_a" },
  token_b: { tenantId: "tenant_b", userId: "u_b" },
};

async function actorForToken(token: string) {
  const { tenantId, userId } = TOKENS[token];
  vi.mocked(authenticateApiRequest).mockResolvedValue(apiOk(tenantId, userId) as never);
  vi.mocked(getIdeTenantContext).mockResolvedValue(ideCtx(tenantId, userId) as never);
  const auth = await authenticatePlatformApiRequest(
    new Request("http://localhost/api/enterprise/mcp", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    })
  );
  if (auth.kind !== "ok") throw new Error("expected authenticated actor");
  return auth.actor;
}

beforeEach(() => {
  vi.clearAllMocks();
  // Persistence answers strictly from the tenant-keyed store, by requested id.
  vi.mocked(getTenantCoreSnapshotAction).mockImplementation(async (arg) => {
    const tenantId = arg?.tenantId ?? "";
    const snapshot = STORE[tenantId] ?? emptySnapshot();
    return {
      tenantId,
      tenantName: tenantId,
      tenantSubscriptionId: "sub_x",
      tenantRegion: "us-east-1",
      snapshot,
    };
  });
});

describe("Platform MCP composition isolation (token -> tenant -> data)", () => {
  it("tenant A's authenticated token only ever reaches tenant A's persistence scope", async () => {
    const actorA = await actorForToken("token_a");
    expect(actorA.tenantId).toBe("tenant_a");

    await callPlatformMcpTool(actorA, "indicator_get", { id: "ind_a" });
    await callPlatformMcpTool(actorA, "inventory_search", { query: "10." });
    await callPlatformMcpTool(actorA, "calibration_get", {});

    // Every persistence call the chain made was bound to the token's own tenant.
    expect(getTenantCoreSnapshotAction).toHaveBeenCalled();
    for (const call of vi.mocked(getTenantCoreSnapshotAction).mock.calls) {
      expect(call[0]).toEqual({ tenantId: "tenant_a" });
    }
  });

  it("tenant A's token cannot read tenant B's indicator by id — it is absent from A's scope", async () => {
    const actorA = await actorForToken("token_a");

    const own = await callPlatformMcpTool(actorA, "indicator_get", { id: "ind_a" });
    expect(own.isError).toBeFalsy();

    // ind_b exists in the store, but under tenant_b. The tool argument cannot
    // redirect the tenant, so from A's token it simply does not exist.
    const foreign = await callPlatformMcpTool(actorA, "indicator_get", { id: "ind_b" });
    expect(foreign.isError).toBe(true);
    expect(foreign.content[0]?.text).toContain("not found");

    // And by value, same result.
    const foreignByValue = await callPlatformMcpTool(actorA, "indicator_get", {
      value: "10.0.0.2",
    });
    expect(foreignByValue.isError).toBe(true);
  });

  it("two tokens reach two disjoint scopes — inventory_search never leaks across the boundary", async () => {
    const actorA = await actorForToken("token_a");
    const aSearch = await callPlatformMcpTool(actorA, "inventory_search", {});
    const aBody = JSON.parse(aSearch.content[0]?.text ?? "{}") as {
      results: { id: string }[];
    };
    expect(aBody.results.map((r) => r.id)).toEqual(["ind_a"]);

    const actorB = await actorForToken("token_b");
    const bSearch = await callPlatformMcpTool(actorB, "inventory_search", {});
    const bBody = JSON.parse(bSearch.content[0]?.text ?? "{}") as {
      results: { id: string }[];
    };
    expect(bBody.results.map((r) => r.id)).toEqual(["ind_b"]);

    // Neither tenant's results contain the other's indicator.
    expect(aBody.results.some((r) => r.id === "ind_b")).toBe(false);
    expect(bBody.results.some((r) => r.id === "ind_a")).toBe(false);
  });
});
