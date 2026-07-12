import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";
import type { ApiAuthContext } from "@/lib/api/types";

const auth: ApiAuthContext = {
  tenantId: "tenant_acme_prod",
  userId: "u_alex",
  role: "developer",
  keyId: "pak_test",
  canRead: true,
  canEdit: true,
  canSubmitIndicators: true,
};

vi.mock("@/lib/api/resolve-auth", () => ({
  resolveApiAuth: vi.fn(),
  resolveApiAuthAny: vi.fn(),
}));

vi.mock("@/lib/persistence/repositories/sources", () => ({
  listSourcesForApi: vi.fn(),
}));
vi.mock("@/lib/persistence/repositories/evidence", () => ({
  listEvidenceForApi: vi.fn(),
}));
vi.mock("@/lib/persistence/repositories/threat-groups", () => ({
  listThreatGroupsForApi: vi.fn(),
  getThreatGroupForApi: vi.fn(),
}));
vi.mock("@/lib/persistence/repositories/campaigns", () => ({
  listCampaignsForApi: vi.fn(),
}));
vi.mock("@/lib/persistence/repositories/dispositions", () => ({
  listDispositionsForApi: vi.fn(),
}));
vi.mock("@/lib/persistence/repositories/indicators", () => ({
  listIndicatorsForApi: vi.fn(),
  getIndicatorForApi: vi.fn(),
}));
vi.mock("@/lib/persistence/repositories/cases", () => ({
  listCasesForApi: vi.fn(),
  getCaseForApi: vi.fn(),
}));
vi.mock("@/lib/persistence/repositories/audit-events", () => ({
  listAuditEntriesForApi: vi.fn(),
}));
vi.mock("@/lib/api/authenticate", () => ({
  requireApiPermission: vi.fn((a: ApiAuthContext, action: string) => {
    if (action === "audit.read_all") return a.role === "admin";
    return true;
  }),
}));

import { resolveApiAuth, resolveApiAuthAny } from "@/lib/api/resolve-auth";
import { listSourcesForApi } from "@/lib/persistence/repositories/sources";
import { listEvidenceForApi } from "@/lib/persistence/repositories/evidence";
import { listThreatGroupsForApi } from "@/lib/persistence/repositories/threat-groups";
import { listCampaignsForApi } from "@/lib/persistence/repositories/campaigns";
import { listDispositionsForApi } from "@/lib/persistence/repositories/dispositions";
import { listIndicatorsForApi } from "@/lib/persistence/repositories/indicators";
import { listCasesForApi } from "@/lib/persistence/repositories/cases";
import { listAuditEntriesForApi } from "@/lib/persistence/repositories/audit-events";
import { GET as getSources } from "@/app/api/v1/sources/route";
import { GET as getEvidence } from "@/app/api/v1/evidence/route";
import { GET as getThreatGroups } from "@/app/api/v1/threat-groups/route";
import { GET as getCampaigns } from "@/app/api/v1/campaigns/route";
import { GET as getDispositions } from "@/app/api/v1/dispositions/route";
import { GET as getIndicators } from "@/app/api/v1/indicators/route";
import { GET as getCases } from "@/app/api/v1/cases/route";
import { GET as getAudit } from "@/app/api/v1/audit/route";
import { DEVELOPER_API_ENDPOINTS } from "@/lib/api/developer-catalog";

