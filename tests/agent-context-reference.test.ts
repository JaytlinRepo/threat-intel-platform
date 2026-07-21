import { describe, expect, it } from "vitest";
import { buildAgentPageContext } from "@/lib/agent/context";
import {
  agentContextReferenceDetail,
  formatAgentContextReference,
} from "@/lib/agent/context-reference";

describe("formatAgentContextReference", () => {
  it("shows indicator value when focused on an indicator", () => {
    const ctx = buildAgentPageContext({
      pathname: "/workbench/indicators/ind_test",
      searchParams: new URLSearchParams(),
      overlayStack: [{ kind: "indicator", id: "ind_test" }],
      material: {
        indicators: [
          {
            id: "ind_test",
            type: "ip",
            value: "1.1.1.1",
            state: "published",
            activityClass: "c2",
            tags: [],
          },
        ],
        vulnerabilities: [],
        indicatorCveLinks: [],
        cases: [],
        threatGroups: [],
        clusterDefinitions: [],
      },
    });

    expect(formatAgentContextReference(ctx)).toBe("Indicator: 1.1.1.1");
    expect(agentContextReferenceDetail(ctx).some((line) => line.includes("1.1.1.1"))).toBe(true);
  });

  it("falls back to location when there is no entity focus", () => {
    const ctx = buildAgentPageContext({
      pathname: "/dashboards",
      searchParams: new URLSearchParams("view=patterns"),
    });

    expect(formatAgentContextReference(ctx)).toContain("Dashboards");
  });
});
