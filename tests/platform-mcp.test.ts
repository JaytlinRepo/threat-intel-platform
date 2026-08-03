import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock the persistence boundary so the tools run without a live Postgres.
// The real getTenantCoreSnapshotAction / recordDispositionPersistenceAction
// enforce assertTenantAllowed + RLS at the DB layer (covered by
// tenant-isolation.test.ts). These unit tests prove the MCP layer's own
// contract: every call is bound to actor.tenantId, an agent cannot redirect it
// via tool arguments, and every write is stamped as an agent action.
vi.mock("@/lib/persistence/actions", () => ({
  getTenantCoreSnapshotAction: vi.fn(),
  recordDispositionPersistenceAction: vi.fn(),
}));

import {
  PLATFORM_MCP_TOOLS,
  callPlatformMcpTool,
} from "@/lib/platform/mcp/tools";
import { handlePlatformMcpJsonRpc } from "@/lib/platform/mcp/server";
import {
  getTenantCoreSnapshotAction,
  recordDispositionPersistenceAction,
} from "@/lib/persistence/actions";
import type { TenantCoreSnapshot, TenantHydrationPayload } from "@/lib/persistence/types";
import type { PlatformMcpActor } from "@/lib/platform/mcp/auth";
import type { ApiAuthContext } from "@/lib/api/types";
import type { Indicator, IntelligenceRequirement } from "@/lib/types";

function apiAuth(over: Partial<ApiAuthContext> = {}): ApiAuthContext {
  return {
    tenantId: "tenant_a",
    userId: "u_agent",
    role: "user",
    keyId: "pak_1",
    canRead: true,
    canEdit: true,
    canSubmitIndicators: false,
    ...over,
  };
}

function makeActor(over: Partial<ApiAuthContext> = {}): PlatformMcpActor {
  const auth = apiAuth(over);
  return { auth, tenantId: auth.tenantId, userId: auth.userId };
}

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

function makeIndicator(
  id: string,
  value: string,
  over: Partial<Indicator> = {}
): Indicator {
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
    ...over,
  };
}

function payloadFor(
  snapshot: TenantCoreSnapshot,
  tenantId: string
): TenantHydrationPayload {
  return {
    tenantId,
    tenantName: tenantId,
    tenantSubscriptionId: "sub_x",
    tenantRegion: "us-east-1",
    snapshot,
  };
}

const snapshotMock = vi.mocked(getTenantCoreSnapshotAction);
const recordMock = vi.mocked(recordDispositionPersistenceAction);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Platform MCP protocol", () => {
  const actor = makeActor();

  it("advertises the read-heavy / write-narrow tool surface", () => {
    const names = PLATFORM_MCP_TOOLS.map((t) => t.name);
    expect(names).toEqual([
      "indicator_get",
      "inventory_search",
      "case_get",
      "requirements_match",
      "calibration_get",
      "disposition_record",
    ]);
    // Exactly one write.
    expect(names.filter((n) => n === "disposition_record")).toHaveLength(1);
  });

  it("initialize returns the platform serverInfo, distinct from Lookup", async () => {
    const result = await handlePlatformMcpJsonRpc(
      actor,
      { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
      null
    );
    expect(result.kind).toBe("json");
    if (result.kind !== "json") return;
    const body = result.body as {
      result?: { serverInfo?: { name?: string }; protocolVersion?: string };
    };
    expect(body.result?.serverInfo?.name).toBe("intellescope-platform");
    expect(body.result?.protocolVersion).toBe("2025-06-18");
    expect(result.sessionId).toBeTruthy();
  });

  it("lists all tools and rejects unknown methods", async () => {
    const list = await handlePlatformMcpJsonRpc(
      actor,
      { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
      "sess_1"
    );
    if (list.kind !== "json") throw new Error("expected json");
    const listBody = list.body as { result?: { tools?: unknown[] } };
    expect(listBody.result?.tools?.length).toBe(PLATFORM_MCP_TOOLS.length);

    const bad = await handlePlatformMcpJsonRpc(
      actor,
      { jsonrpc: "2.0", id: 3, method: "resources/list", params: {} },
      "sess_1"
    );
    if (bad.kind !== "json") throw new Error("expected json");
    expect((bad.body as { error?: { code: number } }).error?.code).toBe(-32601);
  });

  it("returns an error tool result for unknown tools", async () => {
    const result = await callPlatformMcpTool(actor, "not_a_tool", {});
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("Unknown tool");
  });
});

