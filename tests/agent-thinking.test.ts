import { describe, expect, it } from "vitest";
import { buildAgentPageContext } from "@/lib/agent/context";
import { buildThinkingSteps } from "@/lib/agent/thinking";
import type { Indicator } from "@/lib/types";

const indicators: Array<Pick<Indicator, "id" | "type" | "value">> = [
  { id: "ind_test_ip", type: "ip", value: "203.0.113.50" },
];

const context = buildAgentPageContext({
  pathname: "/dashboards",
  searchParams: new URLSearchParams(),
});

describe("buildThinkingSteps", () => {
  it("includes indicator match and plan steps for IP lookups", () => {
    const steps = buildThinkingSteps({
      question: "go to reports for 203.0.113.50",
      mode: "agent",
      context,
      indicators,
    });

    expect(steps[0].label).toBe("Reading your question");
    expect(steps.some((s) => s.id === "context")).toBe(false);
    expect(steps.some((s) => s.id === "match" && s.detail?.includes("ind_test_ip"))).toBe(true);
    expect(steps.some((s) => s.id === "plan")).toBe(true);
    expect(steps.at(-1)?.id).toBe("reply");
  });

  it("includes a reasoning step for ask mode without navigation", () => {
    const steps = buildThinkingSteps({
      question: "What evidence supports this?",
      mode: "ask",
      context: buildAgentPageContext({
        pathname: "/workbench/indicators/ind_test",
        searchParams: new URLSearchParams(),
        overlayStack: [{ kind: "indicator", id: "ind_test" }],
      }),
      indicators,
    });

    expect(steps.some((s) => s.id === "focus")).toBe(false);
    expect(steps.some((s) => s.id === "reason")).toBe(true);
  });
});
