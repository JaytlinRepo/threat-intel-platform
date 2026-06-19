import { describe, expect, it } from "vitest";
import { buildCaseCreate, buildCasePatch } from "@/lib/api/case-from-body";
import type { Case } from "@/lib/types";

describe("buildCaseCreate", () => {
  it("creates an open case with timeline entry", () => {
    const result = buildCaseCreate({
      actor: { id: "u_test" },
      body: {
        title: "Suspicious beaconing",
        severity: "elevated",
        summary: "Finance subnet egress to unknown IP.",
      },
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.case.status).toBe("open");
    expect(result.platformEvent.kind).toBe("case.created");
  });
});

describe("buildCasePatch", () => {
  const base: Case = {
    id: "case_1",
    title: "Test",
    status: "open",
    severity: "routine",
    assignedTo: "u_test",
    createdAt: new Date().toISOString(),
    intelligenceRequirementIds: [],
    indicatorIds: [],
    summary: "Initial",
  };

  it("requires resolution note when resolving", () => {
    const result = buildCasePatch({
      actor: { id: "u_test" },
      existing: base,
      body: { status: "resolved_true_positive" },
    });
    expect(result.ok).toBe(false);
  });

  it("emits state change event on status update", () => {
    const result = buildCasePatch({
      actor: { id: "u_test" },
      existing: base,
      body: {
        status: "resolved_true_positive",
        resolutionNote: "Confirmed C2 after EDR correlation.",
      },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.platformEvents[0]?.kind).toBe("case.state_changed");
  });
});