describe("Platform MCP tenant scoping", () => {
  it("no tool exposes a tenant argument — the tenant is bound to the token", () => {
    for (const tool of PLATFORM_MCP_TOOLS) {
      const props = tool.inputSchema?.properties ?? {};
      expect(Object.keys(props)).not.toContain("tenantId");
      expect(Object.keys(props)).not.toContain("tenant");
    }
  });

  it("every read binds the snapshot fetch to the actor's own tenant", async () => {
    snapshotMock.mockImplementation(async () =>
      payloadFor(emptySnapshot(), "tenant_a")
    );
    const actor = makeActor({ tenantId: "tenant_a" });

    await callPlatformMcpTool(actor, "indicator_get", { value: "1.2.3.4" });
    await callPlatformMcpTool(actor, "inventory_search", { query: "1." });
    await callPlatformMcpTool(actor, "case_get", { id: "case_1" });
    await callPlatformMcpTool(actor, "requirements_match", { value: "1.2.3.4" });
    await callPlatformMcpTool(actor, "calibration_get", {});

    expect(snapshotMock.mock.calls.length).toBeGreaterThan(0);
    for (const call of snapshotMock.mock.calls) {
      expect(call[0]).toEqual({ tenantId: "tenant_a" });
    }
  });

  it("an agent cannot read another tenant's indicator — it is simply absent from its scoped snapshot", async () => {
    // Tenant A's scoped snapshot holds only ind_a. ind_b lives in tenant B.
    snapshotMock.mockResolvedValue(
      payloadFor(
        { ...emptySnapshot(), indicators: [makeIndicator("ind_a", "10.0.0.1")] },
        "tenant_a"
      )
    );
    const actor = makeActor({ tenantId: "tenant_a" });

    const own = await callPlatformMcpTool(actor, "indicator_get", { id: "ind_a" });
    expect(own.isError).toBeFalsy();

    const foreign = await callPlatformMcpTool(actor, "indicator_get", {
      id: "ind_b",
    });
    expect(foreign.isError).toBe(true);
    expect(foreign.content[0]?.text).toContain("not found");
  });
});

describe("Platform MCP requirements match (flagship)", () => {
  it("returns the standing requirement an indicator answers", async () => {
    const requirement: IntelligenceRequirement = {
      id: "ir_ft",
      pir: "File-transfer software exposure",
      description: "Track exploitation of managed file-transfer appliances",
      priority: "p0",
      owner: "cti-lead",
      active: true,
      matchRule: {
        combinator: "OR",
        conditions: [{ kind: "tag_in", values: ["file-transfer"] }],
      },
    };
    const indicator = makeIndicator("ind_ft", "203.0.113.10", {
      tags: ["file-transfer"],
    });
    snapshotMock.mockResolvedValue(
      payloadFor(
        {
          ...emptySnapshot(),
          indicators: [indicator],
          intelligenceRequirements: [requirement],
        },
        "tenant_a"
      )
    );

    const result = await callPlatformMcpTool(makeActor(), "requirements_match", {
      id: "ind_ft",
    });
    expect(result.isError).toBeFalsy();
    const payload = JSON.parse(result.content[0]?.text ?? "{}") as {
      matchCount: number;
      matched: { id: string; pir: string; matchRule?: unknown }[];
    };
    expect(payload.matchCount).toBe(1);
    expect(payload.matched[0]?.id).toBe("ir_ft");
    // The description promises "with the matched rule" — assert it is actually
    // in the payload (this is the flagship "why it matched" answer).
    expect(payload.matched[0]?.matchRule).toEqual(requirement.matchRule);
  });
});

