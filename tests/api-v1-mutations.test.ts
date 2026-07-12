import { describe, expect, it } from "vitest";
import { buildIndicatorDeprecate, buildIndicatorPatch } from "@/lib/api/indicator-from-body";
import { buildCaseDelete } from "@/lib/api/case-from-body";
import type { Case, Indicator } from "@/lib/types";

const indicator: Indicator = {
  id: "ind_1",
  type: "ip",
  value: "203.0.113.10",
  state: "provisional",
  createdAt: "2026-01-01T00:00:00.000Z",
  submittedBy: "u_alex",
  sensitivity: "TLP:AMBER",
  activityClass: "c2",
  tags: ["beacon"],
  threatGroupIds: [],
  campaignIds: [],
  internalObservation: false,
  isMassScanner: false,
};

const caseRow: Case = {
  id: "case_1",
  title: "Review",
  status: "open",
  severity: "elevated",
  assignedTo: "u_alex",
  createdAt: "2026-01-01T00:00:00.000Z",
  intelligenceRequirementIds: [],
  indicatorIds: ["ind_1"],
  summary: "Beaconing",
  notes: [],
  actions: [],
  timeline: [],
};

describe("buildIndicatorPatch", () => {
  it("updates curation fields", () => {
    const result = buildIndicatorPatch({
      existing: indicator,
      body: { description: "Finance subnet beacon", tags: ["c2", "finance"] },
      actor: { id: "u_alex" },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.kind).toBe("curation");
    expect(result.indicator.description).toBe("Finance subnet beacon");
    expect(result.indicator.tags).toEqual(["c2", "finance"]);
    expect(result.auditEntry.action).toBe("indicator.update");
  });

  it("promotes via state=published", () => {
    const result = buildIndicatorPatch({
      existing: indicator,
      body: { state: "published" },
      actor: { id: "u_alex" },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.kind).toBe("promote");
    expect(result.indicator.state).toBe("published");
  });

  it("deprecates via state=deprecated", () => {
    const result = buildIndicatorPatch({
      existing: { ...indicator, state: "published" },
      body: { state: "deprecated" },
      actor: { id: "u_alex" },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.kind).toBe("deprecate");
    expect(result.indicator.state).toBe("deprecated");
  });
});

describe("buildIndicatorDeprecate", () => {
  it("rejects already-deprecated indicators", () => {
    const result = buildIndicatorDeprecate({
      existing: { ...indicator, state: "deprecated" },
      actor: { id: "u_alex" },
    });
    expect(result.ok).toBe(false);
  });
});

describe("buildCaseDelete", () => {
  it("moves the case to cold", () => {
    const result = buildCaseDelete({ existing: caseRow, actor: { id: "u_alex" } });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.case.status).toBe("cold");
  });
});
