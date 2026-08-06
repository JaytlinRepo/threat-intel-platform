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
import type { Case, Evidence, Indicator, IntelligenceRequirement } from "@/lib/types";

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

function makeEvidence(
  id: string,
  subjectId: string,
  sourceId: string,
  over: Partial<Evidence> = {}
): Evidence {
  return {
    id,
    subjectId,
    subjectKind: "indicator",
    claimType: "reputation_assertion",
    claimValue: "flagged malicious by feed",
    sourceId,
    sourceConfidence: 0.8,
    observedAt: "2026-01-01T00:00:00.000Z",
    assertedAt: "2026-01-01T00:00:00.000Z",
    isTransitive: false,
    chainOfCustody: [],
    signal: "supporting",
    ...over,
  };
}

function makeSource(id: string, over: Partial<import("@/lib/types").Source> = {}) {
  return {
    id,
    name: id,
    category: "vendor" as const,
    reliability: 0.8,
    agreementWith: {},
    independentDimension: "commercial-feeds",
    description: "",
    ...over,
  };
}

function makeCase(
  id: string,
  indicatorIds: string[],
  over: Partial<Case> = {}
): Case {
  return {
    id,
    title: "Untitled case",
    status: "open",
    severity: "elevated",
    assignedTo: "u_1",
    createdAt: "2026-01-01T00:00:00.000Z",
    intelligenceRequirementIds: [],
    indicatorIds,
    summary: "",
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

// Regression: production-0805124153. inventory_search + the Workbench list share
// the scoring path (narrowIndicator → scoreIndicator → computeContribution). When
// an evidence row references a Source id that is absent from the tenant's Source
// catalog (a lagging catalog row after reseed), the shared path used to throw on
// a `.reliability` deref of undefined, killing BOTH surfaces at once. The fix is
// missingSourceStub — a neutral 0.5-reliability fallback — so the row scores
// instead of crashing.
describe("Platform MCP inventory_search survives a missing Source catalog row", () => {
  it("scores an indicator whose evidence references an absent source instead of throwing", async () => {
    const indicator = makeIndicator("ind_ms", "45.148.10.141");
    snapshotMock.mockResolvedValue(
      payloadFor(
        {
          ...emptySnapshot(),
          indicators: [indicator],
          // Evidence points at src_ghost, which is deliberately NOT in sources[].
          evidence: [makeEvidence("ev_ms", "ind_ms", "src_ghost")],
          sources: [],
        },
        "tenant_a"
      )
    );

    const result = await callPlatformMcpTool(makeActor(), "inventory_search", {
      query: "45.",
    });

    // The crash surfaced as isError: true ("Tenant inventory unavailable" was
    // never it — the throw escaped narrowIndicator). A green run returns the row.
    expect(result.isError).toBeFalsy();
    const payload = JSON.parse(result.content[0]?.text ?? "{}") as {
      total: number;
      results: { id: string; score: number; evidenceCount: number }[];
    };
    expect(payload.total).toBe(1);
    const row = payload.results[0];
    expect(row.id).toBe("ind_ms");
    expect(row.evidenceCount).toBe(1);
    // Score is a bounded number on the 0..1000 scale — proof the stub fed the engine.
    expect(typeof row.score).toBe("number");
    expect(Number.isFinite(row.score)).toBe(true);
    expect(row.score).toBeGreaterThanOrEqual(0);
    expect(row.score).toBeLessThanOrEqual(1000);
  });
});

// The MCP's most valuable slice: indicator_get must return the scoring
// decomposition an analyst reads on the Intel tab — per-source contributions, the
// correlation-discount independence math, and the assembly movers — not just the
// score. Sourced from the computed verdict so it can never diverge from the UI.
describe("Platform MCP indicator_get exposes the scoring decomposition", () => {
  it("returns per-source factors, independence math, and assembly movers alongside the score", async () => {
    const indicator = makeIndicator("ind_dc", "45.148.10.141");
    snapshotMock.mockResolvedValue(
      payloadFor(
        {
          ...emptySnapshot(),
          indicators: [indicator],
          evidence: [
            makeEvidence("ev_a", "ind_dc", "src_vt", {
              claimType: "reputation_assertion",
              sourceConfidence: 0.9,
            }),
            makeEvidence("ev_b", "ind_dc", "src_abuse", {
              claimType: "reputation_assertion",
              sourceConfidence: 0.85,
            }),
          ],
          sources: [
            makeSource("src_vt", { independentDimension: "commercial-feeds" }),
            makeSource("src_abuse", { independentDimension: "commercial-feeds" }),
          ],
        },
        "tenant_a"
      )
    );

    const result = await callPlatformMcpTool(makeActor(), "indicator_get", {
      id: "ind_dc",
    });
    expect(result.isError).toBeFalsy();
    const payload = JSON.parse(result.content[0]?.text ?? "{}") as {
      indicator: { score: number };
      decomposition: {
        factors: { sourceId: string; contribution: number; explanation: string }[];
        independence: {
          rawFindings: number;
          effectiveIndependent: number;
          dimensions: { dimension: string; correlationDiscount: number }[];
        };
        assembly: { base: number; finalScore: number };
        scope: string;
        modelVersion: string;
      };
    };

    const dc = payload.decomposition;
    // Per-source contributions — the thing the narrow row can't show.
    expect(dc.factors.length).toBe(2);
    expect(dc.factors.map((f) => f.sourceId).sort()).toEqual(["src_abuse", "src_vt"]);
    for (const f of dc.factors) {
      expect(typeof f.contribution).toBe("number");
      expect(f.explanation).toBeTruthy();
    }
    // Independence math: two same-dimension feeds are more raw findings than
    // effective independent votes (echo collapsed).
    expect(dc.independence.rawFindings).toBeGreaterThanOrEqual(2);
    expect(dc.independence.effectiveIndependent).toBeLessThan(
      dc.independence.rawFindings
    );
    expect(dc.independence.dimensions.length).toBeGreaterThan(0);
    // Assembly movers pin to the same final score the indicator row reports
    // (the row is integer-rounded; decomposition keeps one decimal — same value).
    expect(Math.round(dc.assembly.finalScore)).toBe(payload.indicator.score);
    expect(dc.modelVersion).toBeTruthy();
    // Vendor-only evidence, no tenant signal → external scope (the same answer
    // Lookup would give). Surfacing this makes the number's meaning legible.
    expect(dc.scope).toBe("external");
  });

  it("stamps scope=full when tenant threat signal is present so the number's meaning is legible", async () => {
    // Same indicator + same vendor rows as the external case, but marked as
    // observed in-environment. That flip is the single biggest determinant of
    // what the score means (vendor down-weighting, liftable ceilings) — the
    // decomposition must say which rules scored it.
    const indicator = makeIndicator("ind_full", "45.148.10.141", {
      internalObservation: true,
    });
    snapshotMock.mockResolvedValue(
      payloadFor(
        {
          ...emptySnapshot(),
          indicators: [indicator],
          evidence: [
            makeEvidence("ev_a", "ind_full", "src_vt", {
              claimType: "reputation_assertion",
              sourceConfidence: 0.9,
            }),
          ],
          sources: [makeSource("src_vt", { independentDimension: "commercial-feeds" })],
        },
        "tenant_a"
      )
    );

    const result = await callPlatformMcpTool(makeActor(), "indicator_get", {
      id: "ind_full",
    });
    expect(result.isError).toBeFalsy();
    const payload = JSON.parse(result.content[0]?.text ?? "{}") as {
      decomposition: { scope: string };
    };
    expect(payload.decomposition.scope).toBe("full");
  });
});

// Regression: the enterprise MCP must run the SAME block/monitor/allow engine
// (computeIndicatorRecommendation) as Lookup and the indicator page — NOT a
// parallel score-threshold. A high-band Tor exit is the canonical collateral
// case: it clears the 500 block threshold on abuse chatter, but blocking a
// shared exit node hits every user behind it, so the guard downgrades the
// ACTION to monitor. The naive `verdictPresentation.enforcementPosture` the MCP
// used before had no such guard and returned "block" — Lookup said monitor,
// Enterprise said block on the same indicator. Two engines is how they drift.
describe("Platform MCP enforcementPosture runs the shared collateral guard", () => {
  it("downgrades a high-band Tor exit from block to monitor, matching Lookup", async () => {
    const indicator = makeIndicator("ind_tor", "185.220.101.42", {
      activityClass: "scanning",
    });
    snapshotMock.mockResolvedValue(
      payloadFor(
        {
          ...emptySnapshot(),
          indicators: [indicator],
          evidence: [
            // Tor-exit membership marker — isTorExitIndicator matches this text.
            makeEvidence("ev_tor", "ind_tor", "src_tor", {
              claimType: "reputation_assertion",
              signal: "neutral",
              claimValue: "Present in Tor Project exit list · Tor exit node",
            }),
            // Soft reputation/abuse chatter that pushes the score into the HIGH
            // band. None of it is an authoritative hard verdict (curated ≥0.9 /
            // GSB / OpenPhish), so the Tor ceiling holds and the collateral guard
            // stays live — exactly the "abused shared node" shape.
            // The three independent reputation dimensions the IP malicious-
            // reputation floor requires (AbuseIPDB-high + strong VT + GreyNoise
            // malicious) → floors to HIGH (500). All reputation, no authoritative
            // hard verdict, so the Tor ceiling still caps below critical.
            makeEvidence("ev_abuse", "ind_tor", "src_abuseipdb", {
              claimType: "reputation_assertion",
              claimValue: "AbuseIPDB: 100% abuse confidence · 182 reports (90d)",
              sourceConfidence: 0.9,
            }),
            makeEvidence("ev_vt", "ind_tor", "src_vt", {
              claimType: "reputation_assertion",
              claimValue: "VirusTotal: 20 malicious · 3 suspicious · 30 harmless (91 engines)",
              sourceConfidence: 0.9,
            }),
            makeEvidence("ev_gn", "ind_tor", "src_greynoise", {
              claimType: "greynoise_classification",
              claimValue: "GreyNoise: malicious · internet noise · last seen 2026-07-30",
              sourceConfidence: 0.8,
            }),
          ],
          sources: [
            makeSource("src_tor", { independentDimension: "tor-project" }),
            makeSource("src_abuseipdb", {
              name: "AbuseIPDB",
              independentDimension: "abuseipdb",
            }),
            makeSource("src_vt", { name: "VirusTotal", independentDimension: "virustotal" }),
            makeSource("src_greynoise", {
              name: "GreyNoise",
              independentDimension: "greynoise",
            }),
          ],
        },
        "tenant_a"
      )
    );

    const result = await callPlatformMcpTool(makeActor(), "indicator_get", {
      id: "ind_tor",
    });
    expect(result.isError).toBeFalsy();
    const payload = JSON.parse(result.content[0]?.text ?? "{}") as {
      indicator: { score: number; severity: string; enforcementPosture: string };
      enforcementRationale: {
        action: string;
        reasons: { id: string; text: string }[];
      };
    };
    // Reached the block band (>=500) — otherwise the guard would be untested.
    expect(payload.indicator.score).toBeGreaterThanOrEqual(500);
    expect(payload.indicator.severity).toBe("high");
    // ...but the shared collateral guard downgrades the ACTION. Lookup says
    // monitor on this same indicator; the MCP must now agree.
    expect(payload.indicator.enforcementPosture).toBe("monitor");
    // The rationale must SURFACE the guard that fired — this is the diagnostic
    // an agent (or an operator debugging a stuck block) reads to know WHY the
    // posture is monitor, and the instrument that distinguishes "guard fired"
    // from "detection never matched" on a live record.
    expect(payload.enforcementRationale.action).toBe("monitor");
    expect(payload.enforcementRationale.reasons.map((r) => r.id)).toContain(
      "tor-exit-collateral"
    );
  });
});

// Regression: production-0805124153. After an inventory reseed a case's
// indicatorIds can lag the new indicator id, so a strict id-membership match
// drops related cases (Tor-exit relatedCases went empty). relatedCasesForIndicator
// falls back to (a) an exact value match on a peer indicator in the case, or
// (b) the IOC value embedded in the case title. Cold cases stay excluded.
describe("Platform MCP indicator_get relatedCases survives indicator-id drift", () => {
  it("resurfaces a case via peer-value and title fallback after the id no longer matches", async () => {
    // The live indicator was reseeded to ind_new; the case still points at the
    // stale ind_old id. A peer row (ind_peer) carries the same Tor-exit value.
    const indicator = makeIndicator("ind_new", "185.220.101.42");
    const peer = makeIndicator("ind_peer", "185.220.101.42");
    const byPeerValue = makeCase("case_peer", ["ind_old", "ind_peer"], {
      title: "Unrelated title",
    });
    const byTitle = makeCase("case_title", ["ind_old"], {
      title: "Tor exit node 185.220.101.42 sweep",
    });
    const coldMatch = makeCase("case_cold", ["ind_old"], {
      title: "Old Tor exit 185.220.101.42 case",
      status: "cold",
    });

    snapshotMock.mockResolvedValue(
      payloadFor(
        {
          ...emptySnapshot(),
          indicators: [indicator, peer],
          cases: [byPeerValue, byTitle, coldMatch],
        },
        "tenant_a"
      )
    );

    const result = await callPlatformMcpTool(makeActor(), "indicator_get", {
      id: "ind_new",
    });
    expect(result.isError).toBeFalsy();
    const payload = JSON.parse(result.content[0]?.text ?? "{}") as {
      relatedCases: { id: string }[];
    };
    const ids = payload.relatedCases.map((c) => c.id).sort();
    // Both live fallbacks fire; the cold case is excluded despite matching.
    expect(ids).toEqual(["case_peer", "case_title"]);
  });
});