describe("Platform MCP agent-actor write", () => {
  it("stamps a recorded disposition as an unconfirmed service_principal action", async () => {
    const indicator = makeIndicator("ind_w", "198.51.100.7");
    snapshotMock.mockResolvedValue(
      payloadFor({ ...emptySnapshot(), indicators: [indicator] }, "tenant_a")
    );
    const actor = makeActor({ tenantId: "tenant_a", userId: "u_agent" });

    const result = await callPlatformMcpTool(actor, "disposition_record", {
      indicatorId: "ind_w",
      controlKind: "edr",
      outcome: "blocked",
    });
    expect(result.isError).toBeFalsy();

    expect(recordMock).toHaveBeenCalledTimes(1);
    const arg = recordMock.mock.calls[0][0];
    // Bound to the token's tenant + agent as actor.
    expect(arg.tenantId).toBe("tenant_a");
    expect(arg.actorId).toBe("u_agent");
    // recordedByKind is the true provenance marker (analystConfirmed:false is
    // also produced by connector telemetry + human-provisional entries, so it
    // cannot separate agent from human). It must be stamped on BOTH the
    // disposition row and the calibration event.
    expect(arg.disposition.analystConfirmed).toBe(false);
    expect(arg.disposition.recordedByKind).toBe("service_principal");
    expect(
      (arg.platformEvent.payload as { recordedByKind?: string }).recordedByKind
    ).toBe("service_principal");
    expect(arg.auditEntry.actorKind).toBe("service_principal");
    expect(arg.auditEntry.action).toBe("disposition.update");
    expect(arg.platformEvent.kind).toBe("disposition.received");
    // Score anchor is computed server-side, not trusted from the agent.
    const eventPayload = arg.platformEvent.payload as {
      verdictScoreAtTime?: number;
    };
    expect(typeof eventPayload.verdictScoreAtTime).toBe("number");
  });

  it("requires outcome=bypassed to carry a bypass cause", async () => {
    snapshotMock.mockResolvedValue(
      payloadFor(
        { ...emptySnapshot(), indicators: [makeIndicator("ind_w", "198.51.100.7")] },
        "tenant_a"
      )
    );
    const result = await callPlatformMcpTool(makeActor(), "disposition_record", {
      indicatorId: "ind_w",
      controlKind: "ngfw",
      outcome: "bypassed",
    });
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("bypassCause");
    expect(recordMock).not.toHaveBeenCalled();
  });

  it("a read-only token cannot write a disposition", async () => {
    const readOnly = makeActor({ canEdit: false });
    const result = await callPlatformMcpTool(readOnly, "disposition_record", {
      indicatorId: "ind_w",
      controlKind: "edr",
      outcome: "blocked",
    });
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain("disposition.update");
    expect(recordMock).not.toHaveBeenCalled();
  });
});

describe("Platform MCP calibration excludes agent labels", () => {
  function dispositionEvent(
    id: string,
    indicatorId: string,
    recordedByKind?: "user" | "service_principal"
  ) {
    return {
      id,
      at: "2026-02-01T00:00:00.000Z",
      kind: "disposition.received" as const,
      actorId: "u_1",
      scope: { kind: "indicator" as const, id: indicatorId },
      payload: {
        indicatorId,
        outcome: "blocked" as const,
        verdictScoreAtTime: 800,
        ...(recordedByKind ? { recordedByKind } : {}),
      },
    };
  }

  it("calibration_get counts human/legacy dispositions but drops agent-recorded ones", async () => {
    const indicator = makeIndicator("ind_c", "192.0.2.5");
    snapshotMock.mockResolvedValue(
      payloadFor(
        {
          ...emptySnapshot(),
          indicators: [indicator],
          events: [
            // Human-recorded (no marker) and legacy (no marker) both count.
            dispositionEvent("ev_human", "ind_c"),
            // Agent-recorded is excluded from the human-ground-truth surface.
            dispositionEvent("ev_agent", "ind_c", "service_principal"),
          ] as never,
        },
        "tenant_a"
      )
    );

    const result = await callPlatformMcpTool(makeActor(), "calibration_get", {});
    expect(result.isError).toBeFalsy();
    const payload = JSON.parse(result.content[0]?.text ?? "{}") as {
      labeledOutcomes: number;
    };
    // Only the human event survives; the agent event is filtered.
    expect(payload.labeledOutcomes).toBe(1);
  });
});
