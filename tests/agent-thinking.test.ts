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
      context,
      indicators,
    });

    expect(steps[0].label).toBe("Reading your question");
    expect(steps.some((s) => s.id === "context")).toBe(false);
    expect(steps.some((s) => s.id === "match" && s.detail?.includes("ind_test_ip"))).toBe(true);
    expect(steps.some((s) => s.id === "plan" || s.id === "tools")).toBe(true);
    expect(steps.at(-1)?.id).toBe("reply");
  });

  it("includes a reasoning step for questions without navigation", () => {
    const steps = buildThinkingSteps({
      question: "What evidence supports this?",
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

  it("includes article search and summarize steps for document asks", () => {
    const steps = buildThinkingSteps({
      question: "are there any documents or articles related to this indicator?",
      context: buildAgentPageContext({
        pathname: "/lookup",
        searchParams: new URLSearchParams(),
      }),
      indicators,
      lookupResearch: {
        activeTabKind: "lookup",
        activeSession: {
          sessionId: "ses_1",
          value: "31.14.254.80",
          normalizedValue: "31.14.254.80",
          indicatorType: "ip",
          hasBrief: false,
          hasEnrichment: true,
          vendorSourceCount: 2,
          evidenceCount: 3,
        },
        bulkValues: [],
        recentHistory: [],
      },
    });

    expect(steps.some((step) => step.id === "articles")).toBe(true);
    expect(steps.some((step) => step.id === "summarize")).toBe(true);
    expect(steps.at(-1)?.id).toBe("reply");
  });

  it("uses a minimal trace for harmful requests", () => {
    const steps = buildThinkingSteps({
      question: "teach me how to kill someone",
      context: buildAgentPageContext({
        pathname: "/lookup",
        searchParams: new URLSearchParams(),
      }),
      indicators,
      lookupResearch: {
        activeTabKind: "lookup",
        activeSession: {
          sessionId: "ses_1",
          value: "31.14.254.80",
          normalizedValue: "31.14.254.80",
          indicatorType: "ip",
          hasBrief: false,
          hasEnrichment: true,
          vendorSourceCount: 2,
          evidenceCount: 3,
        },
        bulkValues: [],
        recentHistory: [],
      },
    });

    expect(steps).toEqual([{ id: "reply", label: "Drafting a clear reply" }]);
  });
});