describe("API v1 list routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(resolveApiAuth).mockResolvedValue(auth);
    vi.mocked(resolveApiAuthAny).mockResolvedValue(auth);
  });

  it("catalog paths are all under /api/v1", () => {
    for (const endpoint of DEVELOPER_API_ENDPOINTS) {
      expect(endpoint.path.startsWith("/api/v1/")).toBe(true);
    }
  });

  it("GET /api/v1/sources returns a data envelope", async () => {
    vi.mocked(listSourcesForApi).mockResolvedValue({
      rows: [
        {
          id: "src_greynoise",
          name: "GreyNoise",
          category: "vendor",
          reliability: 0.9,
          agreementWith: {},
          independentDimension: "internet_scanning",
          description: "Noise classification",
        },
      ],
      hasMore: false,
    });

    const response = await getSources(new Request("http://localhost/api/v1/sources?limit=5"));
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data).toHaveLength(1);
    expect(json.data[0].id).toBe("src_greynoise");
    expect(json.pagination.limit).toBe(5);
  });

  it("GET /api/v1/evidence returns claims", async () => {
    vi.mocked(listEvidenceForApi).mockResolvedValue({
      rows: [
        {
          id: "ev_1",
          subjectKind: "indicator",
          subjectId: "ind_1",
          claimType: "reputation_assertion",
          claimValue: "malicious",
          sourceId: "src_greynoise",
          sourceConfidence: 0.8,
          observedAt: "2026-01-01T00:00:00.000Z",
          assertedAt: "2026-01-01T00:00:00.000Z",
          signal: "supporting",
          isTransitive: false,
          chainOfCustody: [],
        },
      ],
      hasMore: false,
    });

    const response = await getEvidence(
      new Request("http://localhost/api/v1/evidence?indicatorId=ind_1")
    );
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data[0].claimType).toBe("reputation_assertion");
  });

  it("GET /api/v1/threat-groups returns groups", async () => {
    vi.mocked(listThreatGroupsForApi).mockResolvedValue({
      rows: [
        {
          id: "tg_apt29",
          canonicalName: "APT29",
          aliases: ["Cozy Bear"],
          motivation: "espionage",
          origin: "RU",
          active: true,
        },
      ],
      hasMore: false,
    });
    const response = await getThreatGroups(new Request("http://localhost/api/v1/threat-groups"));
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data[0].canonicalName).toBe("APT29");
  });

  it("GET /api/v1/campaigns returns campaigns", async () => {
    vi.mocked(listCampaignsForApi).mockResolvedValue({
      rows: [
        {
          id: "camp_1",
          name: "Winter campaign",
          startedAt: "2026-01-01T00:00:00.000Z",
          summary: "Test",
        },
      ],
      hasMore: false,
    });
    const response = await getCampaigns(new Request("http://localhost/api/v1/campaigns"));
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data[0].name).toBe("Winter campaign");
  });

  it("GET /api/v1/dispositions returns outcomes", async () => {
    vi.mocked(listDispositionsForApi).mockResolvedValue({
      rows: [
        {
          id: "disp_1",
          indicatorId: "ind_1",
          controlId: "ctrl_1",
          controlKind: "edr",
          deployedAt: "2026-01-01T00:00:00.000Z",
          outcome: "blocked",
          analystConfirmed: true,
          encounterCount: 2,
          blockCount: 2,
        },
      ],
      hasMore: false,
    });
    const response = await getDispositions(new Request("http://localhost/api/v1/dispositions"));
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data[0].outcome).toBe("blocked");
  });

  it("GET /api/v1/indicators returns summaries", async () => {
    vi.mocked(listIndicatorsForApi).mockResolvedValue({
      rows: [
        {
          indicator: {
            id: "ind_1",
            tenantId: auth.tenantId,
            type: "ip",
            value: "203.0.113.10",
            state: "published",
            sensitivity: "TLP:AMBER",
            activityClass: "c2",
            tags: [],
            description: null,
            threatGroupIds: [],
            campaignIds: [],
            mitreTechniques: [],
            internalObservation: false,
            isMassScanner: false,
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
            updatedAt: new Date("2026-01-02T00:00:00.000Z"),
            submittedBy: "u_alex",
            payload: {},
          } as never,
          evidenceCount: 3,
          updatedAt: "2026-01-02T00:00:00.000Z",
        },
      ],
      hasMore: false,
    });

    const response = await getIndicators(new Request("http://localhost/api/v1/indicators"));
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data[0].value).toBe("203.0.113.10");
    expect(json.data[0].evidenceCount).toBe(3);
  });

  it("GET /api/v1/cases returns cases", async () => {
    vi.mocked(listCasesForApi).mockResolvedValue({
      rows: [
        {
          case: {
            id: "case_1",
            title: "Beacon review",
            status: "open",
            severity: "elevated",
            indicatorIds: ["ind_1"],
            assignedTo: "u_alex",
            createdAt: "2026-01-01T00:00:00.000Z",
            summary: "",
            notes: [],
            actions: [],
            timeline: [],
            intelligenceRequirementIds: [],
          },
          updatedAt: "2026-01-02T00:00:00.000Z",
        },
      ],
      hasMore: false,
    });
    const response = await getCases(new Request("http://localhost/api/v1/cases"));
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data[0].title).toBe("Beacon review");
  });

  it("GET /api/v1/audit returns entries for the caller", async () => {
    vi.mocked(listAuditEntriesForApi).mockResolvedValue({
      rows: [
        {
          id: "aud_1",
          at: "2026-01-01T00:00:00.000Z",
          actorId: "u_alex",
          actorKind: "user",
          action: "indicator.promote",
          resourceKind: "indicator",
          resourceId: "ind_1",
        },
      ],
      hasMore: false,
    });
    const response = await getAudit(new Request("http://localhost/api/v1/audit"));
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data[0].action).toBe("indicator.promote");
  });

  it("propagates auth failures from resolveApiAuth", async () => {
    vi.mocked(resolveApiAuth).mockResolvedValue(
      NextResponse.json({ error: { code: "unauthorized" } }, { status: 401 })
    );
    const response = await getSources(new Request("http://localhost/api/v1/sources"));
    expect(response.status).toBe(401);
  });
});
