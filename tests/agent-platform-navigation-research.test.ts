import { describe, expect, it } from "vitest";
import { isPlatformResearchDeliverQuestion } from "@/lib/agent/platform-deliver";
import { shouldRunAgentResearchTools } from "@/lib/agent/research-tools/run-research-tools";
import { buildAgentReply } from "@/lib/agent/respond";
import { buildAgentPageContext } from "@/lib/agent/context";
import { parseNavigationIntent, plansIndicatorOpen } from "@/lib/agent/navigation";
import type { AgentMessage } from "@/lib/agent/types";
import type { Indicator } from "@/lib/types";

const indicators: Array<Pick<Indicator, "id" | "type" | "value">> = [
  { id: "ind_003", type: "ip", value: "104.131.10.5" },
];

const platformCtx = {
  surface: "platform",
  tenant: {
    indicators: [],
    evidence: [],
    sources: {},
    cases: [],
    threatGroups: [],
  },
  pageContext: buildAgentPageContext({
    pathname: "/workbench/indicators",
    searchParams: new URLSearchParams(),
  }),
};

describe("enterprise navigation vs research", () => {
  it("does not treat open intelligence tab as research", () => {
    const question = "open intelligence tab";
    expect(shouldRunAgentResearchTools(question, platformCtx)).toBe(false);
    expect(isPlatformResearchDeliverQuestion(question, platformCtx)).toBe(false);

    const reply = buildAgentReply({
      question,
      context: platformCtx.pageContext,
      indicators: [],
    });
    expect(reply.proposedActions?.[0]?.kind).toBe("navigate");
    expect(reply.proposedActions?.[0]?.payload.href).toBe("/intelligence/threat-groups");
    expect(reply.content.toLowerCase()).toMatch(/intelligence|taking you/);
    expect(reply.content).not.toMatch(/workbench inventory/i);
  });

  it("still researches workbench inventory questions on platform", () => {
    const question = "indicators in the last 7 days";
    expect(shouldRunAgentResearchTools(question, platformCtx)).toBe(true);
  });

  it("does not change Lookup research gating for session questions", () => {
    expect(
      shouldRunAgentResearchTools("what does this score mean?", {
        surface: "analyst_ide",
        lookupSession: {
          sessionId: "ses_1",
          value: "1.2.3.4",
          normalizedValue: "1.2.3.4",
          indicatorType: "ip",
          hasBrief: false,
          hasEnrichment: true,
          vendorSourceCount: 1,
          evidenceCount: 2,
        },
      })
    ).toBe(true);
  });

  it("tell me about it analyzes the focused indicator instead of re-opening it", () => {
    const messages: AgentMessage[] = [
      {
        id: "m1",
        role: "user",
        content: "open 104.131.10.5",
        mode: "agent",
        at: "2026-07-11T00:00:00.000Z",
      },
      {
        id: "m2",
        role: "assistant",
        content: "Opening indicator 104.131.10.5.",
        mode: "agent",
        at: "2026-07-11T00:00:01.000Z",
        proposedActions: [
          {
            id: "a1",
            kind: "open_entity",
            label: "Open indicator 104.131.10.5",
            payload: { kind: "indicator", id: "ind_003" },
            status: "pending",
          },
        ],
      },
    ];

    expect(
      plansIndicatorOpen("tell me about it", platformCtx.pageContext, indicators, {
        indicatorId: "ind_003",
      })
    ).toBe(false);
    expect(
      parseNavigationIntent("tell me about it", platformCtx.pageContext, indicators, {
        indicatorId: "ind_003",
      })
    ).toEqual([]);

    const reply = buildAgentReply({
      question: "tell me about it",
      context: platformCtx.pageContext,
      indicators,
      messages,
    });
    expect(reply.proposedActions?.some((a) => a.kind === "open_entity")).toBeFalsy();
    expect(shouldRunAgentResearchTools("tell me about it", platformCtx)).toBe(true);
  });

  it("generate report for this indicator proposes generate_report, not Reports tab open", () => {
    const messages: AgentMessage[] = [
      {
        id: "m1",
        role: "user",
        content: "open 104.131.10.5",
        mode: "agent",
        at: "2026-07-11T00:00:00.000Z",
      },
      {
        id: "m2",
        role: "assistant",
        content: "Opening indicator 104.131.10.5.",
        mode: "agent",
        at: "2026-07-11T00:00:01.000Z",
        proposedActions: [
          {
            id: "a1",
            kind: "open_entity",
            label: "Open indicator 104.131.10.5",
            payload: { kind: "indicator", id: "ind_003" },
            status: "pending",
          },
        ],
      },
    ];

    const reply = buildAgentReply({
      question: "generate report for this indicator",
      context: platformCtx.pageContext,
      indicators,
      messages,
    });
    expect(reply.proposedActions?.[0]?.kind).toBe("generate_report");
    expect(reply.proposedActions?.[0]?.payload.indicatorId).toBe("ind_003");
    expect(reply.content.toLowerCase()).toMatch(/report/);
    expect(reply.content).not.toMatch(/Reports tab/i);
  });
});
