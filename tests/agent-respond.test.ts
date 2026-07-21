import { describe, expect, it } from "vitest";
import { buildAgentPageContext } from "@/lib/agent/context";
import { buildAgentReply } from "@/lib/agent/respond";

describe("buildAgentReply", () => {
  const indicators = [
    {
      id: "ind_test_ip",
      type: "ip" as const,
      value: "203.0.113.50",
      state: "published" as const,
      activityClass: "c2" as const,
      tags: [] as string[],
    },
  ];
  const context = buildAgentPageContext({
    pathname: "/workbench/indicators/ind_test",
    searchParams: new URLSearchParams(),
    overlayStack: [{ kind: "indicator", id: "ind_test" }],
  });

  it("returns grounded guidance without proposed actions", () => {
    const reply = buildAgentReply({
      question: "What evidence supports this indicator?",
      context,
    });
    expect(reply.content).toContain("enrich");
    expect(reply.proposedActions).toBeUndefined();
  });

  it("offers navigation for show-me requests", () => {
    const reply = buildAgentReply({
      question: "show me all indicators in the last 7 days",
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
      context,
      indicators,
    });
    expect(reply.content).toContain("Workbench");
    expect(reply.proposedActions).toBeUndefined();
  });

  it("returns agent-mode actions for report requests", () => {
    const reply = buildAgentReply({
      question: "Generate a report for this indicator",
      context,
      indicators: [],
    });
    expect(reply.proposedActions?.some((a) => a.kind === "generate_report")).toBe(true);
  });

  it("uses indicator value in enrich reply copy", () => {
    const reply = buildAgentReply({
      question: "enrich 203.0.113.50",
      context,
      indicators,
    });
    expect(reply.content).toContain("203.0.113.50");
    expect(reply.content).not.toContain("ip?");
  });

  it("enriches the indicator from thread memory on a follow-up", () => {
    const reply = buildAgentReply({
      question: "enrich it",
      context: buildAgentPageContext({
        pathname: "/dashboards",
        searchParams: new URLSearchParams(),
      }),
      indicators: [
        {
          id: "ind_test_ip",
          type: "ip",
          value: "203.0.113.50",
          state: "published",
          activityClass: "c2",
          tags: [],
        },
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

  it("answers indicator questions without dead-end copy", () => {
    const reply = buildAgentReply({
      question: "What evidence supports this indicator?",
      context,
      indicators,
      material: {
        indicators,
        vulnerabilities: [],
        indicatorCveLinks: [],
        cases: [],
        threatGroups: [],
        clusterDefinitions: [],
      },
    });
    expect(reply.content).not.toContain("Flip to **Agent**");
    expect(reply.content).not.toContain("Not sure what to do");
    expect(reply.proposedActions).toBeUndefined();
  });

  it("returns platform help", () => {
    const reply = buildAgentReply({
      question: "how does scoring work?",
      context: buildAgentPageContext({
        pathname: "/dashboards",
        searchParams: new URLSearchParams(),
      }),
    });
    expect(reply.content).toContain("evidence");
    expect(reply.content).not.toContain("Not sure what to do");
  });

  it("returns abilities for what-can-you-help questions", () => {
    const reply = buildAgentReply({
      question: "what can you help with?",
      context: buildAgentPageContext({
        pathname: "/dashboards",
        searchParams: new URLSearchParams(),
      }),
    });
    expect(reply.content).toContain("investigation assistant");
    expect(reply.content).toContain("I won't");
  });

  it("refuses autonomous verdict questions", () => {
    const reply = buildAgentReply({
      question: "Is this IP malicious?",
      context,
      indicators,
    });
    expect(reply.content).toContain("computed evidence");
    expect(reply.proposedActions).toBeUndefined();
  });
});
