import { describe, expect, it } from "vitest";
import { buildAgentPageContext } from "@/lib/agent/context";
import { planAgentTools } from "@/lib/agent/orchestrate";

describe("orchestrate enrich and workbench tools", () => {
  const context = buildAgentPageContext({
    pathname: "/workbench/indicators",
    searchParams: new URLSearchParams(),
  });

  it("plans vendor enrichment when requested", () => {
    const plan = planAgentTools({
      question: "refresh enrichment for 203.0.113.50",
      context,
      indicators: [
        { id: "ind_1", type: "ip", value: "203.0.113.50" },
      ],
    });
    expect(plan.actions.some((action) => action.kind === "enrich_indicator")).toBe(true);
    expect(plan.toolSteps.some((step) => step.label === "Vendor enrichment")).toBe(true);
  });

  it("plans workbench search for inventory questions", () => {
    const plan = planAgentTools({
      question: "show high severity indicators from the last 7 days",
      context,
      indicators: [],
    });
    expect(plan.actions.some((action) => action.kind === "run_search")).toBe(true);
    expect(plan.toolSteps.some((step) => step.label === "Workbench search")).toBe(true);
  });
});
