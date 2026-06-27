import { describe, expect, it } from "vitest";
import { buildAgentPageContext } from "@/lib/agent/context";
import { buildAgentReply } from "@/lib/agent/respond";

describe("buildAgentReply", () => {
  const context = buildAgentPageContext({
    pathname: "/workbench/indicators/ind_test",
    searchParams: new URLSearchParams(),
    overlayStack: [{ kind: "indicator", id: "ind_test" }],
  });

  it("returns ask-mode guidance without proposed actions", () => {
    const reply = buildAgentReply({
      question: "What evidence supports this indicator?",
      mode: "ask",
      context,
    });
    expect(reply.content).toContain("Ask");
    expect(reply.toolSteps?.length).toBeGreaterThan(0);
    expect(reply.proposedActions).toBeUndefined();
  });

  it("offers navigation in ask mode for show-me requests", () => {
    const reply = buildAgentReply({
      question: "show me all indicators in the last 7 days",
      mode: "ask",
      context: buildAgentPageContext({
        pathname: "/dashboards",
        searchParams: new URLSearchParams(),
      }),
      indicators: [],
    });
    expect(reply.proposedActions?.some((a) => a.kind === "run_search")).toBe(true);
  });

  it("returns agent-mode actions for report requests", () => {
    const reply = buildAgentReply({
      question: "Generate a report for this indicator",
      mode: "agent",
      context,
      indicators: [],
    });
    expect(reply.proposedActions?.some((a) => a.kind === "generate_report")).toBe(true);
  });
});
