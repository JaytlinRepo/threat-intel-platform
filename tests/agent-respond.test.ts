import { describe, expect, it } from "vitest";
import { buildAgentPageContext } from "@/lib/agent/context";
import { buildAgentReply } from "@/lib/agent/respond";

describe("buildAgentReply", () => {
  const indicators = [
    { id: "ind_test_ip", type: "ip" as const, value: "203.0.113.50" },
  ];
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
    expect(reply.content).toContain("Agent");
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

  it("navigates to the indicators tab for list-all phrasing", () => {
    const reply = buildAgentReply({
      question: "I want to see all indicators",
      mode: "ask",
      context: buildAgentPageContext({
        pathname: "/workbench/indicators",
        searchParams: new URLSearchParams(),
      }),
      indicators: [],
    });
    expect(reply.proposedActions?.[0]).toMatchObject({
      kind: "navigate",
      payload: { href: "/workbench/indicators" },
    });
  });

  it("describes current context for what-can-i-do questions", () => {
    const reply = buildAgentReply({
      question: "what I can do on here?",
      mode: "agent",
      context,
      indicators,
    });
    expect(reply.content).toContain("Workbench");
    expect(reply.proposedActions).toBeUndefined();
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

  it("uses indicator value in enrich reply copy", () => {
    const reply = buildAgentReply({
      question: "enrich 203.0.113.50",
      mode: "agent",
      context,
      indicators,
    });
    expect(reply.content).toContain("203.0.113.50");
    expect(reply.content).not.toContain("ip?");
  });

  it("enriches the indicator from thread memory on a follow-up", () => {
    const reply = buildAgentReply({
      question: "enrich it",
      mode: "agent",
      context: buildAgentPageContext({
        pathname: "/dashboards",
        searchParams: new URLSearchParams(),
      }),
      indicators: [
        { id: "ind_test_ip", type: "ip", value: "203.0.113.50" },
      ],
      messages: [
        {
          id: "msg_1",
          role: "user",
          content: "Tell me about 203.0.113.50",
          mode: "agent",
          at: "2026-01-01T00:00:00.000Z",
        },
      ],
    });
    expect(reply.proposedActions?.[0]).toMatchObject({
      kind: "enrich_indicator",
      payload: { indicatorId: "ind_test_ip" },
    });
  });
});
